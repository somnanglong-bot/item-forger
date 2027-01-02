export type WorkspaceTab = 'forge' | 'set' | 'content' | 'handbook' | 'checker';

/** What the first tab forges: items on their own, or items that form a set. */
export type ForgeMode = 'items' | 'set';

export type ItemCategory = 'artifact' | 'technique';

export type ElementKind =
  | 'neutral'
  | 'metal'
  | 'wood'
  | 'water'
  | 'fire'
  | 'earth'
  | 'lightning'
  | 'ice'
  | 'wind'
  | 'dark'
  | 'light';

export type WeaponKind = '' | 'sword' | 'saber' | 'heavy_weapon' | 'hidden_weapon';

export type FamiliarKind = '' | 'soul' | 'puppet' | 'corpse' | 'beast' | 'gu';

export type SkillType = 'attack' | 'defense' | 'healing' | 'crowd_control';

export type SkillScope = '' | 'spread' | 'all' | 'self' | 'allies' | 'weakest';

/** One effect as the game writes it. Known kinds and their options are in EFFECT_RULES. */
export interface SkillEffect {
  kind: string;
  turns?: number;
  ratio?: number;
  chance?: number;
  [option: string]: unknown;
}

export type PassiveKey =
  | 'max_hp'
  | 'body_guard'
  | 'spell_power'
  | 'cultivation_speed'
  | 'breakthrough'
  | 'concealment'
  | 'heart_demon_resistance';

export type TestedStatKey =
  | 'divine_sense'
  | 'comprehension'
  | 'constitution'
  | 'dao_heart'
  | 'luck'
  | 'agility';

export interface ModMeta {
  id: string;
  name: string;
  version: string;
  author: string;
  upgradeYears: number;
}

export interface PassiveMap {
  max_hp: string;
  body_guard: string;
  spell_power: string;
  cultivation_speed: string;
  breakthrough: string;
  concealment: string;
  heart_demon_resistance: string;
}

export interface TestedStatMap {
  divine_sense: string;
  comprehension: string;
  constitution: string;
  dao_heart: string;
  luck: string;
  agility: string;
}

export interface BattleSkillDraft {
  name: string;
  skill_type: SkillType;
  skill_power: number;
  fee: number;
  cooldown: number;
  /** Demonic intent gained per use (`charge`). */
  charge: string;
  /** Demonic intent spent per use (`burn`). */
  burn: string;
  scope: SkillScope;
  /** Chance and length of the hold of a crowd_control skill. */
  controlChance: string;
  controlTurns: string;
  effects: SkillEffect[];
  /** Keys of SPECIAL_KEYS as the game writes them: `pierce`, `consume`, `bonusIf`… */
  special: Record<string, unknown>;
}

export interface IconAsset {
  filename: string;
  dataUrl: string;
  sizeBytes: number;
  mimeType: string;
  optimized: boolean;
}

export interface ItemDraft {
  uid: string;
  type: ItemCategory;
  /** Meant to have no skill (bảo vật or tâm pháp). The skill typed before stays in the draft but is not exported. */
  noSkill: boolean;
  slug: string;
  name: string;
  description: string;
  hint: string;
  grade: number;
  realm: number;
  element: ElementKind;
  price: number;
  shape: string[];
  tags: string;
  weaponKind: WeaponKind;
  familiarKind: FamiliarKind;
  spiritualPower: string;
  passives: PassiveMap;
  testedStats: TestedStatMap;
  /** Extra power for skills of one weapon kind (`passives.weapon_power`). */
  weaponPower: Record<Exclude<WeaponKind, ''>, string>;
  schoolPassives: string[];
  /** Lines of `traits` as the game writes them. */
  traits: Record<string, unknown>[];
  moreKeysYaml: string;
  skill: BattleSkillDraft;
  autoBalance: boolean;
  upgrades: number;
  statMultiplier: number;
  includeRecipe: boolean;
  /** Recipe ingredients, one `item.id: count` per line. */
  recipeMaterials: string;
  icon: IconAsset | null;
  /** Original YAML entry of an imported item, so fields the form does not show survive a round trip. */
  sourceEntry?: Record<string, unknown>;
  /** Original Vietnamese translation of an imported item. */
  sourceI18n?: Record<string, unknown>;
}

export type SetPassiveStat = 'divine_sense' | 'comprehension' | 'constitution' | 'dao_heart' | 'luck' | 'agility' | 'max_hp';

export interface ImportedModItem {
  fullId: string;
  name: string;
  grade: number;
  sourceModId: string;
  sourceZipName: string;
  rawEntry: Record<string, unknown>;
  /** Translations of this item by language code. */
  i18n?: Record<string, Record<string, unknown>>;
  icon?: { base64: string; ext: string } | null;
}

/** An entry of any kind other than the artifacts and techniques of the first tab. */
export interface ContentDraft {
  uid: string;
  /** Changes a few fields of an entry of the base game instead of adding a new one. */
  patch?: boolean;
  /** The entry with its `id`. Ids of the mod are stored with a placeholder for the mod id, so renaming the mod is safe. */
  data: Record<string, unknown>;
  /** File of an opened mod the entry came from. */
  file?: string;
  /** The entry as it was opened, to notice which translated texts were rewritten. */
  source?: Record<string, unknown>;
  icon?: IconAsset | null;
}

/** Everything of an imported mod that the forge does not edit but must export again. */
export interface CarriedPackage {
  sourceModId: string;
  modYaml: Record<string, unknown>;
  files: Record<string, string>;
  /** Binary files as base64, because drafts are stored as JSON. */
  assets: Record<string, string>;
}

export interface SetDraft {
  setId: string;
  name: string;
  description: string;
  /** Stable references (`<item uid>#<stage>` or `imp:<id>`), so renaming never breaks a set. */
  selectedItemIds: string[];
  twoPieceStat: SetPassiveStat;
  twoPieceValue: number;
  /** max_hp given by the tiers between 2 items and the full set (sets of 4 or 5). */
  middleTierHp: number;
  comboSkillName: string;
  comboSkillPower: number;
  momentumStacks: number;
  comboType: SkillType;
  comboScope: SkillScope;
  comboControlChance: string;
  comboEffects: SkillEffect[];
  comboSpecial: Record<string, unknown>;
  /** What the full set adds to every skill of its items: power, lower fee and shorter cooldown. */
  skillBonusPower: number;
  skillBonusFee: number;
  skillBonusCooldown: number;
}

export type IssueSeverity = 'error' | 'warning' | 'info';

export interface ValidatorIssue {
  id: string;
  severity: IssueSeverity;
  file: string;
  code: string;
  message: string;
  fixHint?: string;
}

export interface FixChangeLog {
  file: string;
  category: 'structure' | 'script' | 'i18n' | 'balance' | 'set' | 'manifest';
  summary: string;
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
}

export interface FixReport {
  modId: string;
  modName: string;
  beforeIssues: ValidatorIssue[];
  afterIssues: ValidatorIssue[];
  changes: FixChangeLog[];
  originalFiles: Record<string, string>;
  fixedFiles: Record<string, string>;
  binaryAssets: Record<string, Uint8Array>;
  parsedItems: ItemDraft[];
  parsedContents: ContentDraft[];
  parsedMeta: ModMeta;
  carried: CarriedPackage;
  /** False when the content uses the original Vietnamese keys, which the forge cannot edit. */
  editable: boolean;
}
