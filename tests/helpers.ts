import JSZip from 'jszip';
import type { ItemDraft, ModMeta, SetDraft } from '../src/core/types';
import { createDefaultItem } from '../src/core/rules/gameRules';
import { DEFAULT_SET } from '../src/store/useForgeStore';

export const META: ModMeta = { id: 'demo', name: 'Demo', version: '1.0.0', author: 'me', upgradeYears: 5 };

export function item(change: Partial<ItemDraft> = {}): ItemDraft {
  return { ...createDefaultItem(1), ...change };
}

/** An artifact without a skill, which the game calls a treasure. */
export function treasure(change: Partial<ItemDraft> = {}): ItemDraft {
  const base = createDefaultItem(1);
  return {
    ...base,
    isTreasure: true,
    skill: { ...base.skill, name: '' },
    passives: { ...base.passives, spell_power: '' },
    ...change,
  };
}

export function setDraft(change: Partial<SetDraft> = {}): SetDraft {
  return { ...DEFAULT_SET, ...change };
}

export function zipOf(files: Record<string, string | Uint8Array>): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) zip.file(path, content);
  return zip.generateAsync({ type: 'uint8array' });
}
