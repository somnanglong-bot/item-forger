import { Download, Hammer, Layers, RotateCcw, ShieldCheck } from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import { sanitizeSlug } from '@/core/rules/gameRules';
import { exportBundleToZipBlob, generateModBundle } from '@/core/generators/modGenerator';
import { Tooltip } from '../ui/Tooltip';
import type { WorkspaceTab } from '@/core/types';

const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof Hammer }> = [
  { id: 'forge', label: '1. Luyện Vật Phẩm (Forge)', icon: Hammer },
  { id: 'set', label: '2. Ghép Bộ (Build a Set)', icon: Layers },
  { id: 'checker', label: '3. Kiểm Tra & Tự Sửa Mod', icon: ShieldCheck },
];

export function ModMetaBar() {
  const { activeTab, setActiveTab, meta, updateMeta, items, setDraft, importedItems, resetAll } =
    useForgeStore();

  const handleQuickExport = async () => {
    const bundle = generateModBundle(meta, items, setDraft, importedItems);
    const blob = await exportBundleToZipBlob(bundle.files, bundle.binaryAssets);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeSlug(meta.id, 'vi_du')}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border-warm bg-paper/95 backdrop-blur">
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
                YAML-First Studio · AJV Schema + Acorn AST · Tự lưu IndexedDB
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleQuickExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-vermilion px-3.5 py-2 text-xs font-semibold text-paper shadow-xs transition hover:bg-vermilion-dark"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất Mod (.zip)
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Khôi phục toàn bộ bản nháp về mặc định?')) resetAll();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-border-warm bg-paper-card px-2.5 py-2 text-xs font-medium text-ink-muted hover:border-vermilion hover:text-vermilion"
              title="Reset toàn bộ bản nháp"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Shared Mod Metadata Bar */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-lg border border-border-warm bg-paper-card p-2.5 sm:grid-cols-5">
          <div>
            <label className="field-label">
              Mod id
              <Tooltip text="ID duy nhất của mod (chữ thường, số, gạch dưới). Trở thành tiền tố của mọi item.<mod_id>_<slug>." />
            </label>
            <input
              className="field-input font-mono text-xs"
              value={meta.id}
              onChange={(e) => updateMeta({ id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
              placeholder="vi_du"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label">
              Mod name
              <Tooltip text="Tên hiển thị trên màn hình Mods trong game." />
            </label>
            <input
              className="field-input text-xs"
              value={meta.name}
              onChange={(e) => updateMeta({ name: e.target.value })}
              placeholder="My Item Mod"
            />
          </div>
          <div>
            <label className="field-label">
              Version / Author
              <Tooltip text="Phiên bản và tác giả lưu trong mod.yaml." />
            </label>
            <div className="flex gap-1.5">
              <input
                className="field-input w-20 font-mono text-xs"
                value={meta.version}
                onChange={(e) => updateMeta({ version: e.target.value })}
                placeholder="1.0.0"
              />
              <input
                className="field-input text-xs"
                value={meta.author}
                onChange={(e) => updateMeta({ author: e.target.value })}
                placeholder="me"
              />
            </div>
          </div>
          <div>
            <label className="field-label">
              Years / Upgrade
              <Tooltip text="Số năm trong game cần chờ giữa các lần nâng bậc (áp dụng chung cho toàn mod)." />
            </label>
            <input
              type="number"
              min={1}
              max={100}
              className="field-input font-mono text-xs"
              value={meta.upgradeYears}
              onChange={(e) => updateMeta({ upgradeYears: Math.max(1, Number(e.target.value) || 5) })}
            />
          </div>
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
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
