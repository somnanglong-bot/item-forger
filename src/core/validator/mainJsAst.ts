import * as acorn from 'acorn';
import type { ValidatorIssue } from '../types';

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

function isTuTienModsExpression(node: AstNode | undefined): boolean {
  if (!node) return false;
  if (node.type === 'Identifier' && node.name === 'tuTienMods') return true;
  if (node.type === 'MemberExpression') {
    const prop = node.property as AstNode | undefined;
    if (prop && prop.type === 'Identifier' && prop.name === 'tuTienMods') return true;
  }
  if (node.type === 'AssignmentExpression') {
    return isTuTienModsExpression(node.left as AstNode | undefined);
  }
  if (node.type === 'ParenthesizedExpression') {
    return isTuTienModsExpression(node.expression as AstNode | undefined);
  }
  return false;
}

function extractModIdFromObject(objNode: AstNode | undefined): string | null {
  if (!objNode || objNode.type !== 'ObjectExpression') return null;
  const props = objNode.properties as AstNode[] | undefined;
  if (!Array.isArray(props)) return null;
  for (const prop of props) {
    if (prop.type !== 'Property') continue;
    const key = prop.key as AstNode | undefined;
    const val = prop.value as AstNode | undefined;
    const keyName =
      key?.type === 'Identifier'
        ? String(key.name)
        : key?.type === 'Literal'
          ? String(key.value)
          : '';
    if (keyName === 'id' && val?.type === 'Literal' && typeof val.value === 'string') {
      return val.value;
    }
  }
  return null;
}

export interface MainJsInspection {
  syntaxValid: boolean;
  pushesToTuTienMods: boolean;
  registeredIds: string[];
  issues: ValidatorIssue[];
}

export function inspectMainJsAst(code: string, expectedModId: string): MainJsInspection {
  const issues: ValidatorIssue[] = [];
  if (!code.trim()) {
    issues.push({
      id: 'mainjs_empty',
      severity: 'error',
      file: 'main.js',
      code: 'MAIN_JS_EMPTY',
      message: `main.js trống — không đẩy mod nào vào tuTienMods (id "${expectedModId}").`,
      fixHint: 'Tự động tạo main.js đẩy đối tượng mod hợp lệ vào window.tuTienMods.',
    });
    return { syntaxValid: false, pushesToTuTienMods: false, registeredIds: [], issues };
  }

  let ast: AstNode;
  try {
    ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' }) as unknown as AstNode;
  } catch {
    try {
      ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' }) as unknown as AstNode;
    } catch (err) {
      issues.push({
        id: 'mainjs_syntax',
        severity: 'error',
        file: 'main.js',
        code: 'MAIN_JS_SYNTAX',
        message: `Lỗi cú pháp JavaScript trong main.js: ${(err as Error).message}`,
        fixHint: 'Tạo lại khung main.js chuẩn Vạn Kiếp Tu Tiên.',
      });
      return { syntaxValid: false, pushesToTuTienMods: false, registeredIds: [], issues };
    }
  }

  let pushesToTuTienMods = false;
  const registeredIds: string[] = [];
  const bootOnlyCalls = new Set(['addContent', 'patchContent', 'setBalance', 'modify', 'addAction']);

  walkAst(ast, (node, ancestors) => {
    // 1. Detect (window.tuTienMods = ...).push({ id: ... })
    if (node.type === 'CallExpression') {
      const callee = node.callee as AstNode | undefined;
      if (callee?.type === 'MemberExpression') {
        const prop = callee.property as AstNode | undefined;
        const obj = callee.object as AstNode | undefined;
        if (prop?.type === 'Identifier' && prop.name === 'push' && isTuTienModsExpression(obj)) {
          pushesToTuTienMods = true;
          const args = (node.arguments as AstNode[]) || [];
          for (const arg of args) {
            const foundId = extractModIdFromObject(arg);
            if (foundId) registeredIds.push(foundId);
          }
        }

        // 2. Detect boot-only calls placed inside ready()
        if (prop?.type === 'Identifier' && bootOnlyCalls.has(String(prop.name))) {
          const insideReady = ancestors.some((anc) => {
            if (anc.type !== 'Property') return false;
            const k = anc.key as AstNode | undefined;
            return k?.type === 'Identifier' && k.name === 'ready';
          });
          if (insideReady) {
            issues.push({
              id: `mainjs_ready_${prop.name}`,
              severity: 'warning',
              file: 'main.js',
              code: 'BOOT_API_IN_READY',
              message: `Phát hiện mod.${String(prop.name)}() nằm trong ready() — quy tắc game yêu cầu đặt trong boot().`,
              fixHint: 'Di chuyển các lời gọi đăng ký nội dung/action sang boot(tt, mod).',
            });
          }
        }
      }
    }

    // 3. Warn against mutating tt.state() directly
    if (node.type === 'AssignmentExpression') {
      const left = node.left as AstNode | undefined;
      let mutatesState = false;
      walkAst(left, (sub) => {
        if (sub.type === 'CallExpression') {
          const c = sub.callee as AstNode | undefined;
          if (
            c?.type === 'MemberExpression' &&
            (c.property as AstNode | undefined)?.name === 'state'
          ) {
            mutatesState = true;
          }
        }
      });
      if (mutatesState) {
        issues.push({
          id: 'mainjs_state_mutation',
          severity: 'warning',
          file: 'main.js',
          code: 'DIRECT_STATE_MUTATION',
          message: 'Không nên gán/sửa trực tiếp tt.state(); hãy dùng modAction hoặc tuTien.game.*.',
        });
      }
    }
  });

  if (!pushesToTuTienMods) {
    issues.push({
      id: 'mainjs_no_push',
      severity: 'error',
      file: 'main.js',
      code: 'NO_TUTIENMODS_PUSH',
      message: `main.js không đẩy mod nào vào tuTienMods (id "${expectedModId}").`,
      fixHint: 'Chuyển sang (window.tuTienMods = window.tuTienMods || []).push({ id, boot, ready }).',
    });
  } else if (expectedModId && !registeredIds.includes(expectedModId)) {
    issues.push({
      id: 'mainjs_id_mismatch',
      severity: 'error',
      file: 'main.js',
      code: 'MOD_ID_MISMATCH',
      message: `ID đăng ký trong main.js (${registeredIds.join(', ') || 'không rõ'}) không khớp mod.yaml ("${expectedModId}").`,
      fixHint: `Đồng bộ id: '${expectedModId}' trong main.js.`,
    });
  }

  return {
    syntaxValid: true,
    pushesToTuTienMods,
    registeredIds,
    issues,
  };
}
