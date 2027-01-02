import { generateModBundle, type GeneratedModBundle } from '@/core/generators/modGenerator';
import { useForgeStore } from './useForgeStore';

let lastKey: unknown[] = [];
let lastBundle: GeneratedModBundle | null = null;

/** The mod as it would be exported now. Shared by all screens, so each change builds it once. */
export function useModBundle(): GeneratedModBundle {
  const { meta, items, setDraft, forgeMode, importedItems, carried, contents, lang } = useForgeStore();
  // `lang` is part of the key because the generated texts and messages follow the interface language.
  const key = [meta, items, setDraft, forgeMode, importedItems, carried, contents, lang];
  if (!lastBundle || key.some((x, i) => x !== lastKey[i])) {
    lastBundle = generateModBundle(meta, items, forgeMode === 'set' ? setDraft : null, importedItems, carried, contents);
    lastKey = key;
  }
  return lastBundle;
}
