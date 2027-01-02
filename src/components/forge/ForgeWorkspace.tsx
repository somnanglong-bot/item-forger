import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode,
  Image as ImageIcon,
  Layers,
  Plus,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MAX_SET_ITEMS, useForgeStore } from '@/store/useForgeStore';
import { useModBundle } from '@/store/useModBundle';
import { type Text, pick, t } from '@/core/i18n';
import { downloadZip } from '@/core/download';
import {
  ELEMENTS,
  FAMILIAR_KINDS,
  HEIRLOOM,
  OFF_SCALE_GRADE,
  PASSIVE_SPECS,
  REALM_LABELS,
  TESTED_STAT_SPECS,
  WEAPON_KINDS,
  WEAPON_NAMES,
  assignSlugs,
  computePassiveBudget,
  computeUpgradeStages,
  draftSkillShape,
  feeRange,
  getGradeInfo,
  hasOwnLimit,
  hasSkill,
  isOverAnyLimit,
  itemRole,
  mindArtFamiliarDiscount,
  type ItemRole,
  roleOfDraft,
  roundNum,
  sanitizeSlug,
  skillPowerRange,
  soloPassiveLimit,
  spiritRange,
  standardSpiritualPower,
  usualCells,
} from '@/core/rules/gameRules';
import {
  SCHOOL_PASSIVES,
  SCHOOL_PASSIVE_GRADE,
  SKILL_SPANS,
  SPECIAL_KEYS,
  type Span,
  WEAPON_POWER_MAX,
  controlChanceSpan,
  schoolPassivesFor,
  cooldownLimit,
} from '@/core/rules/skillRules';
import { buildSetFiles, listSetCandidates, missingTags, parseMoreKeys, resolveSetMembers } from '@/core/generators/modGenerator';
import { validateModFiles } from '@/core/validator/modValidator';
import { EXPORT_MAX_BYTES, processUploadedIcon } from '@/core/media/webpOptimizer';
import type {
  BattleSkillDraft,
  ElementKind,
  FamiliarKind,
  ForgeMode,
  ItemDraft,
  SkillScope,
  SkillType,
  WeaponKind,
} from '@/core/types';
import { SetForm } from '../set-builder/SetForm';
import { CorrectionList } from '../ui/CorrectionList';
import { Field } from '../ui/Field';
import { IssueList } from '../ui/IssueList';
import { NumberInput } from '../ui/NumberInput';
import { Tooltip } from '../ui/Tooltip';
import { MeridianGrid } from './MeridianGrid';
import { EffectList, SpecialRules, TraitList, fitToType } from './RuleEditors';
import { SetPieces } from './SetPieces';

const gradeName = (grade: number) => t(getGradeInfo(grade).viName, getGradeInfo(grade).enName);

const outside = (value: number, range: { min: number; max: number }) =>
  value > range.max + 0.005 || value < range.min - 0.005;

const rangeText = ([min, max]: Span) => t(`${min} đến ${max}`, `${min} to ${max}`);
/** Whether a filled-in text field is outside its range. */
const outsideText = (value: string, [min, max]: Span) => value.trim() !== '' && Number(value) > 0 && outside(Number(value), { min, max });

const ROLE_NAMES: Record<ItemRole, Text> = {
  magic_tool: { vi: 'pháp khí', en: 'pháp khí' },
  treasure: { vi: 'bảo vật', en: 'bảo vật' },
  battle_art: { vi: 'đấu pháp', en: 'đấu pháp' },
  mind_art: { vi: 'tâm pháp', en: 'tâm pháp' },
};

const MODES: Array<{ id: ForgeMode; icon: typeof Layers; label: Text; note: Text }> = [
  {
    id: 'items',
    icon: Sparkles,
    label: { vi: 'Vật phẩm riêng', en: 'Separate items' },
    note: { vi: 'Mỗi món dùng một mình, không có thưởng bộ.', en: 'Each item works on its own, with no set bonus.' },
  },
  {
    id: 'set',
    icon: Layers,
    label: { vi: 'Cả bộ', en: 'A set' },
    note: { vi: 'Rèn 2 đến 5 món và thưởng bộ, xuất chung một file .zip.', en: 'Forge 2 to 5 items and their set bonus, exported in one .zip.' },
  },
];

export function ForgeWorkspace() {
  const { items, forgeMode, setForgeMode } = useForgeStore();
  return (
    <div className="space-y-4">
      <div role="group" aria-label={t('Muốn rèn gì', 'What to forge')} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {MODES.map(({ id, icon: Icon, label, note }) => (
          <button
            key={id}
            type="button"
            aria-pressed={forgeMode === id}
            onClick={() => setForgeMode(id)}
            className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition ${
              forgeMode === id ? 'border-vermilion bg-vermilion/10' : 'border-border-warm bg-paper-card hover:border-gold'
            }`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${forgeMode === id ? 'text-vermilion' : 'text-ink-muted'}`} />
            <span>
              <span className="block text-sm font-bold text-ink">{pick(label)}</span>
              <span className="block text-xs text-ink-muted">{pick(note)}</span>
            </span>
          </button>
        ))}
      </div>
      {items.length > 0 ? <ItemForge /> : <NoItems />}
    </div>
  );
}

function NoItems() {
  const addItem = useForgeStore((s) => s.addItem);
  return (
    <div className="studio-card">
      <h2 className="text-sm font-bold text-ink">{t('Mod chưa có pháp khí hay công pháp nào', 'This mod has no artifacts or techniques')}</h2>
      <p className="mt-1 text-xs text-ink-muted">
        {t('Vẫn xuất được mod nếu có nội dung ở tab 3.', 'You can still export it when tab 3 has content.')}
      </p>
      <button
        type="button"
        onClick={() => addItem()}
        className="mt-3 inline-flex items-center gap-1 rounded-md bg-jade px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-jade/90"
      >
        <Plus className="h-3.5 w-3.5" /> {t('Thêm vật phẩm', 'Add item to mod')}
      </button>
    </div>
  );
}

