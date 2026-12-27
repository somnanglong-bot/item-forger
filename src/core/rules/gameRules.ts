import type {
  ElementKind,
  FamiliarKind,
  ItemDraft,
  PassiveKey,
  SkillEffectKind,
  TestedStatKey,
  WeaponKind,
} from '../types';

export interface GradeInfo {
  grade: number;
  viName: string;
  enName: string;
  realm: number;
  priceBase: number;
  feeMin: number;
  feeMax: number;
  feeDefault: number;
  skillPowerBase: number;
  skillPowerMax: number;
  spiritualPowerBase: number;
  passiveScale: number;
  canJoinSet: boolean;
}

export const GRADE_TABLE: Record<number, GradeInfo> = {
  1: {
    grade: 1,
    viName: 'Phàm Phẩm',
    enName: 'Mortal',
    realm: 0,
    priceBase: 12,
    feeMin: 0.8,
    feeMax: 1.2,
    feeDefault: 1.0,
    skillPowerBase: 0.9,
    skillPowerMax: 1.15,
    spiritualPowerBase: 0.5,
    passiveScale: 1.0,
    canJoinSet: true,
  },
  2: {
    grade: 2,
    viName: 'Hoàng Phẩm',
    enName: 'Yellow',
    realm: 0,
    priceBase: 36,
    feeMin: 1.0,
    feeMax: 1.6,
    feeDefault: 1.2,
    skillPowerBase: 1.05,
    skillPowerMax: 1.35,
    spiritualPowerBase: 0.7,
    passiveScale: 1.35,
    canJoinSet: true,
  },
  3: {
    grade: 3,
    viName: 'Huyền Phẩm',
    enName: 'Profound',
    realm: 1,
    priceBase: 120,
    feeMin: 1.2,
    feeMax: 2.0,
    feeDefault: 1.5,
    skillPowerBase: 1.25,
    skillPowerMax: 1.6,
    spiritualPowerBase: 1.0,
    passiveScale: 1.8,
    canJoinSet: true,
  },
  4: {
    grade: 4,
    viName: 'Địa Phẩm',
    enName: 'Earth',
    realm: 2,
    priceBase: 450,
    feeMin: 1.5,
    feeMax: 2.6,
    feeDefault: 2.0,
    skillPowerBase: 1.48,
    skillPowerMax: 1.9,
    spiritualPowerBase: 1.35,
    passiveScale: 2.35,
    canJoinSet: true,
  },
  5: {
    grade: 5,
    viName: 'Thiên Phẩm',
    enName: 'Heaven',
    realm: 3,
    priceBase: 1500,
    feeMin: 2.0,
    feeMax: 3.4,
    feeDefault: 2.6,
    skillPowerBase: 1.75,
    skillPowerMax: 2.25,
    spiritualPowerBase: 1.8,
    passiveScale: 3.0,
    canJoinSet: true,
  },
  6: {
    grade: 6,
    viName: 'Tiên Phẩm',
    enName: 'Immortal',
    realm: 4,
    priceBase: 4500,
    feeMin: 2.5,
    feeMax: 4.2,
    feeDefault: 3.3,
    skillPowerBase: 2.05,
    skillPowerMax: 2.65,
    spiritualPowerBase: 2.4,
    passiveScale: 3.8,
    canJoinSet: true,
  },
  7: {
    grade: 7,
    viName: 'Thần Phẩm',
    enName: 'Divine',
    realm: 5,
    priceBase: 12000,
    feeMin: 3.0,
    feeMax: 5.2,
    feeDefault: 4.0,
    skillPowerBase: 2.4,
    skillPowerMax: 3.1,
    spiritualPowerBase: 3.1,
    passiveScale: 4.8,
    canJoinSet: true,
  },
  8: {
    grade: 8,
    viName: 'Nghịch Thiên',
    enName: 'Heaven-Defying',
    realm: 2,
    priceBase: 24000,
    feeMin: 3.5,
    feeMax: 6.0,
    feeDefault: 4.8,
    skillPowerBase: 2.8,
    skillPowerMax: 3.6,
    spiritualPowerBase: 4.0,
    passiveScale: 6.0,
    canJoinSet: false,
  },
};

