export type Lang = 'vi' | 'en';

let current: Lang = 'vi';

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** Picks the text of the active interface language. */
export function t(vi: string, en: string): string {
  return current === 'en' ? en : vi;
}

export interface Text {
  vi: string;
  en: string;
}

export function pick(text: Text): string {
  return text[current];
}

/** First-run language: Vietnamese browsers get Vietnamese, everyone else English. */
export function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'vi';
  return navigator.language?.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}