function ItemForge() {
  const {
    meta,
    items,
    selectedUid,
    carried,
    selectItem,
    addItem,
    duplicateItem,
    deleteItem,
    updateItem,
    autoScaleSelectedPassives,
    forgeMode,
    setDraft,
    importedItems,
    setPiece,
    toggleSetItem,
  } = useForgeStore();

  const item = items.find((x) => x.uid === selectedUid) || items[0];
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [iconError, setIconError] = useState<string | null>(null);
  const [autoOptimizeIcon, setAutoOptimizeIcon] = useState(true);

  const patch = (change: Partial<ItemDraft>) => updateItem(item.uid, (prev) => ({ ...prev, ...change }));
  const patchSkill = (change: Partial<BattleSkillDraft>) =>
    updateItem(item.uid, (prev) => ({ ...prev, skill: { ...prev.skill, ...change } }));

  const slug = useMemo(() => assignSlugs(items).slugs.get(item.uid)!, [items, item.uid]);
  const stages = useMemo(() => computeUpgradeStages(meta.id, item, slug), [meta.id, item, slug]);
  const bundle = useModBundle();
  const issues = useMemo(
    () => [...bundle.issues, ...validateModFiles(bundle.files)].filter((i) => i.severity !== 'info'),
    [bundle],
  );
  const setMode = forgeMode === 'set';
  const [setOpen, setSetOpen] = useState(false);
  const editingSet = setMode && setOpen;
  const members = useMemo(
    () => resolveSetMembers(setDraft, listSetCandidates(meta, items, importedItems)),
    [setDraft, meta, items, importedItems],
  );
  const joined = members.filter((m) => m.grade < 8);
  const missing = Math.max(0, 2 - joined.length);
  const builtSet = useMemo(() => (editingSet ? buildSetFiles(meta, setDraft, members) : null), [editingSet, meta, setDraft, members]);
  const openItem = (uid: string) => {
    selectItem(uid);
    setSetOpen(false);
    setPreviewPath(null);
  };
  const addPiece = (kind?: Parameters<typeof addItem>[0]) => {
    addItem(kind);
    setSetOpen(false);
    setPreviewPath(null);
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const isClean = issues.length === 0;

  const base = stages[0];
  const role = roleOfDraft(item);
  const info = getGradeInfo(item.grade);
  const cells = usualCells(role, item.grade);
  const skillOn = hasSkill(item);
  const offScale = item.grade >= OFF_SCALE_GRADE;
  const budget = computePassiveBudget(item);
  const shape = draftSkillShape(item);
  const helpsAllies = ['defense', 'healing'].includes(item.skill.skill_type);
  const addedTags = missingTags(item);
  const powerRange = skillPowerRange(shape, offScale ? HEIRLOOM.quality : 1);
  const fees = feeRange(item.grade, base.skillPower ?? item.skill.skill_power, shape);
  const moreKeysError = parseMoreKeys(item.moreKeysYaml).error;
  const statLimit = soloPassiveLimit(role, item.grade, 'tested_stat');
  const trimmed = isOverAnyLimit(budget);

  const spiritStandard = standardSpiritualPower(role, item.grade);
  const spirit = spiritRange(role, item.grade);
  const spiritHint =
    role === 'mind_art'
      ? t(`${roundNum(spirit.min, 2)} đến ${roundNum(spirit.max, 2)}`, `${roundNum(spirit.min, 2)} to ${roundNum(spirit.max, 2)}`)
      : role === 'treasure'
        ? t(
            `chuẩn ${roundNum(spiritStandard, 2)}, chiếm 60% ngân sách nội tại`,
            `standard ${roundNum(spiritStandard, 2)}, which takes 60% of the passive budget`,
          )
        : null;

  const filePaths = Object.keys(bundle.files);
  const ownPath = editingSet ? (builtSet?.contentPath ?? 'mod.yaml') : `content/items/${slug}.yaml`;
  const activePreviewPath =
    previewPath && filePaths.includes(previewPath) ? previewPath : filePaths.includes(ownPath) ? ownPath : filePaths[0];

  const handleCopyPreview = async () => {
    await navigator.clipboard.writeText(bundle.files[activePreviewPath] ?? '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleIconFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Lets the same file be chosen again after removing it
    input.value = '';
    if (!file) return;
    const uid = item.uid;
    setIconError(null);
    try {
      const icon = await processUploadedIcon(file, autoOptimizeIcon);
      updateItem(uid, (prev) => ({ ...prev, icon }));
    } catch (err) {
      setIconError((err as Error).message);
    }
  };

  const handleGradeChange = (grade: number) => {
    const info = getGradeInfo(grade);
    updateItem(item.uid, (prev) => ({
      ...prev,
      grade,
      realm: prev.autoBalance || grade === 1 ? info.realm : prev.realm,
      price: prev.autoBalance ? info.priceBase : prev.price,
      upgrades: Math.min(prev.upgrades, 8 - grade),
    }));
  };

  const handleAutoBalanceChange = (autoBalance: boolean) => {
    // Turning it off starts manual editing from the balanced numbers.
    if (autoBalance) patch({ autoBalance });
    else {
      updateItem(item.uid, (prev) => ({
        ...prev,
        autoBalance,
        realm: base.realm,
        price: base.price,
        skill: {
          ...prev.skill,
          skill_power: base.skillPower ?? prev.skill.skill_power,
          fee: base.fee ?? prev.skill.fee,
        },
      }));
    }
  };

  const wantedRole = itemRole(item.type, !item.noSkill);

  const handleRoleChange = (next: ItemRole) =>
    patch({
      type: next === 'treasure' || next === 'magic_tool' ? 'artifact' : 'technique',
      noSkill: next === 'treasure' || next === 'mind_art',
    });

  const discount = Math.round((role === 'treasure' ? 0.1 : mindArtFamiliarDiscount(item.grade)) * 100);
  const familiarHint = !item.familiarKind
    ? null
    : role === 'mind_art'
      ? t(`mở loại này, ngự lực −${discount}%`, `unlocks this kind, control cost −${discount}%`)
      : role === 'treasure'
        ? t(`ngự lực −${discount}%, không mở loại`, `control cost −${discount}%, does not unlock the kind`)
        : t('có chiêu nên không mở loại, không giảm ngự lực', 'with a skill it neither unlocks the kind nor lowers the cost');

  const handleFamiliarChange = (familiarKind: FamiliarKind) => {
    const tags = item.tags.split(',').map((x) => x.trim()).filter(Boolean);
    if (familiarKind === 'soul') for (const tag of ['familiar', 'ghost']) if (!tags.includes(tag)) tags.push(tag);
    patch({ familiarKind, tags: tags.join(', ') });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        {/* Items of the mod, or of the set */}
        <div className="studio-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">
              {setMode
                ? `${t('Các món của bộ (2 đến 5)', 'Items of the set (2 to 5)')} · ${joined.length}/${MAX_SET_ITEMS}`
                : `${t('Vật phẩm trong mod', 'Items in this mod')} (${items.length})`}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => addPiece()}
                className="inline-flex items-center gap-1 rounded-md bg-jade px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-jade/90"
              >
                <Plus className="h-3.5 w-3.5" /> {t('Thêm vật phẩm', 'Add item to mod')}
              </button>
              <button
                type="button"
                onClick={() => addPiece('treasure')}
                className="inline-flex items-center gap-1 rounded-md bg-jade px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-jade/90"
              >
                <Plus className="h-3.5 w-3.5" /> {t('Thêm bảo vật', 'Add bảo vật')}
              </button>
              <button
                type="button"
                onClick={() => addPiece('mind_art')}
                className="inline-flex items-center gap-1 rounded-md bg-jade px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-jade/90"
              >
                <Plus className="h-3.5 w-3.5" /> {t('Thêm tâm pháp', 'Add tâm pháp')}
              </button>
              <button
                type="button"
                disabled={editingSet}
                onClick={() => duplicateItem(item.uid)}
                className="disabled:opacity-40 inline-flex items-center gap-1 rounded-md border border-border-warm bg-paper px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
              >
                <Copy className="h-3.5 w-3.5" /> {t('Nhân bản', 'Duplicate')}
              </button>
              <button
                type="button"
                disabled={editingSet}
                onClick={() => deleteItem(item.uid)}
                className="inline-flex items-center gap-1 rounded-md border border-border-warm bg-paper px-2.5 py-1.5 text-xs font-medium text-vermilion disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> {t('Xóa', 'Delete')}
              </button>
            </div>
          </div>

          {setMode ? (
            <SetPieces
              members={members}
              openUid={editingSet ? null : item.uid}
              onOpen={openItem}
              onPiece={setPiece}
              onRemove={(ref) => toggleSetItem(ref)}
              setOpen={editingSet}
              missing={missing}
              onOpenSet={() => {
                setSetOpen(true);
                setPreviewPath(null);
              }}
            />
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {items.map((it) => (
                <button
                  key={it.uid}
                  type="button"
                  onClick={() => openItem(it.uid)}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    it.uid === item.uid
                      ? 'border-vermilion bg-vermilion/10 font-semibold text-ink'
                      : 'border-border-warm bg-white text-ink-muted hover:border-gold'
                  }`}
                >
                  <div>{it.name || it.slug}</div>
                  <div className="font-mono text-[10px] text-ink-muted">
                    {t('Bậc', 'Grade')} {it.grade} ({gradeName(it.grade)}) · {pick(ROLE_NAMES[roleOfDraft(it)])}
                  </div>
                </button>
              ))}
            </div>
          )}
          {carried && (
            <p className="mt-2 text-[11px] text-ink-muted">
              {t(
                `Đang sửa mod đã mở. ${Object.keys(carried.files).length + Object.keys(carried.assets).length} file khác của mod được giữ nguyên khi xuất.`,
                `Editing an opened mod. Its ${Object.keys(carried.files).length + Object.keys(carried.assets).length} other files are kept when you export.`,
              )}
            </p>
          )}
        </div>

        {editingSet ? (
          <SetForm members={members} />
        ) : (
        <>
        {/* Basics */}
        <section className="studio-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-warm pb-2">
            <h2 className="text-base font-bold text-ink">{t('Thông tin cơ bản', 'Item')}</h2>
            <span className="rounded-full bg-paper-muted px-2.5 py-0.5 font-mono text-[11px] font-semibold text-vermilion">
              {base.fullId}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label={t('Loại', 'Type')}
              tip={t(
                'Pháp khí và đấu pháp có chiêu để đánh. Bảo vật và tâm pháp không có chiêu, chỉ cho linh lực mỗi lượt và nội tại. Tâm pháp còn mở được một loại ngự linh, ví dụ quỷ hồn.',
                'Magic weapons and battle arts have a battle skill. Treasures (bảo vật) and mind arts (tâm pháp) have none and give spiritual power per turn and passives. A mind art can also unlock one kind of familiar, such as ghosts.',
              )}
              hint={
                wantedRole === role
                  ? null
                  : t(`chưa có chiêu: game xem là ${ROLE_NAMES[role].vi}`, `no skill yet: the game treats it as a ${ROLE_NAMES[role].en}`)
              }
            >
              <select
                className="field-input"
                value={wantedRole}
                onChange={(e) => handleRoleChange(e.target.value as ItemRole)}
              >
                <option value="magic_tool">{t('Pháp khí (artifact có chiêu)', 'Pháp khí: weapon (artifact with a skill)')}</option>
                <option value="treasure">{t('Bảo vật (artifact không chiêu)', 'Bảo vật: treasure (artifact, no skill)')}</option>
                <option value="battle_art">{t('Đấu pháp (technique có chiêu)', 'Đấu pháp: battle art (technique with a skill)')}</option>
                <option value="mind_art">{t('Tâm pháp (technique không chiêu)', 'Tâm pháp: mind art (technique, no skill)')}</option>
              </select>
            </Field>
            <Field
              label="Id (a-z, 0-9, _)"
              tip={t(
                'Id riêng của vật phẩm. Id đầy đủ là item.<mod id>_<id này>.',
                'The item’s own id. The full id is item.<mod id>_<this>.',
              )}
              bad={slug !== sanitizeSlug(item.slug, 'vat_pham')}
              hint={
                slug !== sanitizeSlug(item.slug, 'vat_pham')
                  ? t(`Id này đã dùng, sẽ xuất là "${slug}"`, `Already used, exported as "${slug}"`)
                  : null
              }
            >
              <input
                className="field-input font-mono"
                value={item.slug}
                onChange={(e) => patch({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
              />
            </Field>
            <Field label={t('Tên', 'Name')} tip={t('Tên người chơi thấy.', 'The item name players see.')}>
              <input className="field-input" value={item.name} onChange={(e) => patch({ name: e.target.value })} />
            </Field>
            <Field
              label={t('Gợi ý (hint)', 'Hint')}
              tip={t(
                'Một dòng ngắn hiện trong đồ giám trước khi mở khóa.',
                'One short line shown in the codex before the item is unlocked.',
              )}
            >
              <input className="field-input" value={item.hint} onChange={(e) => patch({ hint: e.target.value })} />
            </Field>
            <Field
              className="sm:col-span-2"
              label={t('Mô tả', 'Description')}
              tip={t('Lời văn hiện trên vật phẩm.', 'Flavor text players see on the item.')}
            >
              <textarea
                rows={2}
                className="field-input"
                value={item.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field
              label={t('Bậc (1–8)', 'Grade (1–8)')}
              tip={t(
                'Độ hiếm từ 1 (Phàm) tới 8 (Nghịch Thiên). Mỗi lần nâng cộng 1, tối đa 8.',
                'Rarity from 1 (Mortal) to 8 (Heaven-Defying). Each upgrade adds 1, up to 8.',
              )}
              hint={offScale ? t('Bậc 8 không vào được bộ', 'Grade 8 cannot join a set') : null}
            >
              <select className="field-input" value={item.grade} onChange={(e) => handleGradeChange(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((g) => (
                  <option key={g} value={g}>
                    {g} — {gradeName(g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t('Cảnh giới (0–5)', 'Realm (0–5)')}
              tip={t(
                'Cảnh giới của vật phẩm: 0 là Phàm Nhân, 5 là Hóa Thần.',
                'Cultivation realm of the item: 0 is Mortal, 5 is Spirit Transformation.',
              )}
              hint={
                item.grade === 1
                  ? t('bậc 1 phải là 0', 'must be 0 at grade 1')
                  : item.autoBalance
                    ? t('đặt theo bậc', 'set by grade')
                    : t(`hợp với bậc ${item.grade}: ${getGradeInfo(item.grade).realm}`, `fits grade ${item.grade}: ${getGradeInfo(item.grade).realm}`)
              }
            >
              <select
                className="field-input disabled:bg-paper-muted disabled:text-ink-muted"
                value={base.realm}
                disabled={item.grade === 1 || item.autoBalance}
                onChange={(e) => patch({ realm: Number(e.target.value) })}
              >
                {Object.entries(REALM_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {pick(label)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t('Hệ', 'Element')}
              tip={t('Hệ của vật phẩm. neutral là không hệ.', 'The item’s element. neutral means no particular element.')}
              hint={
                item.element === 'light'
                  ? t(
                      'Quang Hoa: chiêu công mạnh thêm 10% mỗi loại hiệu ứng tốt trên người, kể cả thuẫn, tối đa 3 loại. Quang và Ám khắc nhau.',
                      'Radiance: attack skills deal 10% more per kind of buff on you, shields included, up to 3. Light and dark counter each other.',
                    )
                  : undefined
              }
            >
              <select
                className="field-input"
                value={item.element}
                onChange={(e) => patch({ element: e.target.value as ElementKind })}
              >
                {ELEMENTS.map((el) => (
                  <option key={el.value} value={el.value}>
                    {pick(el.label)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t('Giá', 'Price')}
              tip={t(
                'Giá bằng linh thạch. Khi tắt cân bằng tự động, mỗi lần nâng cộng thêm đúng số này.',
                'Price in spirit stones. With auto-balance off, each upgrade adds this amount again.',
              )}
              bad={outside(base.price, info.priceRange)}
              hint={
                item.autoBalance
                  ? t('đặt theo bậc', 'set by grade')
                  : t(`${info.priceRange.min} đến ${info.priceRange.max}, thường ${info.priceBase}`, `${info.priceRange.min} to ${info.priceRange.max}, usually ${info.priceBase}`)
              }
            >
              <NumberInput
                value={item.autoBalance ? base.price : item.price}
                disabled={item.autoBalance}
                onChange={(price) => patch({ price })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field
              label={t('Tag (không bắt buộc)', 'Tag (optional)')}
              tip={t(
                'Nhãn để hiệu ứng khác nhận ra, ví dụ sword hoặc body. Cách nhau bằng dấu phẩy.',
                'Labels other effects look for, such as sword or body. Separate with commas.',
              )}
            >
              <input
                className="field-input font-mono text-xs"
                value={item.tags}
                onChange={(e) => patch({ tags: e.target.value })}
                placeholder="artifact, sword"
              />
            </Field>
            <Field
              label={t('Loại binh khí', 'Weapon kind')}
              tip={t(
                'Chỉ dành cho pháp khí. Chiêu của vật phẩm nhận đặc tính chung của loại binh khí.',
                'Magic weapons only. Gives that weapon kind’s shared battle trait to its skills.',
              )}
            >
              <select
                className="field-input disabled:bg-paper-muted disabled:text-ink-muted"
                disabled={wantedRole !== 'magic_tool'}
                value={wantedRole === 'magic_tool' ? item.weaponKind : ''}
                onChange={(e) => patch({ weaponKind: e.target.value as WeaponKind })}
              >
                {WEAPON_KINDS.map((wk) => (
                  <option key={wk.value} value={wk.value}>
                    {pick(wk.label)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t('Ngự linh (familiar)', 'Familiar kind (Ngự linh)')}
              tip={t(
                'Tâm pháp mở loại ngự linh này để luyện và mang theo đánh, giảm ngự lực theo bậc. Bảo vật chỉ giảm ngự lực. Quỷ hồn cần thêm vật giữ hồn trong túi để luyện.',
                'A mind art unlocks this kind, so the player can refine it and take it into battle, and lowers its control cost by grade. A treasure only lowers the cost. Refining ghosts also needs a soul-holding item in the bag.',
              )}
              hint={
                familiarHint
              }
            >
              <select
                className="field-input"
                value={item.familiarKind}
                onChange={(e) => handleFamiliarChange(e.target.value as FamiliarKind)}
              >
                {FAMILIAR_KINDS.map((fk) => (
                  <option key={fk.value} value={fk.value}>
                    {pick(fk.label)}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="pt-1">
            <div className="field-label">
              {t('Hình (các hàng X)', 'Shape (X rows)')}
              <Tooltip
                text={t(
                  'Số ô vật phẩm chiếm trên lưới kinh mạch. Bấm ô trên lưới hoặc chọn mẫu.',
                  'Cells the item takes on the meridian grid. Click cells or pick a preset.',
                )}
              />
            </div>
            <MeridianGrid shape={item.shape} onChange={(next) => patch({ shape: next })} />
            <p className="mt-1.5 text-[11px] text-ink-muted">
              {t(`Thường gặp ở ${ROLE_NAMES[role].vi} bậc ${item.grade}: `, `Usual for a grade ${item.grade} ${ROLE_NAMES[role].en}: `)}
              {cells.min === cells.max ? cells.min : t(`${cells.min} đến ${cells.max}`, `${cells.min} to ${cells.max}`)}{' '}
              {t('ô', cells.max === 1 ? 'cell' : 'cells')}
            </p>
          </div>

          {/* Icon */}
          <div className="rounded-lg border border-border-warm bg-paper p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="field-label mb-0">
                <ImageIcon className="h-3.5 w-3.5 text-gold" />
                {t('Icon (webp hoặc png, tối đa 10 MB)', 'Icon (webp or png, max 10 MB)')}
              </div>
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <input
                  type="checkbox"
                  checked={autoOptimizeIcon}
                  onChange={(e) => setAutoOptimizeIcon(e.target.checked)}
                />
                {t('Tự thu về webp 128×128, tối đa 70 kB', 'Shrink to a 128×128 webp of at most 70 kB')}
              </label>
            </div>

            {!autoOptimizeIcon && (
              <p className="mt-1 text-[11px] text-ink-muted">
                {t(
                  'Ảnh trên 1 MB được chuyển thành webp dưới 1 MB, vì game cảnh báo khi ảnh trong mod lớn hơn mức đó.',
                  'An image over 1 MB is converted to a webp under 1 MB, because the game warns about larger images in a mod.',
                )}
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-paper focus-within:ring-2 focus-within:ring-vermilion/40">
                {t('Chọn ảnh', 'Choose image')}
                <input
                  type="file"
                  accept="image/webp,image/png"
                  className="sr-only"
                  onChange={(e) => handleIconFile(e.target)}
                />
              </label>
              {item.icon && (
                <div className="flex items-center gap-2 rounded-md border border-border-warm bg-white px-2.5 py-1.5">
                  <img
                    src={item.icon.dataUrl}
                    alt={item.name}
                    className="h-10 w-10 rounded border border-border-warm bg-paper object-contain"
                  />
                  <div className="text-[11px]">
                    <div className="font-mono font-semibold text-ink">{item.icon.filename}</div>
                    <div className={item.icon.sizeBytes <= EXPORT_MAX_BYTES ? 'font-semibold text-jade' : 'font-semibold text-vermilion'}>
                      {(item.icon.sizeBytes / 1024).toFixed(1)} kB
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => patch({ icon: null })}
                    className="ml-1 text-xs text-vermilion hover:underline"
                  >
                    {t('Gỡ', 'Remove')}
                  </button>
                </div>
              )}
              {iconError && <p className="text-xs text-vermilion">{iconError}</p>}
            </div>
          </div>
        </section>

        {/* Passives */}
        <section className="studio-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-warm pb-2">
            <div>
              <h2 className="text-base font-bold text-ink">{t('Nội tại (để trống = không có)', 'Passive effects (blank = none)')}</h2>
              <p className="text-[11px] text-ink-muted">
                {offScale
                  ? t('Game không kiểm tra bậc 8, nên app dùng giới hạn của bậc 7.', 'The game does not check grade 8, so the limits of grade 7 apply here.')
                  : budget.checkedByGame
                    ? t(
                        'Mọi nội tại và chỉ số dùng chung một ngân sách theo bậc.',
                        'All passives and character stats share one budget that grows with the grade.',
                      )
                    : t(
                        'Game chỉ kiểm tra vật phẩm không có chiêu. Với món có chiêu, các mức dưới đây là gợi ý.',
                        'The game only checks items without a skill. For an item with a skill these limits are a guide.',
                      )}
              </p>
            </div>
            {isOverAnyLimit(budget) && (
              <button
                type="button"
                onClick={autoScaleSelectedPassives}
                className="inline-flex items-center gap-1 rounded-md bg-vermilion px-2.5 py-1.5 text-xs font-semibold text-paper hover:bg-vermilion-dark"
              >
                <Scale className="h-3.5 w-3.5" /> {t('Hạ về mức tối đa', 'Lower to the maximum')}
              </button>
            )}
          </div>

          <div className="rounded-lg border border-border-warm bg-paper p-2.5">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">
                {t('Ngân sách đã dùng', 'Budget used')}: {(budget.usedFraction * 100).toFixed(0)}%
              </span>
              <span className={budget.isOverBudget ? 'font-bold text-vermilion' : 'font-semibold text-jade'}>
                {budget.isOverBudget ? t('Vượt mức tối đa', 'Over the maximum') : t('Trong mức cho phép', 'Within the limit')}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-border-warm/60">
              <div
                className={`h-full transition-all ${budget.isOverBudget ? 'bg-vermilion' : 'bg-jade'}`}
                style={{ width: `${Math.min(100, budget.usedFraction * 100)}%` }}
              />
            </div>
            <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-[11px] text-ink-muted">
              <span>
                {t('Nội tại', 'Passives')} {(budget.passiveFraction * 100).toFixed(0)}%
              </span>
              <span>
                {t('Chỉ số', 'Character stats')} {(budget.testedStatFraction * 100).toFixed(0)}%
              </span>
              {budget.spiritualFraction > 0 && <span>spiritual_power {(budget.spiritualFraction * 100).toFixed(0)}%</span>}
            </div>
            {trimmed && (
              <p className="mt-1.5 text-[11px] font-semibold text-gold">
                {t(
                  'File xuất ra sẽ được hạ về mức tối đa.',
                  'The exported values are lowered to the maximum.',
                )}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Field
              label="spiritual_power"
              tip={t(
                'Linh lực sinh ra mỗi lượt. Công pháp gốc bậc 1 dùng 0.5.',
                'Spiritual power generated per turn. Grade 1 base techniques use 0.5.',
              )}
              hint={spiritHint}
            >
              <input
                type="number"
                step="0.1"
                min="0"
                className="field-input font-mono"
                value={item.spiritualPower}
                placeholder={String(roundNum(spiritStandard, 2))}
                onChange={(e) => patch({ spiritualPower: e.target.value })}
              />
            </Field>

            {PASSIVE_SPECS.map((spec) => {
              const limit = soloPassiveLimit(role, item.grade, spec.key);
              const ownLimit = hasOwnLimit(role, spec.key);
              return (
                <Field
                  key={spec.key}
                  label={pick(spec.label)}
                  tip={pick(spec.tooltip)}
                  bad={Number(item.passives[spec.key]) > limit}
                  hint={
                    ownLimit
                      ? t(`tối đa ${limit}`, `max ${limit}`)
                      : t(`tối đa ${limit} nếu dùng một mình`, `max ${limit} if used alone (shared budget)`)
                  }
                >
                  <input
                    type="number"
                    step={spec.step}
                    min="0"
                    className="field-input font-mono"
                    value={item.passives[spec.key]}
                    placeholder={spec.placeholder}
                    onChange={(e) => patch({ passives: { ...item.passives, [spec.key]: e.target.value } })}
                  />
                </Field>
              );
            })}
          </div>

          <div className="pt-2">
            <h3 className="mb-2 text-xs font-bold text-ink-muted">
              {t('Chỉ số nhân vật (tested_stat)', 'Character stats (tested_stat)')}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {TESTED_STAT_SPECS.map((spec) => (
                <Field
                  key={spec.key}
                  label={pick(spec.label)}
                  tip={pick(spec.tooltip)}
                  bad={Number(item.testedStats[spec.key]) > statLimit}
                  hint={t(`tối đa ${statLimit} (chung ngân sách)`, `max ${statLimit} (shared budget)`)}
                >
                  <input
                    type="number"
                    step="1"
                    min="0"
                    className="field-input font-mono"
                    value={item.testedStats[spec.key]}
                    onChange={(e) => patch({ testedStats: { ...item.testedStats, [spec.key]: e.target.value } })}
                  />
                </Field>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <h3 className="mb-2 text-xs font-bold text-ink-muted">
              {t('Chiêu của một loại vũ khí mạnh thêm (weapon_power)', 'Stronger skills of one weapon kind (weapon_power)')}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {WEAPON_NAMES.map((kind) => (
                <Field
                  key={kind}
                  label={kind}
                  bad={Number(item.weaponPower[kind]) > WEAPON_POWER_MAX}
                  hint={t(`tối đa ${WEAPON_POWER_MAX} (chung ngân sách)`, `max ${WEAPON_POWER_MAX} (shared budget)`)}
                >
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={WEAPON_POWER_MAX}
                    className="field-input font-mono"
                    value={item.weaponPower[kind]}
                    onChange={(e) => patch({ weaponPower: { ...item.weaponPower, [kind]: e.target.value } })}
                  />
                </Field>
              ))}
            </div>
          </div>

          {!skillOn && item.grade >= SCHOOL_PASSIVE_GRADE && (
            <div className="pt-2">
              <h3 className="mb-2 text-xs font-bold text-ink-muted">{t('Nội tại môn phái (school_passive)', 'School passives (school_passive)')}</h3>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {schoolPassivesFor(item.type).map((key) => (
                  <label key={key} className="flex items-start gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={item.schoolPassives.includes(key)}
                      onChange={(e) =>
                        patch({ schoolPassives: e.target.checked ? [...item.schoolPassives, key] : item.schoolPassives.filter((k) => k !== key) })
                      }
                    />
                    <span>
                      {pick(SCHOOL_PASSIVES[key].label)} <span className="text-ink-muted">· tag {SCHOOL_PASSIVES[key].tag}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <Field
            className="pt-2"
            label={t('More keys (nâng cao): YAML chép từ vật phẩm thật', 'More keys (advanced): top-level YAML copied from a real item')}
            tip={t(
              'Dành cho khóa mà form chưa có. Đừng lặp lại khóa form đã ghi, ví dụ passives.',
              'For keys this form lacks. Do not repeat a key the form already writes, such as passives.',
            )}
            bad
            hint={moreKeysError && t(`Sai YAML, bị bỏ qua: ${moreKeysError}`, `Not valid YAML, left out: ${moreKeysError}`)}
          >
            <textarea
              rows={2}
              className="field-input font-mono text-xs"
              value={item.moreKeysYaml}
              placeholder="across_lives: true"
              onChange={(e) => patch({ moreKeysYaml: e.target.value })}
            />
          </Field>
        </section>

        {/* Battle skill */}
        {!item.noSkill && (
        <section className="studio-card space-y-3">
          <h2 className="border-b border-border-warm pb-2 text-base font-bold text-ink">
            {t('Chiêu thức (để trống tên nếu không có)', 'Battle skill (leave name blank for none)')}
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field className="sm:col-span-2" label={t('Tên chiêu', 'Skill name')}>
              <input className="field-input" value={item.skill.name} onChange={(e) => patchSkill({ name: e.target.value })} />
            </Field>
            <Field
              label={t('Loại chiêu', 'Skill type')}
              tip={t(
                'attack gây sát thương, defense bảo vệ, healing hồi phục, crowd_control khống chế địch.',
                'attack deals damage, defense protects, healing restores, crowd_control hinders the enemy.',
              )}
            >
              <select
                className="field-input"
                value={item.skill.skill_type}
                onChange={(e) => {
                  const skill_type = e.target.value as SkillType;
                  const helps = ['defense', 'healing'].includes(skill_type);
                  const keepsScope = helps ? ['self', 'allies', 'weakest'] : ['spread', 'all'];
                  patchSkill({
                    skill_type,
                    scope: keepsScope.includes(item.skill.scope) ? item.skill.scope : '',
                    ...fitToType(item.skill.effects, item.skill.special, skill_type),
                  });
                }}
              >
                <option value="attack">{t('attack (công)', 'attack')}</option>
                <option value="defense">{t('defense (thủ)', 'defense')}</option>
                <option value="healing">{t('healing (hồi phục)', 'healing')}</option>
                <option value="crowd_control">{t('crowd_control (khống chế)', 'crowd_control')}</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field
              label="skill_power"
              tip={t(
                'Hệ số uy lực. Khoảng hợp lệ phụ thuộc cooldown, mục tiêu và hiệu ứng, không phụ thuộc bậc.',
                'Strength multiplier of the skill. The accepted range depends on cooldown, targets and effects, not on the grade.',
              )}
              bad={skillOn && !item.autoBalance && outside(item.skill.skill_power, powerRange)}
              hint={
                !skillOn
                  ? null
                  : item.autoBalance && base.skillPower !== item.skill.skill_power
                    ? t(`xuất ra ${base.skillPower} (${powerRange.min} đến ${powerRange.max})`, `exported as ${base.skillPower} (${powerRange.min} to ${powerRange.max})`)
                    : t(`${powerRange.min} đến ${powerRange.max}`, `${powerRange.min} to ${powerRange.max}`)
              }
            >
              <NumberInput value={item.skill.skill_power} step={0.05} onChange={(skill_power) => patchSkill({ skill_power })} />
            </Field>
            <Field
              label="fee"
              tip={t('Linh lực tốn mỗi lần dùng.', 'Spiritual power spent on each use.')}
              bad={skillOn && !item.autoBalance && outside(item.skill.fee, fees)}
              hint={
                !skillOn
                  ? null
                  : item.autoBalance
                    ? t('đặt theo bậc', 'set by grade')
                    : t(`${fees.min} đến ${fees.max}`, `${fees.min} to ${fees.max}`)
              }
            >
              <NumberInput
                value={item.autoBalance ? base.fee ?? item.skill.fee : item.skill.fee}
                step={0.1}
                disabled={item.autoBalance}
                onChange={(fee) => patchSkill({ fee })}
              />
            </Field>
            <Field
              label="cooldown"
              tip={t('Số lượt chờ trước khi dùng lại.', 'Turns to wait before using the skill again.')}
              bad={item.skill.cooldown > cooldownLimit(item.grade)}
              hint={t(`0 đến ${cooldownLimit(item.grade)}`, `0 to ${cooldownLimit(item.grade)}`)}
            >
              <NumberInput max={cooldownLimit(item.grade)} value={item.skill.cooldown} onChange={(n) => patchSkill({ cooldown: Math.round(n) })} />
            </Field>
            <Field
              label={t('Nhập ma (charge)', 'Nhập ma (charge)')}
              tip={t(
                'Ma niệm tăng mỗi lần dùng chiêu, ví dụ 3. Chỉ nhân vật Tà đạo dùng được chiêu này. Cho phép skill_power cao hơn 30%. Để trống nếu không có.',
                'Nhập ma: demonic intent (ma niệm) gained each time the skill is used, for example 3. Only evil path (Tà đạo) characters can use the skill. Allows 30% more skill_power. Leave blank for none.',
              )}
              hint={rangeText(SKILL_SPANS.charge) + (addedTags.includes('demonic') ? t(' · tự thêm tag demonic', ' · adds the demonic tag') : '')}
              bad={outsideText(item.skill.charge, SKILL_SPANS.charge)}
            >
              <input
                type="number"
                min="0"
                className="field-input font-mono"
                value={item.skill.charge}
                onChange={(e) => patchSkill({ charge: e.target.value })}
              />
            </Field>
            <Field
              label={t('Đốt ma niệm (burn)', 'Burn ma niệm (burn)')}
              tip={t(
                'Ma niệm tốn khi dùng chiêu. Một công pháp băng gốc bậc 3 dùng 10. Để trống nếu không có.',
                'Đốt ma niệm: demonic intent spent to cast the skill. A base grade 3 ice technique uses 10. Leave blank for none.',
              )}
              hint={rangeText(SKILL_SPANS.burn)}
              bad={outsideText(item.skill.burn, SKILL_SPANS.burn)}
            >
              <input
                type="number"
                min="0"
                className="field-input font-mono"
                value={item.skill.burn}
                onChange={(e) => patchSkill({ burn: e.target.value })}
              />
            </Field>
            <Field
              label={t('Mục tiêu (scope)', 'Targets (scope)')}
              tip={t(
                'spread lan sang địch khác, all đánh mọi địch.',
                'Who the skill hits. spread splashes onto other enemies, all hits every enemy.',
              )}
            >
              <select
                className="field-input"
                value={item.skill.scope}
                onChange={(e) => patchSkill({ scope: e.target.value as SkillScope })}
              >
                <option value="">{t('một mục tiêu', 'one target')}</option>
                {!helpsAllies && <option value="spread">{t('spread (lan)', 'spread')}</option>}
                {!helpsAllies && <option value="all">{t('all (mọi địch)', 'all')}</option>}
                {helpsAllies && <option value="self">{t('self (bản thân)', 'self')}</option>}
                {helpsAllies && <option value="allies">{t('allies (đồng minh)', 'allies')}</option>}
                {helpsAllies && <option value="weakest">{t('weakest (đồng minh yếu nhất)', 'weakest (ally)')}</option>}
              </select>
            </Field>
            {item.skill.skill_type === 'crowd_control' && (
              <>
                <Field
                  label={t('Tỷ lệ khống chế', 'controlChance (0–1)')}
                  tip={t(
                    'controlChance: tỷ lệ làm mục tiêu mất lượt. Tỷ lệ thấp hơn cho phép skill_power cao hơn. Để trống thì game lấy theo cảnh giới.',
                    'Chance to make the target lose its turn. A lower chance allows more skill_power. Left blank, the game uses a chance by realm.',
                  )}
                  hint={rangeText(controlChanceSpan(item.skill.scope))}
                  bad={outsideText(item.skill.controlChance, controlChanceSpan(item.skill.scope))}
                >
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                    className="field-input font-mono"
                    value={item.skill.controlChance}
                    onChange={(e) => patchSkill({ controlChance: e.target.value })}
                  />
                </Field>
                <Field
                  label={t('Số lượt khống chế', 'controlTurns')}
                  tip={t('controlTurns: số lượt mục tiêu bị khống chế, thường 1, đôi khi 2.', 'Turns the target loses: usually 1, sometimes 2.')}
                >
                  <input
                    type="number"
                    min="1"
                    max="2"
                    step="1"
                    className="field-input font-mono"
                    value={item.skill.controlTurns}
                    onChange={(e) => patchSkill({ controlTurns: e.target.value })}
                  />
                </Field>
              </>
            )}
          </div>

          <EffectList effects={item.skill.effects} skillType={item.skill.skill_type} onChange={(effects) => patchSkill({ effects })} />
          <SpecialRules
            special={item.skill.special}
            skillType={item.skill.skill_type}
            keys={SPECIAL_KEYS}
            onChange={(special) => patchSkill({ special })}
          />
        </section>
        )}

        {/* Traits */}
        <section className="studio-card space-y-3">
          <div className="border-b border-border-warm pb-2">
            <h2 className="text-base font-bold text-ink">{t('Nét riêng (traits)', 'Traits')}</h2>
            <p className="text-[11px] text-ink-muted">
              {t('Tự xảy ra trong trận khi đủ điều kiện. Game nhận tối đa 3 nét, vật phẩm gốc thường có 1.', 'Happen by themselves in battle. The game accepts up to 3; its own items usually have 1.')}
            </p>
          </div>
          <TraitList traits={item.traits} onChange={(traits) => patch({ traits })} />
        </section>

        {/* Upgrades */}
        <section className="studio-card space-y-3">
          <h2 className="border-b border-border-warm pb-2 text-base font-bold text-ink">
            {t('Nâng bậc và công thức', 'Upgrades and recipe')}
          </h2>

          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={item.autoBalance}
                onChange={(e) => handleAutoBalanceChange(e.target.checked)}
              />
              {t('Tự cân bằng theo luật game', 'Auto-balance to game rules')}
            </label>
            <Tooltip
              text={t(
                'Đặt cảnh giới, giá, fee, uy lực chiêu và nội tại theo bậc, dùng giới hạn của game.',
                'Sets realm, price, fee, skill power and passive strength by grade, using the game’s limits.',
              )}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label={t(`Số lần nâng (0–${8 - item.grade})`, `Upgrades (0–${8 - item.grade})`)}
              tip={t(
                'Tạo thêm bao nhiêu bản nâng bậc. Bậc 1 với 7 lần nâng có tổng cộng 8 giai đoạn. Trong game, nâng tốn linh thạch bằng chênh lệch giá.',
                'How many upgraded versions to create. 7 gives 8 stages in total. In the game an upgrade costs the price difference in spirit stones.',
              )}
            >
              <NumberInput
                value={item.upgrades}
                max={8 - item.grade}
                disabled={item.grade === 8}
                onChange={(n) => patch({ upgrades: Math.round(n) })}
              />
            </Field>
            <Field
              label={t('Hệ số mỗi lần nâng', 'Stat multiplier per upgrade')}
              tip={t(
                'Không dùng khi bật cân bằng tự động. Khi tắt: uy lực chiêu, nội tại và linh lực nhân với số này mỗi lần nâng.',
                'Ignored while auto-balance is on. Otherwise skill power, passives and spiritual power are multiplied by this at each upgrade.',
              )}
            >
              <NumberInput
                value={item.statMultiplier}
                min={1}
                step={0.05}
                disabled={item.autoBalance}
                onChange={(statMultiplier) => patch({ statMultiplier })}
              />
            </Field>
          </div>

          {item.type === 'artifact' && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={item.includeRecipe}
                  onChange={(e) => patch({ includeRecipe: e.target.checked })}
                />
                {t('Kèm công thức rèn (dp.*)', 'Add a forging recipe (dp.*)')}
              </label>
              {item.includeRecipe && (
                <Field
                  label={t('Nguyên liệu, mỗi dòng "id: số lượng"', 'Materials, one "id: count" per line')}
                  hint={t(
                    'Dùng id vật phẩm có trong game. App này không kiểm tra được id đó có thật hay không.',
                    'Use item ids that exist in the game. This app cannot check whether an id exists.',
                  )}
                >
                  <textarea
                    rows={2}
                    className="field-input font-mono text-xs"
                    value={item.recipeMaterials}
                    placeholder="item.thiet_khoang: 2"
                    onChange={(e) => patch({ recipeMaterials: e.target.value })}
                  />
                </Field>
              )}
            </div>
          )}
        </section>
        </>
        )}
      </div>

      {/* Check, stages and files */}
      <div className="space-y-4 lg:col-span-5">
        <div className="space-y-2">
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
              isClean
                ? 'border-jade/40 bg-jade/10 text-jade'
                : errorCount > 0
                  ? 'border-vermilion/40 bg-vermilion/10 text-vermilion'
                  : 'border-gold/50 bg-gold/10 text-ink'
            }`}
          >
            <div className="flex items-center gap-2">
              {isClean ? <Sparkles className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
              <span>
                {isClean
                  ? t('Không thấy lỗi nào', 'No problems found')
                  : t(`${errorCount} lỗi · ${issues.length - errorCount} cảnh báo`, `${errorCount} errors · ${issues.length - errorCount} warnings`)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => downloadZip(`${sanitizeSlug(meta.id, 'vi_du')}.zip`, bundle.files, bundle.binaryAssets)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-ink px-2.5 py-1 text-[11px] font-semibold text-paper hover:bg-ink/85"
            >
              <Download className="h-3 w-3" />{' '}
              {setMode && missing === 0 ? t('Tải bộ (.zip)', 'Download set (.zip)') : t('Tải .zip', 'Download .zip')}
            </button>
          </div>
          {setMode && missing > 0 && (
            <p className="flex items-start gap-1.5 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-xs text-ink">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
              {t(
                `Thêm ${missing} món nữa để thành bộ. Tải bây giờ thì mod chưa có bộ.`,
                `Add ${missing} more ${missing === 1 ? 'item' : 'items'} to complete the set. A mod downloaded now has no set.`,
              )}
            </p>
          )}
          <CorrectionList corrections={bundle.corrections} />
          <IssueList issues={issues} />
        </div>

        {!editingSet && (
        <div className="studio-card">
          <h3 className="mb-2 text-sm font-bold text-ink">
            {t('Các giai đoạn', 'Stages')} ({stages.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-warm text-[11px] text-ink-muted">
                  <th className="py-1.5 pr-2">{t('Bậc', 'Grade')}</th>
                  <th className="py-1.5 pr-2">{t('Cảnh giới', 'Realm')}</th>
                  <th className="py-1.5 pr-2">{t('Giá', 'Price')}</th>
                  <th className="py-1.5 pr-2">{t('Uy lực', 'Power')}</th>
                  <th className="py-1.5 pr-2">Fee</th>
                  <th className="py-1.5">{t('Nội tại', 'Passives')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/50 font-mono text-[11px]">
                {stages.map((st) => (
                  <tr key={st.fullId}>
                    <td className="py-1.5 pr-2 font-sans font-medium">
                      {st.grade} · {gradeName(st.grade)}
                    </td>
                    <td className="py-1.5 pr-2">{st.realm}</td>
                    <td className="py-1.5 pr-2">{st.price}</td>
                    <td className="py-1.5 pr-2">{st.skillPower ?? '—'}</td>
                    <td className="py-1.5 pr-2">{st.fee ?? '—'}</td>
                    <td className="py-1.5">
                      {[...Object.entries(st.passives), ...Object.entries(st.stats), ...Object.entries(st.weapons ?? {})]
                        .map(([key, value]) => `${key} ${value}`)
                        .join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )}

        <div className="studio-card flex flex-col">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <FileCode className="h-4 w-4 text-vermilion" />
              {t('File sẽ xuất', 'Files to export')} ({filePaths.length})
            </h3>
            <button
              type="button"
              onClick={handleCopyPreview}
              className="inline-flex items-center gap-1 rounded border border-border-warm bg-paper px-2 py-1 text-[11px] font-semibold text-ink-muted hover:text-ink"
            >
              {copied ? <Check className="h-3 w-3 text-jade" /> : <Copy className="h-3 w-3" />}
              {copied ? t('Đã chép', 'Copied') : t('Chép', 'Copy')}
            </button>
          </div>

          <div className="mb-2 flex max-h-32 flex-wrap gap-1 overflow-auto">
            {filePaths.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreviewPath(p)}
                className={`rounded px-2 py-1 font-mono text-[10px] transition ${
                  activePreviewPath === p
                    ? 'bg-ink font-semibold text-paper'
                    : 'bg-paper-muted text-ink-muted hover:text-ink'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <pre className="max-h-[460px] overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-3 font-mono text-[11px] leading-relaxed text-[#f1eadc]">
            {bundle.files[activePreviewPath]}
          </pre>
        </div>
      </div>
    </div>
  );
}
