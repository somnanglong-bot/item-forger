/**
 * Builds src/core/content/catalogData.ts: every kind of content a mod can add, with its fields, allowed values and meanings.
 *
 *   node scripts/build-content-catalog.mjs <unpacked official template folder>
 *
 * The template is the game's own mod template (Settings → Mods → "Mod template" in the game). Sources inside it:
 *   tu-tien.d.ts             exact shape of each entry: which fields are required, their types and allowed values
 *   docs/api/keys.md         English names and meanings of keys and values
 *   content.schema.en.json   which effects and conditions exist and how their parameters look
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node scripts/build-content-catalog.mjs <template folder>');

/* ---------- names from keys.md ---------- */
const md = fs.readFileSync(path.join(dir, 'docs/api/keys.md'), 'utf8');
const ticks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
const kinds = {};
const enOf = {}; // original key -> English key
const placeKeys = { prefix: {}, parent: {} };
const meaning = {};
const example = {};
const valueEn = {}; // English key -> { original value: English value }
const valueMeaning = {};
let section = '';
for (const line of md.split('\n')) {
  if (line.startsWith('## ')) section = line;
  if (!line.startsWith('| ')) continue;
  const cells = line.slice(2, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  if (section.startsWith('## Id prefixes') && cells[0].startsWith('`')) {
    kinds[ticks(cells[0])[0].replace(/\.$/, '')] = { kind: cells[1], count: Number(cells[2]), keys: ticks(cells[3]) };
  } else if (section.startsWith('## Keys') && cells[0].startsWith('`')) {
    const en = ticks(cells[0])[0];
    const vi = ticks(cells[1])[0];
    if (vi) enOf[vi] ??= en;
    meaning[en] = cells[2];
    example[en] = ticks(cells[4] ?? '')[0];
    for (const m of (cells[4] ?? '').matchAll(/`([^`]+)`(?: \(`([^`]+)`\))?([^,`]*)/g)) {
      if (m[2]) (valueEn[en] ??= {})[m[2]] = m[1];
      const text = m[3].trim();
      if (text && text !== '/') (valueMeaning[en] ??= {})[m[1]] = text;
    }
  } else if (section.startsWith('## Names that depend')) {
    const where = ticks(cells[0])[0];
    if (/^under a name/.test(cells[0])) {
      for (const parent of ['vars', 'scenes', 'steps']) for (const m of cells[1].matchAll(/`([^`]+)` \(`([^`]+)`\)/g)) (placeKeys.parent[parent] ??= {})[m[2]] = m[1];
      continue;
    }
    if (!where || !/^(entries|inside)/.test(cells[0])) continue;
    const table = cells[0].startsWith('entries') ? (placeKeys.prefix[where.replace(/\.$/, '')] ??= {}) : (placeKeys.parent[where] ??= {});
    for (const m of cells[1].matchAll(/`([^`]+)` \(`([^`]+)`\)/g)) table[m[2]] = m[1];
  }
}
// The types of these two follow the code; their comments name the key used in YAML.
const YAML_NAME = { essenceCost: 'blood_essence_cost', bloodRite: 'blood_sacrifice' };
const keyName = (vi, prefix, parent) => {
  if (YAML_NAME[vi]) return YAML_NAME[vi];
  const head = prefix?.split('.')[0];
  return placeKeys.parent[parent]?.[vi] ?? placeKeys.prefix[prefix]?.[vi] ?? placeKeys.prefix[head]?.[vi] ?? enOf[vi] ?? vi;
};

/* ---------- shapes from tu-tien.d.ts ---------- */
const file = path.join(dir, 'tu-tien.d.ts');
const program = ts.createProgram([file], { noLib: false, types: [], skipLibCheck: true, strict: true, target: ts.ScriptTarget.ES2022 });
const checker = program.getTypeChecker();
const source = program.getSourceFile(file);
const wanted = {
  ev: 'EncounterDef', item: 'ItemDef', enemy: 'EnemyDef', origin: 'OriginDef', chain: 'ChainDef', noi: 'PlaceDef', world: 'WorldAffairDef', quoc: 'NationDef',
  the_chat: 'TheChatDef', linh_can: 'SpiritRootDef', chieu: 'EnemySkillDef', npc: 'NpcDef', bang_ten: 'NameTableDef', mo_khoa: 'UnlockDef', thanh_tuu: 'AchievementDef',
  dac_trung: 'FeatureDef', toc: 'BeastTribeDef', ho_quai: 'EnemyFamilyDef', dp: 'RecipeDef', tn: 'GlossaryDef', lore: 'LoreDef', bien: 'WorldVariableDef',
  loot: 'LootTableDef', cong_pham: 'LootTableDef', kho_phu: 'LootTableDef', tower: 'TowerDef', slot: 'SeaPointDef', haven: 'HavenDef', glut: 'MarketGlutDef',
  nghi_thuc: 'RitualDef', school: 'SchoolDef', school_line: 'SchoolLineDef', y_canh_nhanh: 'IntentBranchDef', role: 'PersonRoleDef', talk: 'TalkLineDef',
  debate: 'DebateLineDef', taste: 'GiftTasteDef', favor: 'FavorLineDef', favor_fetch: 'FavorFetchDef', favor_pay: 'FavorPayDef', title: 'TitleDef',
  the_luc: 'FactionLifeDef', danh_hieu_tl: 'FactionTitleDef', danh_hieu: 'PersonalTitleDef', chuong: 'ObstacleDef', bo: 'ItemSetDef', 'bc.khuon': 'RealmTemplateDef',
  'bc.dai': 'RealmTemplateDef', 'bc.duong': 'RealmWaypointTextDef', ban_do_biome: 'MapBiomeEntry', ban_do_bang: 'MapTableEntry', ban_do_mau: 'MapStyleEntry', ban_do: 'MapPreset',
  ban_do_noi: 'PlaceSet', map_air: 'MapAirLookDef', weather: 'WeatherDef', brew: 'BrewRecipeDef', nghi_su: 'CouncilMatterDef',
};
const declared = new Map();
const visit = (node) => {
  if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && !declared.has(node.name.text)) declared.set(node.name.text, node);
  if (ts.isModuleDeclaration(node) || ts.isModuleBlock(node) || ts.isSourceFile(node)) ts.forEachChild(node, visit);
};
// Names can repeat across modules: the content types come first.
for (const s of source.statements) if (ts.isModuleDeclaration(s) && /^core\/content\/types/.test(s.name.text)) visit(s);
visit(source);

const shapes = {};
const inProgress = new Map();
const docOf = (symbol, prefix, parent) => {
  const text = ts
    .displayPartsToString(symbol.getDocumentationComment(checker))
    .replace(/\s+/g, ' ')
    // Pointers into the game's own design notes mean nothing outside its repository.
    .replace(/(?:[,;] ?| )?(?:cả |xem )?\b(?:gdd|can-bang)[ /][\w/-]*(?:\.(?=\d)\d+)?(?:,? (?:§[\d.]*\d\w?|GĐ \w+|[A-Z]\d+(?:-\d)?|đợt \w+|và))*/g, '')
    .replace(/\((?:0\.3\.3[^()]*|[a-z_]+\/[\w/]+\.ts[^()]*|[\s,;]*)\)/g, '')
    .replace(/\(0\.3\.3[^,()]*, /g, '(')
    .replace(/\(\s*[,;]\s*/g, '(')
    .replace(/\((?:–?§?\d[\d.–§]*|§[\d.–]+)\)/g, '')
    .replace(/ +([,.:;)])/g, '$1');
  return text.replace(/`([a-z_]+)(:[^`]*)?`/g, (all, key, rest) => '`' + keyName(key, prefix, parent) + (rest ?? '') + '`').slice(0, 420).trim();
};

function shapeOf(type, key, prefix, depth = 0) {
  const f = type.flags;
  const name = type.aliasSymbol?.name ?? type.symbol?.name;
  if (name === 'Effect') return 'effect';
  if (name === 'Condition') return 'condition';
  if (type.isUnion()) {
    const parts = type.types.filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    const literals = parts.filter((t) => t.flags & (ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral));
    if (parts.length && parts.every((t) => t.flags & ts.TypeFlags.BooleanLike)) return 'boolean';
    const out = [];
    if (literals.length) out.push({ e: literals.map((t) => (typeof t.value === 'string' ? valueEn[key]?.[t.value] ?? enumName(t.value, key) : t.value)) });
    const rest = parts.filter((t) => !literals.includes(t));
    if (rest.some((t) => t.flags & ts.TypeFlags.BooleanLike)) out.push('boolean');
    for (const t of rest.filter((t) => !(t.flags & ts.TypeFlags.BooleanLike))) out.push(shapeOf(t, key, prefix, depth));
    const seen = new Set();
    const unique = out.filter((s) => !seen.has(JSON.stringify(s)) && seen.add(JSON.stringify(s)));
    return unique.length === 1 ? unique[0] : { u: unique };
  }
  if (f & (ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral)) return { e: [typeof type.value === 'string' ? valueEn[key]?.[type.value] ?? enumName(type.value, key) : type.value] };
  if (f & ts.TypeFlags.StringLike) return 'string';
  if (f & ts.TypeFlags.NumberLike) return 'number';
  if (f & ts.TypeFlags.BooleanLike) return 'boolean';
  if (checker.isTupleType(type)) {
    const args = checker.getTypeArguments(type);
    return { a: shapeOf(args[0], key, prefix, depth), n: args.length };
  }
  if (checker.isArrayType(type)) return { a: shapeOf(checker.getTypeArguments(type)[0], key, prefix, depth) };
  const props = checker.getPropertiesOfType(type);
  const index = checker.getIndexInfosOfType(type)[0];
  if (!props.length && index) return { m: shapeOf(index.type, key, prefix, depth) };
  if (!props.length || depth > 9 || type.getCallSignatures().length) return 'any';
  const id = inProgress.get(type);
  if (id) return { o: id };
  let base = name && !/^__/.test(name) ? name : `${prefix}_${key}`.replace(/\W/g, '_');
  while (shapes[base]) base += '_';
  inProgress.set(type, base);
  const fields = (shapes[base] = {});
  for (const p of props) {
    if (/Không viết trong YAML|không ghi trong YAML|không khai trên chiêu trong YAML|Engine tự gắn|Gắn bởi|Engine đặt, không khai|Chỉ engine dựng|không khai trong YAML|@deprecated/i.test(ts.displayPartsToString(p.getDocumentationComment(checker))) || ts.getJSDocDeprecatedTag(p.valueDeclaration ?? source)) continue;
    const en = keyName(p.name, prefix, key);
    const t = checker.getTypeOfSymbolAtLocation(p, source);
    const field = { t: shapeOf(t, en, prefix, depth + 1) };
    if (!(p.flags & ts.SymbolFlags.Optional)) field.r = 1;
    const d = docOf(p, prefix, key);
    if (d) field.d = d;
    fields[en] = field;
  }
  return { o: base };
}
const valueLabel = {};
function enumName(value, key) {
  // Same value named under a sibling key (type / item_kinds / likes…) has one English name everywhere.
  const hits = new Set(Object.values(valueEn).map((t) => t[value]).filter(Boolean));
  // The original value always loads, so it is what the file gets; the English name is only shown.
  if (hits.size) valueLabel[value] ??= [...hits][0];
  return value;
}

const types = {};
for (const [prefix, name] of Object.entries(wanted)) {
  const node = declared.get(name);
  if (!node) { console.warn('no type', prefix, name); continue; }
  inProgress.clear();
  const shape = shapeOf(checker.getTypeAtLocation(node), prefix, prefix);
  types[prefix] = shape.o ?? shape;
}

// How a fight, puzzle or mini game inside an event is set up: documented as its own type, but hidden behind the untyped `play_mode` effect.
inProgress.clear();
const playMode = shapeOf(checker.getTypeAtLocation(declared.get('QuestModeParams')), 'play_mode', 'ev');

/* ---------- effects and conditions from the JSON schema ---------- */
const defs = JSON.parse(fs.readFileSync(path.join(dir, 'content.schema.en.json'), 'utf8')).$defs;
const named = (ref) => ref.replace('#/$defs/', '');
const fromSchema = (node, key) => {
  if (!node) return 'any';
  if (node.$ref) {
    const ref = named(node.$ref);
    if (ref === 'k_effects') return 'effect';
    if (ref === 'k_requires') return 'condition';
    if (ref.startsWith('k_')) return objectFrom(ref);
    return fromSchema(defs[ref], key);
  }
  if (node.anyOf) {
    const all = node.anyOf.map((n) => fromSchema(n, key)).filter((n, i, a) => a.findIndex((m) => JSON.stringify(m) === JSON.stringify(n)) === i);
    return all.length === 1 ? all[0] : { u: all };
  }
  if (Array.isArray(node.type)) return fromSchema({ anyOf: node.type.map((t) => ({ ...node, type: t })) }, key);
  if (node.type === 'array') return { a: fromSchema(node.items, key) };
  if (node.type === 'object') {
    if (node.additionalProperties && typeof node.additionalProperties === 'object') return { m: fromSchema(node.additionalProperties, key) };
    return 'any';
  }
  if (node.type === 'integer' || node.type === 'number') return 'number';
  if (node.type === 'boolean') return 'boolean';
  if (node.type === 'string') return 'string';
  return 'any';
};
const LIMIT = 40; // merged shapes larger than this mix too many places to be useful as a form
const objectFrom = (ref) => {
  if (shapes[ref]) return { o: ref };
  const props = Object.entries(defs[ref].properties ?? {});
  const extra = defs[ref].additionalProperties;
  if (!props.length) return extra && typeof extra === 'object' ? { m: fromSchema(extra, ref) } : 'any';
  if (props.length > LIMIT) return 'any';
  const fields = (shapes[ref] = {});
  for (const [k, v] of props) fields[k] = { t: fromSchema(v, k) };
  return { o: ref };
};
// Keys that only adjust the effect they stand next to.
const MODIFIERS = new Set(
  `ally chance count deal_with drop_weight enemy_rank escorts forced gang_up guard_the_mountain has_rules hold_the_manor hold_the_mountain i_started_trouble if
  kind kinds max_wound minor_stage multiply_by name no_grudge overlord pha_luat_hiep pha_luat_loi rank ratio recent_count scope self_defense stacks stat upper_hand tu_chien ta_gay_su giu_phu`.split(/\s+/),
);
// Keyed by names the author makes up; the schema lists the ones the base game happens to use.
const byOwnName = { m: { u: ['string', 'number'] } };
const SPECIAL = { play_mode: playMode, set_var: byOwnName, world: byOwnName, reputation: { u: ['number', byOwnName] }, repeat_reputation: byOwnName };
const listOf = (ref) => Object.fromEntries(Object.entries(defs[ref].properties).map(([k, v]) => [k, SPECIAL[k] ?? fromSchema(v, k)]));
const effects = listOf('k_effects');
const conditions = listOf('k_requires');

/* ---------- drop what the app does not need ---------- */
// The same structure reached from two kinds is stored once.
for (let changed = true; changed; ) {
  changed = false;
  const first = new Map();
  const replace = new Map();
  for (const [name, fields] of Object.entries(shapes)) {
    const text = JSON.stringify(fields);
    if (first.has(text)) replace.set(name, first.get(text));
    else first.set(text, name);
  }
  const fix = (node) => {
    if (Array.isArray(node)) return node.forEach(fix);
    if (!node || typeof node !== 'object') return;
    if (typeof node.o === 'string' && replace.has(node.o)) node.o = replace.get(node.o);
    Object.values(node).forEach(fix);
  };
  for (const name of replace.keys()) delete shapes[name];
  changed = replace.size > 0;
  for (const part of [shapes, effects, conditions]) fix(part);
  for (const [prefix, name] of Object.entries(types)) if (replace.has(name)) types[prefix] = replace.get(name);
}
const used = new Set();
const reach = (node) => {
  if (Array.isArray(node)) return node.forEach(reach);
  if (!node || typeof node !== 'object') return;
  if (typeof node.o === 'string' && !used.has(node.o)) {
    used.add(node.o);
    reach(shapes[node.o]);
  }
  Object.values(node).forEach(reach);
};
for (const name of Object.values(types)) reach({ o: name });
reach(effects);
reach(conditions);
for (const name of Object.keys(shapes)) if (!used.has(name)) delete shapes[name];

const keys = new Set([...Object.keys(effects), ...Object.keys(conditions), ...Object.values(shapes).flatMap((f) => Object.keys(f))]);
const only = (table) => Object.fromEntries(Object.entries(table).filter(([k]) => keys.has(k)).sort());
const suggestions = {}; // values the base game uses for text fields, such as place tags
for (const k of [...keys].sort()) {
  const node = defs[`v_${k}`];
  const text = JSON.stringify(node ?? '');
  const list = /"(?:examples|enum)":(\[[^\]]*\])/.exec(text)?.[1];
  const values = list && JSON.parse(list).filter((v) => typeof v === 'string');
  if (values?.length > 1 && values.length <= 120) suggestions[k] = values;
}
const version = /Tu Tiên ([\w.]+)/.exec(fs.readFileSync(file, 'utf8').slice(0, 300))?.[1];
const out = { version, counts: Object.fromEntries(Object.entries(kinds).map(([p, k]) => [p, k.count])), types, shapes, effects, conditions, modifiers: [...MODIFIERS], meaning: only(meaning), example: only(example), values: suggestions, valueMeaning: only(valueMeaning), valueLabel, original: enOf };
const target = new URL('../src/core/content/catalogData.ts', import.meta.url);
const literal = JSON.stringify(out).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\u2028|\u2029/g, ' ');
// A string is parsed once at start; an object literal this size would slow down both the page and the type checker.
fs.writeFileSync(target, `// Generated by scripts/build-content-catalog.mjs from the game's mod template. Do not edit by hand.\nexport const CATALOG_JSON =\n  '${literal}';\n`);
console.log(`game ${version}: ${Object.keys(types).length} kinds, ${Object.keys(shapes).length} shapes, ${Object.keys(effects).length} effects, ${Object.keys(conditions).length} conditions, ${Math.round(fs.statSync(target).size / 1000)} kB`);
