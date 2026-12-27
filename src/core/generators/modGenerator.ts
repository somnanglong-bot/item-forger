import yaml from 'js-yaml';
import JSZip from 'jszip';
import type { ImportedModItem, ItemDraft, ModMeta, SetDraft } from '../types';
import {
  PASSIVE_SPECS,
  TESTED_STAT_SPECS,
  computeUpgradeStages,
  getGradeInfo,
  roundNum,
  sanitizeSlug,
} from '../rules/gameRules';

export interface GeneratedModBundle {
  files: Record<string, string>;
  binaryAssets: Record<string, Uint8Array>;
  itemIds: string[];
  setId: string | null;
}

function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const parts = dataUrl.split(',');
  if (parts.length < 2) return null;
  const raw = atob(parts[1]);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    arr[i] = raw.charCodeAt(i);
  }
  return arr;
}

function parseMoreKeys(rawYaml: string): Record<string, unknown> {
  if (!rawYaml.trim()) return {};
  try {
    const parsed = yaml.load(rawYaml);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignored during live preview; surfaced by validator
  }
  return {};
}

export function buildItemYamlEntries(
  meta: ModMeta,
  item: ItemDraft,
): Array<{
  filename: string;
  i18nFilename: string;
  entries: Record<string, unknown>[];
  i18nMap: Record<string, Record<string, string>>;
  itemId: string;
  slugWithStage: string;
}> {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const safeSlug = sanitizeSlug(item.slug, 'vat_pham');
  const stages = computeUpgradeStages(safeMod, item);
  const baseInfo = getGradeInfo(item.grade);
  const extraKeys = parseMoreKeys(item.moreKeysYaml);

  const parsedTags = item.tags
    .split(',')
    .map((t) => sanitizeSlug(t, ''))
    .filter(Boolean);

  return stages.map((stageRow, idx) => {
    const stageInfo = getGradeInfo(stageRow.grade);
    const scaleRatio = item.autoBalance
      ? stageInfo.passiveScale / baseInfo.passiveScale
      : Math.pow(item.statMultiplier || 1.15, idx);

    const slugWithStage = `${safeSlug}${stageRow.suffix}`;
    const fullId = stageRow.fullId;
    const displayName =
      idx === 0 ? item.name.trim() || slugWithStage : `${item.name.trim() || slugWithStage} +${idx}`;

    const entry: Record<string, unknown> = {
      id: fullId,
      name: displayName,
      type: item.type,
      grade_level: stageRow.grade,
      realm: stageRow.realm,
      element: [item.element],
      price: stageRow.price,
      shape: item.shape.length > 0 ? item.shape : ['X'],
    };

    if (parsedTags.length > 0) {
      entry.tag = parsedTags;
    }

    if (item.type === 'artifact' && item.weaponKind) {
      entry.weapon_kind = item.weaponKind;
    }

    if (item.familiarKind) {
      entry.familiar = {
        type: item.familiarKind,
        discount: true,
      };
    }

    if (stageRow.spiritualPower !== null && stageRow.spiritualPower > 0) {
      entry.spiritual_power = stageRow.spiritualPower;
    }

    // Passives + tested_stat
    const passivesObj: Record<string, unknown> = {};
    for (const spec of PASSIVE_SPECS) {
      const baseVal = Number(item.passives[spec.key]);
      if (Number.isFinite(baseVal) && baseVal > 0) {
        const scaled = roundNum(baseVal * scaleRatio, 4);
        const cap = roundNum(spec.grade1Max * stageInfo.passiveScale, 4);
        passivesObj[spec.key] = item.autoBalance ? Math.min(scaled, cap) : scaled;
      }
    }

    const testedObj: Record<string, number> = {};
    for (const spec of TESTED_STAT_SPECS) {
      const baseVal = Number(item.testedStats[spec.key]);
      if (Number.isFinite(baseVal) && baseVal > 0) {
        testedObj[spec.key] = Math.max(1, Math.round(baseVal * Math.sqrt(scaleRatio)));
      }
    }
    if (Object.keys(testedObj).length > 0) {
      passivesObj.tested_stat = testedObj;
    }
    if (Object.keys(passivesObj).length > 0) {
      entry.passives = passivesObj;
    }

    // Battle skill
    const hasSkill = item.skill.name.trim().length > 0;
    if (hasSkill) {
      const skillObj: Record<string, unknown> = {
        name: item.skill.name.trim(),
        skill_type: item.skill.skill_type,
        skill_power: stageRow.skillPower ?? item.skill.skill_power,
        fee: stageRow.fee ?? item.skill.fee,
        cooldown: Math.max(0, Math.round(item.skill.cooldown || 0)),
      };

      const burnNum = Number(item.skill.burn);
      if (item.skill.burn.trim() !== '' && Number.isFinite(burnNum) && burnNum > 0) {
        skillObj.burn = burnNum;
      }
      if (item.skill.scope) {
        skillObj.scope = item.skill.scope;
      }
      if (item.skill.effectKind) {
        const eff: Record<string, unknown> = {
          kind: item.skill.effectKind,
          turns: Math.max(1, Math.round(item.skill.effectTurns || 1)),
          ratio: roundNum(item.skill.effectRatio || 0.3, 3),
          chance: roundNum(Math.min(1, Math.max(0, item.skill.effectChance || 1)), 3),
        };
        if (item.skill.effectKind === 'detonate') {
          eff.kinds = [item.skill.detonateStatus || 'bleed'];
        }
        skillObj.effects = [eff];
      }
      entry.skills = skillObj;
    }

    if (item.hint.trim()) {
      entry.hint = item.hint.trim();
    }
    if (item.description.trim()) {
      entry.description = item.description.trim();
    }

    // Merge user's advanced top-level YAML keys without overwriting form-owned keys
    for (const [k, v] of Object.entries(extraKeys)) {
      if (!(k in entry)) {
        entry[k] = v;
      }
    }

    const entries: Record<string, unknown>[] = [entry];

    if (item.includeRecipe && idx === 0) {
      entries.push({
        id: `dp.${safeMod}_${safeSlug}`,
        name: `Đồ Phổ ${displayName}`,
        profession: item.type === 'artifact' ? 'forging' : 'talisman_making',
        produces: fullId,
        spirit_stones: Math.max(20, Math.round(stageRow.price * 0.6)),
        description: `Bí phương luyện chế ${displayName}.`,
      });
    }

    // Flat i18n map keyed directly by entry id (NEVER wrapped in `items:`)
    const i18nEntry: Record<string, string> = {
      name: displayName,
    };
    if (item.description.trim()) {
      i18nEntry.description = item.description.trim();
    }
    if (item.hint.trim()) {
      i18nEntry.hint = item.hint.trim();
    }
    if (hasSkill) {
      i18nEntry['skills.name'] = item.skill.name.trim();
    }

    const i18nMap: Record<string, Record<string, string>> = {
      [fullId]: i18nEntry,
    };

    if (item.includeRecipe && idx === 0) {
      i18nMap[`dp.${safeMod}_${safeSlug}`] = {
        name: `Đồ Phổ ${displayName}`,
        description: `Bí phương luyện chế ${displayName}.`,
      };
    }

    return {
      filename: `content/items/${slugWithStage}.yaml`,
      i18nFilename: `i18n/vi/items/${slugWithStage}.yaml`,
      entries,
      i18nMap,
      itemId: fullId,
      slugWithStage,
    };
  });
}