export const REALM_LABELS: Record<number, string> = {
  0: '0 — Phàm Nhân (Mortal)',
  1: '1 — Luyện Khí (Qi Refining)',
  2: '2 — Trúc Cơ (Foundation)',
  3: '3 — Kết Đan (Core Formation)',
  4: '4 — Nguyên Anh (Nascent Soul)',
  5: '5 — Hóa Thần (Spirit Transformation)',
};

export const ELEMENTS: Array<{ value: ElementKind; label: string; color: string }> = [
  { value: 'neutral', label: 'Trung Lập (neutral)', color: '#78716c' },
  { value: 'metal', label: 'Kim (metal)', color: '#b48a2c' },
  { value: 'wood', label: 'Mộc (wood)', color: '#2d6a4f' },
  { value: 'water', label: 'Thủy (water)', color: '#1d6fa5' },
  { value: 'fire', label: 'Hỏa (fire)', color: '#b83b28' },
  { value: 'earth', label: 'Thổ (earth)', color: '#8a5a2b' },
  { value: 'lightning', label: 'Lôi (lightning)', color: '#6d3fb5' },
  { value: 'ice', label: 'Băng (ice)', color: '#0e8ea8' },
  { value: 'wind', label: 'Phong (wind)', color: '#2a8c76' },
  { value: 'dark', label: 'Ám (dark)', color: '#4c2a6a' },
];

export const WEAPON_KINDS: Array<{ value: WeaponKind; label: string }> = [
  { value: '', label: 'Không (None)' },
  { value: 'sword', label: 'Kiếm (sword)' },
  { value: 'saber', label: 'Đao (saber)' },
  { value: 'heavy_weapon', label: 'Trọng Binh (heavy_weapon)' },
  { value: 'hidden_weapon', label: 'Ám Khí (hidden_weapon)' },
];

export const FAMILIAR_KINDS: Array<{ value: FamiliarKind; label: string }> = [
  { value: '', label: 'Không (None)' },
  { value: 'soul', label: 'Hồn (soul — Luyện Hồn Quyết −20%)' },
  { value: 'puppet', label: 'Khôi Lỗi (puppet — untested)' },
  { value: 'corpse', label: 'Thi Khôi (corpse — untested)' },
  { value: 'beast', label: 'Linh Thú (beast — untested)' },
  { value: 'gu', label: 'Cổ Trùng (gu — untested)' },
];

/**
 * Grade 1 single-stat maximums from the game validator's shared budget.
 * Each passive fraction is normalized by its Grade 1 cap * grade passiveScale.
 * Each tested_stat integer counts 1 budget point out of a Grade 1 shared max of 2 points.
 */
export interface PassiveSpec {
  key: PassiveKey;
  label: string;
  grade1Max: number;
  step: number;
  placeholder: string;
  tooltip: string;
}

export const PASSIVE_SPECS: PassiveSpec[] = [
  {
    key: 'max_hp',
    label: 'max_hp (Khí Huyết)',
    grade1Max: 0.04,
    step: 0.005,
    placeholder: '0.015',
    tooltip: 'Tăng khí huyết (HP). Dạng thập phân: 0.015 ≈ 1.5%. Giới hạn bậc 1 nếu dùng đơn lẻ: 0.04 (ngân sách chung).',
  },
  {
    key: 'body_guard',
    label: 'body_guard (Hộ Thể)',
    grade1Max: 0.02,
    step: 0.001,
    placeholder: '0.007',
    tooltip: 'Giảm sát thương nhận vào. Ví dụ chuẩn bậc 1: 0.007. Giới hạn bậc 1 dùng đơn lẻ: 0.02.',
  },
  {
    key: 'spell_power',
    label: 'spell_power (Pháp Lực)',
    grade1Max: 0.04,
    step: 0.005,
    placeholder: '0.02',
    tooltip: 'Tăng uy lực pháp thuật, khiên và hồi phục. 0.02 ≈ 2%. Giới hạn bậc 1 dùng đơn lẻ: 0.04.',
  },
  {
    key: 'cultivation_speed',
    label: 'cultivation_speed (Tốc Tu)',
    grade1Max: 0.081,
    step: 0.01,
    placeholder: '0.04',
    tooltip: 'Tăng tốc độ tu luyện. Giới hạn bậc 1 dùng đơn lẻ: 0.081.',
  },
  {
    key: 'breakthrough',
    label: 'breakthrough (Đột Phá)',
    grade1Max: 0.04,
    step: 0.005,
    placeholder: '0.02',
    tooltip: 'Cộng tỷ lệ đột phá đại cảnh giới. Giới hạn bậc 1 dùng đơn lẻ: 0.04.',
  },
  {
    key: 'concealment',
    label: 'concealment (Liễm Tức)',
    grade1Max: 20.312,
    step: 1,
    placeholder: '5',
    tooltip: 'Ẩn giấu khí tức trước kẻ khác. Giới hạn bậc 1 dùng đơn lẻ: 20.312.',
  },
  {
    key: 'heart_demon_resistance',
    label: 'heart_demon_resistance (Kháng Tâm Ma)',
    grade1Max: 0.04,
    step: 0.005,
    placeholder: '0.02',
    tooltip: 'Kháng tâm ma. Giới hạn bậc 1 dùng đơn lẻ: 0.04.',
  },
];

