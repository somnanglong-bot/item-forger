export type WorkspaceTab = 'forge' | 'set' | 'checker';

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
  | 'dark';

export type WeaponKind = '' | 'sword' | 'saber' | 'heavy_weapon' | 'hidden_weapon';

export type FamiliarKind = '' | 'soul' | 'puppet' | 'corpse' | 'beast' | 'gu';

export type SkillType = 'attack' | 'defense' | 'healing' | 'crowd_control';

export type SkillScope = '' | 'spread' | 'all' | 'self' | 'allies' | 'weakest';

export type SkillEffectKind =
  | ''
  | 'afterimage'
  | 'bleed'
  | 'burn'
  | 'chill'
  | 'poison'
  | 'decay'
  | 'sunder'
  | 'stun'
  | 'shield'
  | 'detonate';

export type DetonateStatus = 'bleed' | 'burn' | 'chill' | 'poison' | 'decay' | 'sunder';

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
  burn: string;
  scope: SkillScope;
  effectKind: SkillEffectKind;
  detonateStatus: DetonateStatus;
  effectTurns: number;
  effectRatio: number;
  effectChance: number;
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
  moreKeysYaml: string;
  skill: BattleSkillDraft;
  autoBalance: boolean;
  upgrades: number;
  statMultiplier: number;
  includeRecipe: boolean;
  icon: IconAsset | null;
}

export type SetPassiveStat = 'divine_sense' | 'comprehension' | 'constitution' | 'dao_heart' | 'luck' | 'agility' | 'max_hp';

export interface ImportedModItem {
  fullId: string;
  name: string;
  grade: number;
  sourceModId: string;
  sourceZipName: string;
  rawEntry: Record<string, unknown>;
}

export interface SetDraft {
  setId: string;
  name: string;
  description: string;
  selectedItemIds: string[];
  twoPieceStat: SetPassiveStat;
  twoPieceValue: number;
  comboSkillName: string;
  comboSkillPower: number;
  momentumStacks: number;
  comboEffectKind: SkillEffectKind;
  comboEffectTurns: number;
  comboEffectRatio: number;
  comboEffectChance: number;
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
  parsedMeta: ModMeta;
}
