import * as acorn from 'acorn';
import type { ValidatorIssue } from '../types';
import { t } from '../i18n';

interface AstNode {
  type: string;
  [key: string]: unknown;
}

function walkAst(node: unknown, visitor: (n: AstNode, ancestors: AstNode[]) => void, ancestors: AstNode[] = []): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) {
      walkAst(child, visitor, ancestors);
    }
    return;
  }
  const astNode = node as AstNode;
  if (typeof astNode.type === 'string') {
    visitor(astNode, ancestors);
    const nextAncestors = [...ancestors, astNode];
    for (const key of Object.keys(astNode)) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue;
      walkAst(astNode[key], visitor, nextAncestors);
    }
  }
}

/** Matches `tuTienMods`, `window.tuTienMods`, `(window.tuTienMods ??= [])`, `(window.tuTienMods || …)` and aliases of them. */
function isTuTienModsExpression(node: AstNode | undefined, aliases: Set<string>): boolean {
  if (!node) return false;
  switch (node.type) {
    case 'Identifier':
      return node.name === 'tuTienMods' || aliases.has(String(node.name));
    case 'MemberExpression': {
      const prop = node.property as AstNode | undefined;
      return prop?.name === 'tuTienMods' || prop?.value === 'tuTienMods';
    }
    case 'AssignmentExpression':
    case 'LogicalExpression':
      return isTuTienModsExpression(node.left as AstNode | undefined, aliases);
    case 'ParenthesizedExpression':
      return isTuTienModsExpression(node.expression as AstNode | undefined, aliases);
    default:
      return false;
  }
}

function readString(node: AstNode | undefined, variables: Map<string, AstNode>, depth = 0): string | null {
  if (!node || depth > 5) return null;
  if (node.type === 'Literal') return typeof node.value === 'string' ? node.value : null;
  if (node.type === 'TemplateLiteral') {
    const quasis = node.quasis as Array<{ value: { cooked: string } }>;
    return quasis.length === 1 ? quasis[0].value.cooked : null;
  }
  if (node.type === 'Identifier') return readString(variables.get(String(node.name)), variables, depth + 1);
  return null;
}

interface RegisteredMod {
  /** null when the id is computed at run time. */
  id: string | null;
  /** Source position of the id when it is written as a plain string. */
  literal: { start: number; end: number } | null;
}

function readRegisteredMod(arg: AstNode | undefined, variables: Map<string, AstNode>): RegisteredMod {
  const obj = arg?.type === 'Identifier' ? variables.get(String(arg.name)) : arg;
  if (obj?.type !== 'ObjectExpression') return { id: null, literal: null };
  for (const prop of obj.properties as AstNode[]) {
    if (prop.type !== 'Property') continue;
    const key = prop.key as AstNode;
    if (key.name !== 'id' && key.value !== 'id') continue;
    let value = prop.value as AstNode;
    if (value.type === 'Identifier' && variables.get(String(value.name))?.type === 'Literal') {
      value = variables.get(String(value.name))!;
    }
    return {
      id: readString(value, variables),
      literal: value.type === 'Literal' ? { start: Number(value.start), end: Number(value.end) } : null,
    };
  }
  return { id: null, literal: null };
}

export interface MainJsInspection {
  syntaxValid: boolean;
  pushesToTuTienMods: boolean;
  registeredIds: string[];
  /** True when at least one mod is registered with an id that only exists at run time. */
  hasComputedId: boolean;
  idLiterals: Array<{ id: string; start: number; end: number }>;
  /** True when the script adds content itself, so YAML files are not the full list of ids. */
  addsContent: boolean;
  issues: ValidatorIssue[];
}

/** Calls the game accepts only while a mod boots. `addAction` also works in `ready`. */
const BOOT_ONLY_CALLS = new Set(['addContent', 'patchContent', 'setBalance', 'modify']);