export function buildSetFiles(
  meta: ModMeta,
  setDraft: SetDraft,
  allItemsLookup: Map<string, { grade: number; name: string }>,
): {
  setFullId: string;
  contentPath: string;
  contentYaml: string;
  i18nPath: string;
  i18nYaml: string;
  effectiveTwoPieceStat: string;
  effectiveTwoPieceValue: number;
  droppedGrade8Ids: string[];
} | null {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const safeSetSlug = sanitizeSlug(setDraft.setId, 'bo_trang_bi');
  const droppedGrade8Ids: string[] = [];

  const validIds = setDraft.selectedItemIds.filter((id) => {
    const info = allItemsLookup.get(id);
    if (info && info.grade >= 8) {
      droppedGrade8Ids.push(id);
      return false;
    }
    return true;
  });

  if (validIds.length < 2) return null;

  const minGrade = Math.min(
    ...validIds.map((id) => allItemsLookup.get(id)?.grade ?? 1),
  );

  // Game rule: Grade 1 tested_stat bonus is too costly -> use max_hp instead
  const forceMaxHp = minGrade <= 1 && setDraft.twoPieceStat !== 'max_hp';
  const effectiveTwoPieceStat = forceMaxHp ? 'max_hp' : setDraft.twoPieceStat;
  const effectiveTwoPieceValue = forceMaxHp
    ? Math.min(0.04, Math.max(0.01, setDraft.twoPieceValue > 0.2 ? 0.015 : setDraft.twoPieceValue))
    : setDraft.twoPieceValue;

  const setFullId = `bo.${safeMod}_${safeSetSlug}`;
  const setName = setDraft.name.trim() || 'Bộ Pháp Khí';
  const clampedPower = roundNum(Math.min(0.88, Math.max(0.69, setDraft.comboSkillPower || 0.7)), 2);
  const clampedStacks = Math.min(4, Math.max(2, Math.round(setDraft.momentumStacks || 3)));

  const tier2Passives: Record<string, unknown> =
    effectiveTwoPieceStat === 'max_hp'
      ? { max_hp: roundNum(effectiveTwoPieceValue, 4) }
      : { tested_stat: { [effectiveTwoPieceStat]: Math.max(1, Math.round(effectiveTwoPieceValue)) } };

  const comboSkill: Record<string, unknown> = {
    name: setDraft.comboSkillName.trim() || 'Hợp Kích Tuyệt Kỹ',
    skill_type: 'attack',
    skill_power: clampedPower,
    fee: 0,
    cooldown: 0,
  };

  if (setDraft.comboEffectKind) {
    comboSkill.effects = [
      {
        kind: setDraft.comboEffectKind,
        turns: Math.max(1, Math.round(setDraft.comboEffectTurns || 2)),
        ratio: roundNum(setDraft.comboEffectRatio || 0.25, 3),
        chance: roundNum(Math.min(1, Math.max(0, setDraft.comboEffectChance || 0.6)), 3),
      },
    ];
  }

  const setEntry: Record<string, unknown> = {
    id: setFullId,
    name: setName,
    description: setDraft.description.trim() || `Bộ trang bị ${setName}.`,
    set_items: validIds.slice(0, 5),
    momentum_stacks: clampedStacks,
    set_tiers: {
      2: {
        passives: tier2Passives,
      },
      [validIds.slice(0, 5).length]: {
        skills: comboSkill,
      },
    },
  };

  const contentYaml = yaml.dump([setEntry], { lineWidth: 120, noRefs: true });
  const i18nMap: Record<string, Record<string, string>> = {
    [setFullId]: {
      name: setName,
      description: setDraft.description.trim() || `Bộ trang bị ${setName}.`,
    },
  };
  const i18nYaml = yaml.dump(i18nMap, { lineWidth: 120, noRefs: true });

  return {
    setFullId,
    contentPath: `content/sets/${safeSetSlug}.yaml`,
    contentYaml,
    i18nPath: `i18n/vi/sets/${safeSetSlug}.yaml`,
    i18nYaml,
    effectiveTwoPieceStat,
    effectiveTwoPieceValue,
    droppedGrade8Ids,
  };
}

