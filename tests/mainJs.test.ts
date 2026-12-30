import { beforeEach, describe, expect, it } from 'vitest';
import { generateModBundle } from '../src/core/generators/modGenerator';
import { META, item } from './helpers';

class PlayerRefusal extends Error {}

/** The parts of the game that the generated script uses, named as in the game's type file. */
function fakeGame(run: any) {
  const actions: Record<string, (ctx: any, args: any, h: any) => unknown> = {};
  const docks: any[] = [];
  const inventory = {
    nhanVaoTui: (ctx: any, id: string, count: number) => {
      ctx.run.nhanVat.tuiDo[id] = (ctx.run.nhanVat.tuiDo[id] ?? 0) + count;
      return true;
    },
    layKhoiTui: (ctx: any, id: string, count: number) => {
      ctx.run.nhanVat.tuiDo[id] -= count;
      return count;
    },
    soTrongTui: (person: any, id: string) => (person.tuiDo[id] ?? 0) - (person.onGrid?.[id] ?? 0),
  };
  const tt = {
    core: { '../core/character/tui_do.ts': inventory, '../core/kernel/context.ts': { LoiNguoiChoi: PlayerRefusal } },
    state: () => ({ run }),
  };
  const mod = {
    addAction: (name: string, fn: any) => (actions[name] = fn),
    ui: { addDock: (dock: any) => docks.push(dock) },
  };
  const helpers = {
    data: () => run.modData?.demo,
    setData: (value: unknown) => (run.modData = { ...run.modData, demo: value }),
  };
  return { tt, mod, docks, act: (name: string, args: object) => actions[name]({ run }, args, helpers) };
}

describe('generated main.js', () => {
  let run: any;
  let game: ReturnType<typeof fakeGame>;

  beforeEach(() => {
    const { files } = generateModBundle(META, [item({ slug: 'kiem', upgrades: 2 })]);
    const window: { tuTienMods?: any[] } = {};
    new Function('window', files['main.js'])(window);
    run = { nam: 10, nhanVat: { linhThach: 100, tuiDo: {}, choCat: {} } };
    game = fakeGame(run);
    const [registered] = window.tuTienMods!;
    expect(registered.id).toBe('demo');
    registered.boot(game.tt, game.mod);
    registered.ready(game.tt, game.mod);
  });

  it('registers a panel the way the game expects', () => {
    expect(game.docks).toHaveLength(1);
    expect(game.docks[0]).toMatchObject({ id: 'items', title: 'Demo' });
    expect(typeof game.docks[0].mount).toBe('function');
  });

  it('gives an item once', () => {
    expect(game.act('claim', { line: 0 })).toBe('khong_tick');
    expect(run.nhanVat.tuiDo['item.demo_kiem']).toBe(1);
    expect(() => game.act('claim', { line: 0 })).toThrow(PlayerRefusal);
  });

  it('upgrades for spirit stones and waits between upgrades', () => {
    game.act('claim', { line: 0 });
    game.act('upgrade', { line: 0 });
    expect(run.nhanVat.tuiDo).toEqual({ 'item.demo_kiem': 0, 'item.demo_kiem_t2': 1 });
    expect(run.nhanVat.linhThach).toBe(100 - (40 - 12));

    run.nhanVat.linhThach = 1000;
    run.nam = 14;
    expect(() => game.act('upgrade', { line: 0 })).toThrow(PlayerRefusal);
    run.nam = 15;
    game.act('upgrade', { line: 0 });
    expect(run.nhanVat.tuiDo['item.demo_kiem_t3']).toBe(1);
  });

  it('refuses without taking anything when stones are missing, the item is on the grid or a battle runs', () => {
    game.act('claim', { line: 0 });
    run.nhanVat.linhThach = 5;
    expect(() => game.act('upgrade', { line: 0 })).toThrow(PlayerRefusal);
    run.nhanVat.linhThach = 500;
    run.nhanVat.onGrid = { 'item.demo_kiem': 1 };
    expect(() => game.act('upgrade', { line: 0 })).toThrow(PlayerRefusal);
    run.nhanVat.onGrid = {};
    run.tran = {};
    expect(() => game.act('upgrade', { line: 0 })).toThrow(PlayerRefusal);
    expect(run.nhanVat.tuiDo['item.demo_kiem']).toBe(1);
    expect(run.nhanVat.linhThach).toBe(500);
  });
});
