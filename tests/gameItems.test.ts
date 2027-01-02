import { describe, expect, it } from 'vitest';
import { applyItemRules } from '../src/core/validator/balance';

type Entry = Record<string, unknown>;

/** Codes reported for an entry, and the entry as corrected. */
function check(entry: Entry) {
  const codes: string[] = [];
  const fixed = applyItemRules({ id: 'item.x', grade_level: 5, ...entry }, (code) => codes.push(code) > 0);
  return { codes, fixed };
}
const skill = (change: Entry, tag: string[] = []) => ({ type: 'technique', tag, skills: { name: 'X', skill_power: 1, skill_type: 'attack', ...change } });
const trait = (line: Entry, tag: string[] = []) => ({ type: 'technique', tag, traits: [line] });
const passive = (type: string, key: string, tag: string) => ({ type, tag: [tag], school_passive: [key] });

/** Forms used by items of game version 0.3.7e. */
const ACCEPTED: Array<[string, Entry]> = [
  ['a harmful effect without to', trait({ on: 'hit', do: 'effect', effect: { kind: 'sunder', turns: 2, ratio: 0.1, chance: 0.5 } })],
  ['an effect on yourself without to', trait({ on: 'turnStart', do: 'effect', effect: { kind: 'endure', turns: 2, ratio: 0.1, chance: 1 } })],
  ['damage without to', trait({ on: 'struck', do: 'damage', base: 'taken', ratio: 0.2 })],
  ['a stronger release without max', trait({ on: 'breakShield', do: 'releaseUy', ratio: 0.3 })],
  ['healing formation eyes', trait({ on: 'hit', do: 'heal', to: 'eyes', ratio: 0.1 })],
  ['the second talisman of a turn', trait({ on: 'talisman', when: { nthTalisman: 2 }, do: 'nextUy', ratio: 0.2 })],
  ['a mark that brings its name', trait({ on: 'hit', do: 'effect', effect: { kind: 'mark', mark: 'carved_seal', markName: 'Khắc ấn', turns: 3, ratio: 0.25, chance: 0.85 } })],
  ['a weaker empower', trait({ on: 'struck', do: 'effect', effect: { kind: 'empower', turns: 2, ratio: 0.15, chance: 1 } })],
  ['a weaker reflect', trait({ on: 'battleStart', do: 'effect', effect: { kind: 'reflect', turns: 2, ratio: 0.12, chance: 1 } })],
  ['detonate at 0.85', skill({ effects: [{ kind: 'detonate', turns: 1, ratio: 0.8, chance: 0.85 }] })],
  ['control of several enemies', skill({ skill_type: 'crowd_control', scope: 'spread', controlChance: 0.85 })],
  ['control of all enemies', skill({ skill_type: 'crowd_control', scope: 'all', controlChance: 0.5 })],
  ['English names of races', skill({ bonusIf: { when: { targetRace: ['devil', 'ghost', 'corpse', 'demon_beast'] }, add: 0.3 } })],
  ['original names of races', skill({ bonusIf: { when: { targetRace: ['ma', 'quy', 'thi', 'yeu', 'nhan'] }, add: 0.3 } })],
  ['a shielded target', skill({ bonusIf: { when: { targetShield: true }, add: 0.3 } })],
  ['a held target', skill({ bonusIf: { when: { targetHeld: true }, add: 0.3 } })],
  ['any talisman mark', skill({ bonusIf: { when: { targetMark: 'talisman' }, add: 0.3 } })],
  ['a command with the beast tamer tag', skill({ skill_type: 'defense', command: 'guard' }, ['beast_taming'])],
  ['blade_vengeance', passive('technique', 'blade_vengeance', 'blade')],
  ['hidden_needles', passive('technique', 'hidden_needles', 'hidden_weapon')],
  ['mountain_shaker', passive('technique', 'mountain_shaker', 'heavy_weapon')],
  ['curse', passive('technique', 'curse', 'curse')],
  ['talisman_array', passive('technique', 'talisman_array', 'talisman')],
  ['talisman_case', passive('artifact', 'talisman_case', 'talisman')],
];

describe('forms the game uses', () => {
  it.each(ACCEPTED)('accepts %s', (_, entry) => {
    const { codes, fixed } = check(entry);
    expect(codes).toEqual([]);
    expect(fixed).toMatchObject(entry);
  });
});

describe('forms the game does not use', () => {
  const REFUSED: Array<[string, Entry, string]> = [
    ['a harmful effect with no one to hit', trait({ on: 'battleStart', do: 'effect', effect: { kind: 'burn', turns: 2, ratio: 0.1, chance: 0.5 } }), 'TRAIT'],
    ['a harmful effect on yourself', trait({ on: 'hit', do: 'effect', to: 'self', effect: { kind: 'burn', turns: 2, ratio: 0.1, chance: 0.5 } }), 'TRAIT'],
    ['nthTalisman on another event', trait({ on: 'hit', when: { nthTalisman: 2 }, do: 'nextUy', ratio: 0.2 }), 'TRAIT'],
    ['nthTalisman outside when', trait({ on: 'talisman', nthTalisman: 2, do: 'nextUy', ratio: 0.2 }), 'TRAIT'],
    ['nthTalisman on a skill', skill({ bonusIf: { when: { nthTalisman: 2 }, add: 0.3 } }), 'CONDITION'],
    ['an unknown race', skill({ bonusIf: { when: { targetRace: ['dragon'] }, add: 0.3 } }), 'CONDITION'],
    ['an unknown mark without a name', trait({ on: 'hit', do: 'effect', effect: { kind: 'mark', mark: 'x', turns: 2, ratio: 0.3, chance: 0.5 } }), 'EFFECT_MARK'],
    ['a technique passive on an artifact', passive('artifact', 'curse', 'curse'), 'SCHOOL_PASSIVE'],
    ['a passive without its tag', passive('technique', 'blade_vengeance', 'sword'), 'TAG_REQUIRED'],
    ['a command without a tag', skill({ skill_type: 'defense', command: 'guard' }), 'TAG_REQUIRED'],
  ];
  it.each(REFUSED)('corrects %s', (_, entry, code) => {
    const { codes, fixed } = check(entry);
    expect(codes).toEqual([code]);
    expect(check(fixed).codes).toEqual([]);
  });
});