export function generateMainJs(
  meta: ModMeta,
  itemIds: string[],
  iconMap: Array<{ fullId: string; iconPath: string }>,
): string {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const assetLines = iconMap
    .map((entry) => `      tt.assets.set('item', '${entry.fullId}', mod.assetUrl('${entry.iconPath}'));`)
    .join('\n');

  const claimLines = itemIds
    .map((id) => `          h.addItem('${id}', 1);`)
    .join('\n');

  return `// Auto-generated by Item Forge (Vạn Kiếp Tu Tiên — YAML-First)
// Chỉ đăng ký lifecycle hooks & nút nhận/test; mọi stat/passive/skill nằm trong content/items/*.yaml

(window.tuTienMods = window.tuTienMods || []).push({
  id: '${safeMod}',

  boot(tt, mod) {
    // Đăng ký hành động nhận vật phẩm test (an toàn, không sửa trực tiếp tt.state())
    mod.addAction('claim_all', (ctx, args, h) => {
      try {
${claimLines || `          // Chưa có vật phẩm nào`}
      } catch (err) {
        console.warn('[${safeMod}] claim_all error:', err);
      }
      return 'khong_tick';
    });
  },

  ready(tt, mod) {
    // Đăng ký ảnh icon (nếu có)
${assetLines || `    // Không có icon tùy chỉnh`}

    // Thêm nút nhận nhanh trong giao diện mod để thử nghiệm
    if (mod.ui && typeof mod.ui.addDock === 'function') {
      mod.ui.addDock({
        id: '${safeMod}_claim',
        label: 'Nhận ${meta.name.replace(/'/g, "\\'")}',
        onClick() {
          if (tt.game && typeof tt.game.modAction === 'function') {
            tt.game.modAction('${safeMod}', 'claim_all', {});
          }
        },
      });
    }
  },
});
`;
}

export function generateModBundle(
  meta: ModMeta,
  items: ItemDraft[],
  setDraft?: SetDraft | null,
  importedItems: ImportedModItem[] = [],
): GeneratedModBundle {
  const safeMod = sanitizeSlug(meta.id, 'vi_du');
  const files: Record<string, string> = {};
  const binaryAssets: Record<string, Uint8Array> = {};
  const allItemIds: string[] = [];
  const iconMap: Array<{ fullId: string; iconPath: string }> = [];
  const itemLookup = new Map<string, { grade: number; name: string }>();

  // 1. mod.yaml
  const modYamlObj: Record<string, unknown> = {
    id: safeMod,
    name: meta.name.trim() || 'My Item Mod',
    version: meta.version.trim() || '1.0.0',
    author: meta.author.trim() || 'me',
    api_version: 1,
    content_keys: 'en',
    script: 'main.js',
  };
  files['mod.yaml'] = yaml.dump(modYamlObj, { lineWidth: 120, noRefs: true });

  // 2. Items (top-level YAML array per file, flat i18n map per file)
  const imagePrompts: string[] = [
    `# Icon Prompts — ${meta.name}`,
    '',
    'Quy chuẩn icon Vạn Kiếp Tu Tiên: nền trong suốt (RGBA), kích thước `128x128`, định dạng `.webp`, dung lượng `<= 70 kB`, phong cách công bút tiên hiệp (Gongbi Xuanhuan).',
    '',
  ];

  for (const item of items) {
    const builtStages = buildItemYamlEntries(meta, item);
    for (const stage of builtStages) {
      files[stage.filename] = yaml.dump(stage.entries, { lineWidth: 120, noRefs: true });
      files[stage.i18nFilename] = yaml.dump(stage.i18nMap, { lineWidth: 120, noRefs: true });
      allItemIds.push(stage.itemId);
      const firstEntry = stage.entries[0];
      itemLookup.set(stage.itemId, {
        grade: Number(firstEntry.grade_level) || 1,
        name: String(firstEntry.name || stage.itemId),
      });

      if (item.icon) {
        const ext = item.icon.mimeType.includes('webp') ? 'webp' : 'png';
        const iconPath = `img/items/${safeMod}_${stage.slugWithStage}.${ext}`;
        const bytes = dataUrlToBytes(item.icon.dataUrl);
        if (bytes) {
          binaryAssets[iconPath] = bytes;
          iconMap.push({ fullId: stage.itemId, iconPath });
        }
      }
    }

    imagePrompts.push(
      `## ${item.name} (\`img/items/${safeMod}_${sanitizeSlug(item.slug)}.webp\`)`,
      `- **Loại:** ${item.type} · **Ngũ hành:** ${item.element} · **Phẩm:** ${item.grade}`,
      `- **Prompt gợi ý:** Traditional Chinese Gongbi painting style xianxia ${item.type} icon, "${item.name}", ${item.element} elemental aura, clean silhouette centered on transparent background, crisp edges for 128x128 UI icon, no text, no watermark.`,
      '',
    );
  }

  // Include imported items in lookup & copy them into combined mod when building a set
  for (const imp of importedItems) {
    itemLookup.set(imp.fullId, { grade: imp.grade, name: imp.name });
  }

  // 3. Optional Set (`bo.*`)
  let generatedSetId: string | null = null;
  if (setDraft && setDraft.selectedItemIds.length >= 2) {
    const builtSet = buildSetFiles(meta, setDraft, itemLookup);
    if (builtSet) {
      files[builtSet.contentPath] = builtSet.contentYaml;
      files[builtSet.i18nPath] = builtSet.i18nYaml;
      generatedSetId = builtSet.setFullId;

      // If any selected set item came from imported zips, include its YAML so the combined zip is self-contained
      const selectedImported = importedItems.filter((imp) =>
        setDraft.selectedItemIds.includes(imp.fullId),
      );
      if (selectedImported.length > 0) {
        const impSlug = sanitizeSlug(setDraft.setId, 'bo') + '_imported';
        files[`content/items/${impSlug}.yaml`] = yaml.dump(
          selectedImported.map((x) => x.rawEntry),
          { lineWidth: 120, noRefs: true },
        );
      }
    }
  }

  // 4. main.js
  files['main.js'] = generateMainJs(meta, allItemIds, iconMap);

  // 5. README.md & images.md
  files['README.md'] = `# ${meta.name} (\`${safeMod}\`)

- **Phiên bản:** ${meta.version}
- **Tác giả:** ${meta.author}
- **Số vật phẩm:** ${allItemIds.length}
${generatedSetId ? `- **Bộ trang bị:** \`${generatedSetId}\`\n` : ''}
## Cài đặt vào Vạn Kiếp Tu Tiên

1. Mở game -> **Cài đặt (Settings)** -> **Mods** -> **Cài mod (Install mod)**.
2. Chọn file \`${safeMod}.zip\` vừa tải từ Item Forge.
3. Bật mod và tải lại trang.
4. Nếu có lỗi khởi động, thêm \`?nomods\` vào cuối đường dẫn trình duyệt.
`;

  files['images.md'] = imagePrompts.join('\n');

  return {
    files,
    binaryAssets,
    itemIds: allItemIds,
    setId: generatedSetId,
  };
}

export async function exportBundleToZipBlob(
  files: Record<string, string>,
  binaryAssets: Record<string, Uint8Array> = {},
): Promise<Blob> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content);
  }
  for (const [path, bytes] of Object.entries(binaryAssets)) {
    zip.file(path, bytes);
  }
  return zip.generateAsync({ type: 'blob' });
}

export async function exportBundleToUint8Array(
  files: Record<string, string>,
  binaryAssets: Record<string, Uint8Array> = {},
): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content);
  }
  for (const [path, bytes] of Object.entries(binaryAssets)) {
    zip.file(path, bytes);
  }
  return zip.generateAsync({ type: 'uint8array' });
}