export interface TestedStatSpec {
  key: TestedStatKey;
  viLabel: string;
  tooltip: string;
}

export const TESTED_STAT_SPECS: TestedStatSpec[] = [
  { key: 'divine_sense', viLabel: 'Thần Thức (divine_sense)', tooltip: 'Số nguyên (vd: 2). Mỗi điểm tốn 1 điểm ngân sách (tối đa 2 ở bậc 1).' },
  { key: 'comprehension', viLabel: 'Ngộ Tính (comprehension)', tooltip: 'Tốc độ lĩnh ngộ. Số nguyên; mỗi điểm tốn 1 điểm ngân sách.' },
  { key: 'constitution', viLabel: 'Căn Cốt (constitution)', tooltip: 'Tư chất thân thể. Số nguyên; mỗi điểm tốn 1 điểm ngân sách.' },
  { key: 'dao_heart', viLabel: 'Đạo Tâm (dao_heart)', tooltip: 'Độ vững tâm cảnh. Số nguyên; mỗi điểm tốn 1 điểm ngân sách.' },
  { key: 'luck', viLabel: 'Khí Vận (luck)', tooltip: 'Vận may kỳ ngộ. Số nguyên; mỗi điểm tốn 1 điểm ngân sách.' },
  { key: 'agility', viLabel: 'Thân Pháp (agility)', tooltip: 'Tốc độ ra đòn & né tránh. Số nguyên; mỗi điểm tốn 1 điểm ngân sách.' },
];

export interface EffectPreset {
  kind: SkillEffectKind;
  label: string;
  turns: number;
  ratio: number;
  chance: number;
  note: string;
}

export const EFFECT_PRESETS: EffectPreset[] = [
  { kind: '', label: 'Không có hiệu ứng phụ', turns: 1, ratio: 0.3, chance: 1, note: '' },
  { kind: 'afterimage', label: 'afterimage (Tàn Ảnh / Lingering Echo)', turns: 1, ratio: 0.3, chance: 1, note: 'Đã xác nhận trong vật phẩm gốc' },
  { kind: 'bleed', label: 'bleed (Xuất Huyết)', turns: 2, ratio: 0.15, chance: 0.75, note: 'Sát thương duy trì theo lượt' },
  { kind: 'burn', label: 'burn (Thiêu Đốt)', turns: 2, ratio: 0.18, chance: 0.7, note: 'Đốt sát thương hỏa' },
  { kind: 'chill', label: 'chill (Hàn Ý)', turns: 2, ratio: 0.2, chance: 0.7, note: 'Làm chậm / giảm tốc' },
  { kind: 'poison', label: 'poison (Trúng Độc)', turns: 3, ratio: 0.12, chance: 0.75, note: 'Tích tầng độc' },
  { kind: 'decay', label: 'decay (Suy Bại — giảm hồi phục)', turns: 2, ratio: 0.25, chance: 0.6, note: 'Giảm hiệu quả hồi máu' },
  { kind: 'sunder', label: 'sunder (Phá Giáp)', turns: 2, ratio: 0.2, chance: 0.8, note: 'Giảm hộ thể mục tiêu' },
  { kind: 'stun', label: 'stun (Choáng / Khống Chế)', turns: 1, ratio: 0.25, chance: 0.35, note: 'Khống chế mất lượt' },
  { kind: 'shield', label: 'shield (Hộ Thuẫn)', turns: 2, ratio: 0.25, chance: 1, note: 'Tạo lớp khiên bảo vệ' },
  { kind: 'detonate', label: 'detonate (Kích Nổ Trạng Thái)', turns: 1, ratio: 0.35, chance: 1, note: 'Kích nổ trạng thái chọn bên dưới' },
];