export function inspectMainJsAst(code: string, expectedModId: string, file = 'main.js'): MainJsInspection {
  const issues: ValidatorIssue[] = [];
  const failed: MainJsInspection = {
    syntaxValid: false,
    pushesToTuTienMods: false,
    registeredIds: [],
    hasComputedId: false,
    idLiterals: [],
    addsContent: false,
    issues,
  };
  if (!code.trim()) {
    issues.push({
      id: 'mainjs_empty',
      severity: 'error',
      file,
      code: 'MAIN_JS_EMPTY',
      message: t(
        `${file} trống, không đẩy mod nào vào tuTienMods (id "${expectedModId}").`,
        `${file} is empty and pushes no mod into tuTienMods (id "${expectedModId}").`,
      ),
    });
    return failed;
  }

  let ast: AstNode;
  try {
    ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' }) as unknown as AstNode;
  } catch (moduleError) {
    try {
      ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' }) as unknown as AstNode;
    } catch {
      issues.push({
        id: 'mainjs_syntax',
        severity: 'error',
        file,
        code: 'MAIN_JS_SYNTAX',
        message: t(
          `Lỗi cú pháp JavaScript trong ${file}: ${(moduleError as Error).message}`,
          `JavaScript syntax error in ${file}: ${(moduleError as Error).message}`,
        ),
      });
      return failed;
    }
  }

  const variables = new Map<string, AstNode>();
  const aliases = new Set<string>();
  walkAst(ast, (node) => {
    if (node.type !== 'VariableDeclarator') return;
    const target = node.id as AstNode;
    const init = node.init as AstNode | null;
    if (target.type !== 'Identifier' || !init) return;
    if (isTuTienModsExpression(init, aliases)) aliases.add(String(target.name));
    else if (!variables.has(String(target.name))) variables.set(String(target.name), init);
  });

  const mods: RegisteredMod[] = [];
  let pushes = false;
  let addsContent = false;

  walkAst(ast, (node, ancestors) => {
    if (node.type === 'CallExpression') {
      const callee = node.callee as AstNode | undefined;
      const prop = callee?.type === 'MemberExpression' ? (callee.property as AstNode) : undefined;
      const name = prop?.type === 'Identifier' ? String(prop.name) : '';
      if (name === 'push' && isTuTienModsExpression(callee!.object as AstNode, aliases)) {
        pushes = true;
        for (const arg of (node.arguments as AstNode[]) || []) mods.push(readRegisteredMod(arg, variables));
      }
      if (name === 'addContent' || name === 'addTranslation') addsContent = true;
      if (name === 'addDock' || name === 'addPanel') {
        const options = (node.arguments as AstNode[])[0];
        const props = options?.type === 'ObjectExpression' ? (options.properties as AstNode[]) : null;
        const hasMount = props?.some((p) => {
          const key = p.key as AstNode | undefined;
          return p.type !== 'Property' || p.computed === true || key?.name === 'mount' || key?.value === 'mount';
        });
        if (props && !hasMount) {
          issues.push({
            id: `mainjs_mount_${issues.length}`,
            severity: 'error',
            file,
            code: 'UI_WITHOUT_MOUNT',
            message: t(`${name}() thiếu mount, game sẽ báo lỗi khi chạy mod.`, `${name}() has no mount, so the game reports an error when the mod starts.`),
            fixHint: t('Thêm mount(el, tt) để vẽ nội dung.', 'Add mount(el, tt), which draws the content.'),
          });
        }
      }
      if (BOOT_ONLY_CALLS.has(name)) {
        const insideReady = ancestors.some((anc) => anc.type === 'Property' && (anc.key as AstNode)?.name === 'ready');
        if (insideReady) {
          issues.push({
            id: `mainjs_ready_${name}`,
            severity: 'warning',
            file,
            code: 'BOOT_API_IN_READY',
            message: t(
              `mod.${name}() nằm trong ready(); game chỉ nhận lời gọi này trong boot().`,
              `mod.${name}() is called in ready(); the game only accepts it in boot().`,
            ),
          });
        }
      }
    }

    if (node.type === 'AssignmentExpression') {
      let mutatesState = false;
      walkAst(node.left, (sub) => {
        const callee = sub.type === 'CallExpression' ? (sub.callee as AstNode) : undefined;
        if (callee?.type === 'MemberExpression' && (callee.property as AstNode)?.name === 'state') mutatesState = true;
      });
      if (mutatesState) {
        issues.push({
          id: 'mainjs_state_mutation',
          severity: 'warning',
          file,
          code: 'DIRECT_STATE_MUTATION',
          message: t(
            'Không nên sửa trực tiếp tt.state(); hãy dùng mod action.',
            'Do not change tt.state() directly; use a mod action.',
          ),
        });
      }
    }
  });

  const registeredIds = mods.map((m) => m.id).filter((id): id is string => id !== null);
  const hasComputedId = mods.some((m) => m.id === null);

  if (!pushes) {
    issues.push({
      id: 'mainjs_no_push',
      severity: 'error',
      file,
      code: 'NO_TUTIENMODS_PUSH',
      message: t(
        `${file} không đẩy mod nào vào tuTienMods (id "${expectedModId}").`,
        `${file} pushes no mod into tuTienMods (id "${expectedModId}").`,
      ),
    });
  } else if (expectedModId && !registeredIds.includes(expectedModId)) {
    issues.push({
      id: 'mainjs_id_mismatch',
      severity: hasComputedId ? 'info' : 'error',
      file,
      code: hasComputedId ? 'MOD_ID_COMPUTED' : 'MOD_ID_MISMATCH',
      message: hasComputedId
        ? t(
            `Không đọc được id mod trong ${file} vì nó được tính lúc chạy. Id này phải là "${expectedModId}".`,
            `The mod id in ${file} is computed at run time and cannot be read here. It must be "${expectedModId}".`,
          )
        : t(
            `Id trong ${file} (${registeredIds.join(', ')}) khác id của mod.yaml ("${expectedModId}").`,
            `The id in ${file} (${registeredIds.join(', ')}) differs from the one in mod.yaml ("${expectedModId}").`,
          ),
    });
  }

  return {
    syntaxValid: true,
    pushesToTuTienMods: pushes,
    registeredIds,
    hasComputedId,
    idLiterals: mods.filter((m) => m.id !== null && m.literal).map((m) => ({ id: m.id!, ...m.literal! })),
    addsContent,
    issues,
  };
}
