import { BookOpen, Download, Hammer, Layers, RotateCcw, ScrollText, ShieldCheck } from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import { useModBundle } from '@/store/useModBundle';
import { sanitizeSlug } from '@/core/rules/gameRules';
import { type Text, pick, t } from '@/core/i18n';
import { downloadZip } from '@/core/download';
import { confirmDialog } from '@/core/dialog';
import { Field } from '../ui/Field';
import { NumberInput } from '../ui/NumberInput';
import type { WorkspaceTab } from '@/core/types';

const TABS: Array<{ id: WorkspaceTab; label: Text; icon: typeof Hammer }> = [
  { id: 'forge', label: { vi: '1. Luyện vật phẩm', en: '1. Forge items' }, icon: Hammer },
  { id: 'set', label: { vi: '2. Ghép bộ từ mod .zip', en: '2. Build a set from zips' }, icon: Layers },
  { id: 'content', label: { vi: '3. Sự kiện, kẻ địch và hơn nữa', en: '3. Events, enemies and more' }, icon: ScrollText },
  { id: 'handbook', label: { vi: '4. Cẩm nang', en: '4. Handbook' }, icon: BookOpen },
  { id: 'checker', label: { vi: '5. Kiểm tra mod có sẵn', en: '5. Check an existing mod' }, icon: ShieldCheck },
];

export function ModMetaBar() {
  const {
    lang,
    setLang,
    activeTab,
    setActiveTab,
    meta,
    updateMeta,
    resetAll,
  } = useForgeStore();
  const bundle = useModBundle();

  const handleQuickExport = async () => {
    await downloadZip(`${sanitizeSlug(meta.id, 'vi_du')}.zip`, bundle.files, bundle.binaryAssets);
  };

  return (
    <header className="top-0 z-30 sm:sticky border-b border-border-warm bg-paper/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-vermilion/40 bg-vermilion text-paper shadow-xs">
              <span className="font-serif text-lg font-bold">Lò</span>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-ink">
                Item Forge <span className="text-sm font-normal text-ink-muted">— Vạn Kiếp Tu Tiên</span>
              </h1>
              <p className="text-xs text-ink-muted">
                {t('Bản nháp tự lưu trong trình duyệt này', 'Drafts are saved in this browser')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-border-warm bg-paper-card p-0.5 text-xs font-semibold" role="group" aria-label={t('Ngôn ngữ', 'Language')}>
              {(['en', 'vi'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={lang === code}
                  onClick={() => setLang(code)}
                  className={`rounded-md px-2 py-1.5 ${lang === code ? 'bg-ink text-paper' : 'text-ink-muted hover:text-ink'}`}
                >
                  {code === 'en' ? 'English' : 'Tiếng Việt'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleQuickExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-vermilion px-3.5 py-2 text-xs font-semibold text-paper shadow-xs transition hover:bg-vermilion-dark"
            >
              <Download className="h-3.5 w-3.5" />
              {t('Xuất mod (.zip)', 'Export mod (.zip)')}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (await confirmDialog(t('Xóa toàn bộ bản nháp và bắt đầu lại?', 'Delete all drafts and start over?'))) resetAll();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-border-warm bg-paper-card px-2.5 py-2 text-xs font-medium text-ink-muted hover:border-vermilion hover:text-vermilion"
              title={t('Xóa toàn bộ bản nháp', 'Delete all drafts')}
              aria-label={t('Xóa toàn bộ bản nháp', 'Delete all drafts')}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Shared Mod Metadata Bar */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-lg border border-border-warm bg-paper-card p-2.5 sm:grid-cols-6">
          <Field
            label="Mod id"
            tip={t(
              'Id duy nhất của mod, nằm trong id của mọi vật phẩm. Chữ thường, số và dấu _.',
              'Your mod’s unique id. It becomes part of every item id. Lowercase letters, digits and _.',
            )}
          >
            <input
              className="field-input font-mono text-xs"
              value={meta.id}
              onChange={(e) => updateMeta({ id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
              placeholder="vi_du"
            />
          </Field>
          <Field
            className="sm:col-span-2"
            label={t('Tên mod', 'Mod name')}
            tip={t('Tên hiển thị trên màn hình Mods trong game.', 'The name shown on the game’s Mods screen.')}
          >
            <input
              className="field-input text-xs"
              value={meta.name}
              onChange={(e) => updateMeta({ name: e.target.value })}
              placeholder="My Item Mod"
            />
          </Field>
          <Field label={t('Phiên bản', 'Version')}>
            <input
              className="field-input font-mono text-xs"
              value={meta.version}
              onChange={(e) => updateMeta({ version: e.target.value })}
              placeholder="1.0.0"
            />
          </Field>
          <Field label={t('Tác giả', 'Author')} tip={t('Tên của bạn, lưu trong mod.yaml.', 'Your name, saved in mod.yaml.')}>
            <input
              className="field-input text-xs"
              value={meta.author}
              onChange={(e) => updateMeta({ author: e.target.value })}
              placeholder="me"
            />
          </Field>
          <Field
            label={t('Số năm giữa hai lần nâng', 'Years between upgrades')}
            tip={t(
              'Số năm trong game phải chờ giữa hai lần nâng bậc. Áp dụng cho mọi vật phẩm của mod.',
              'Game years to wait between upgrades. Applies to all items in this mod.',
            )}
          >
            <NumberInput value={meta.upgradeYears} min={0} max={1000} onChange={(upgradeYears) => updateMeta({ upgradeYears })} />
          </Field>
        </div>

        {/* Navigation Tabs */}
        <nav className="mt-3 flex flex-wrap gap-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-ink text-paper shadow-xs'
                    : 'border border-border-warm bg-paper-card text-ink-muted hover:border-ink/40 hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {pick(tab.label)}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