export const SHAPE_PRESETS: Array<{ name: string; rows: string[] }> = [
  { name: '1×1', rows: ['X'] },
  { name: '1×2 Dọc', rows: ['X', 'X'] },
  { name: '2×1 Ngang', rows: ['XX'] },
  { name: '1×3 Kiếm', rows: ['X', 'X', 'X'] },
  { name: 'L-3', rows: ['X.', 'XX'] },
  { name: 'T-4', rows: ['XXX', '.X.'] },
  { name: '2×2 Ấn', rows: ['XX', 'XX'] },
];

export function sanitizeSlug(input: string, fallback = 'vat_pham'): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  return cleaned || fallback;
}

export function roundNum(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function getGradeInfo(grade: number): GradeInfo {
  const clamped = Math.min(8, Math.max(1, Math.round(grade || 1)));
  return GRADE_TABLE[clamped];
}

export interface BudgetSummary {
  usedFraction: number;
  passiveFraction: number;
  testedStatFraction: number;
  testedStatPoints: number;
  testedStatMax: number;
  isOverBudget: boolean;
  scaleFactor: number;
}

/**
 * Computes the shared passive + tested_stat budget usage for an item at its grade.
 * 1.00 = 100% of the validator's shared budget for that grade.
 */
export function computePassiveBudget(item: ItemDraft): BudgetSummary {
  const info = getGradeInfo(item.grade);
  const scale = info.passiveScale;

  let passiveFraction = 0;
  for (const spec of PASSIVE_SPECS) {
    const raw = Number(item.passives[spec.key]);
    if (Number.isFinite(raw) && raw > 0) {
      passiveFraction += raw / (spec.grade1Max * scale);
    }
  }

  // Grade 1 tested_stat cap is 2 points; scales gently with grade up to 8 points at Grade 8
  const testedStatMax = Math.max(2, Math.round(2 * Math.sqrt(scale)));
  let testedStatPoints = 0;
  for (const spec of TESTED_STAT_SPECS) {
    const raw = Number(item.testedStats[spec.key]);
    if (Number.isFinite(raw) && raw > 0) {
      testedStatPoints += Math.floor(raw);
    }
  }

  const testedStatFraction = testedStatPoints / testedStatMax;
  const usedFraction = roundNum(passiveFraction + testedStatFraction, 4);
  const isOverBudget = usedFraction > 1.0001;
  const scaleFactor = isOverBudget ? 1 / usedFraction : 1;

  return {
    usedFraction,
    passiveFraction: roundNum(passiveFraction, 4),
    testedStatFraction: roundNum(testedStatFraction, 4),
    testedStatPoints,
    testedStatMax,
    isOverBudget,
    scaleFactor,
  };
}

/**
 * Scales down passives & tested_stats proportionally so total shared budget <= 100%.
 */
export function autoScaleItemPassives(item: ItemDraft): ItemDraft {
  const budget = computePassiveBudget(item);
  if (!budget.isOverBudget) return item;

  const factor = 0.98 / budget.usedFraction;
  const nextPassives = { ...item.passives };
  for (const spec of PASSIVE_SPECS) {
    const raw = Number(item.passives[spec.key]);
    if (Number.isFinite(raw) && raw > 0) {
      nextPassives[spec.key] = String(roundNum(raw * factor, 4));
    }
  }

  const nextTested = { ...item.testedStats };
  for (const spec of TESTED_STAT_SPECS) {
    const raw = Number(item.testedStats[spec.key]);
    if (Number.isFinite(raw) && raw > 0) {
      const scaled = Math.max(0, Math.floor(raw * factor));
      nextTested[spec.key] = scaled > 0 ? String(scaled) : '';
    }
  }

  return {
    ...item,
    passives: nextPassives,
    testedStats: nextTested,
  };
}

export interface StagePreviewRow {
  stage: number;
  suffix: string;
  fullId: string;
  grade: number;
  gradeLabel: string;
  realm: number;
  price: number;
  fee: number | null;
  skillPower: number | null;
  spiritualPower: number | null;
}

export function computeUpgradeStages(modId: string, item: ItemDraft): StagePreviewRow[] {
  const safeMod = sanitizeSlug(modId, 'vi_du');
  const safeSlug = sanitizeSlug(item.slug, 'vat_pham');
  const maxExtra = Math.min(7, Math.max(0, Math.min(item.upgrades, 8 - item.grade)));
  const rows: StagePreviewRow[] = [];

  const baseInfo = getGradeInfo(item.grade);
  const hasSkill = item.skill.name.trim().length > 0;
  const baseSp = item.spiritualPower.trim() !== '' ? Number(item.spiritualPower) : null;

  for (let step = 0; step <= maxExtra; step++) {
    const stageGrade = Math.min(8, item.grade + step);
    const stageInfo = getGradeInfo(stageGrade);
    const suffix = step === 0 ? '' : `_t${step + 1}`;
    const mult = item.autoBalance
      ? stageInfo.passiveScale / baseInfo.passiveScale
      : Math.pow(item.statMultiplier || 1.15, step);

    const price = item.autoBalance
      ? stageInfo.priceBase
      : Math.round((item.price || baseInfo.priceBase) * (step + 1));

    const realm = item.autoBalance ? stageInfo.realm : Math.min(5, Math.max(0, item.realm));

    const fee = hasSkill
      ? item.autoBalance
        ? stageInfo.feeDefault
        : roundNum(item.skill.fee, 2)
      : null;

    const skillPower = hasSkill
      ? item.autoBalance
        ? roundNum(
            Math.min(
              stageInfo.skillPowerMax,
              Math.max(0.5, item.skill.skill_power * (stageInfo.skillPowerBase / baseInfo.skillPowerBase)),
            ),
            2,
          )
        : roundNum(item.skill.skill_power * mult, 2)
      : null;

    const spiritualPower =
      baseSp !== null && Number.isFinite(baseSp)
        ? item.autoBalance
          ? roundNum(baseSp * (stageInfo.spiritualPowerBase / baseInfo.spiritualPowerBase), 2)
          : roundNum(baseSp * mult, 2)
        : null;

    rows.push({
      stage: step + 1,
      suffix,
      fullId: `item.${safeMod}_${safeSlug}${suffix}`,
      grade: stageGrade,
      gradeLabel: `${stageGrade} · ${stageInfo.viName}`,
      realm,
      price,
      fee,
      skillPower,
      spiritualPower,
    });
  }

  return rows;
}

export function createDefaultItem(index = 1): ItemDraft {
  return {
    uid: `item_${Date.now()}_${index}`,
    type: 'artifact',
    slug: index === 1 ? 'thanh_phong_kiem' : `phap_khi_${index}`,
    name: index === 1 ? 'Thanh Phong Kiếm' : `Pháp Khí ${index}`,
    description:
      index === 1
        ? 'Thanh trường kiếm rèn từ Huyền Thiết, mũi kiếm mang theo dư ảnh gió lạnh.'
        : 'Một món pháp khí mang linh vận cổ xưa.',
    hint: 'Pháp khí tu tiên rèn từ Item Forge.',
    grade: 1,
    realm: 0,
    element: 'wind',
    price: 12,
    shape: ['X', 'X'],
    tags: 'artifact, sword',
    weaponKind: 'sword',
    familiarKind: '',
    spiritualPower: '',
    passives: {
      max_hp: '',
      body_guard: '',
      spell_power: '0.02',
      cultivation_speed: '',
      breakthrough: '',
      concealment: '',
      heart_demon_resistance: '',
    },
    testedStats: {
      divine_sense: '',
      comprehension: '',
      constitution: '',
      dao_heart: '',
      luck: '',
      agility: '',
    },
    moreKeysYaml: '',
    skill: {
      name: 'Thanh Phong Trảm',
      skill_type: 'attack',
      skill_power: 0.9,
      fee: 1,
      cooldown: 0,
      burn: '',
      scope: '',
      effectKind: 'afterimage',
      detonateStatus: 'bleed',
      effectTurns: 1,
      effectRatio: 0.3,
      effectChance: 1,
    },
    autoBalance: true,
    upgrades: 0,
    statMultiplier: 1.15,
    includeRecipe: false,
    icon: null,
  };
}
