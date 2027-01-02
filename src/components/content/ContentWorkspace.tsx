import { useMemo, useState } from 'react';
import yaml from 'js-yaml';
import { AlertTriangle, BookOpen, Copy, Image as ImageIcon, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import { useModBundle } from '@/store/useModBundle';
import { pick, t } from '@/core/i18n';
import { confirmDialog } from '@/core/dialog';
import { type Entry, isObject } from '@/core/modFiles';
import type { ContentDraft } from '@/core/types';
import { fieldsOfKind, kindOf } from '@/core/content/catalog';
import { type KindGroup, type KindInfo, GROUP_LABELS, KINDS, countInGame, kindInfo, presetsOf } from '@/core/content/kinds';
import { blankDraft, draftsFrom, freeId, modIdOf, ownName, patchDraft, showEntry, storeEntry } from '@/core/content/drafts';
import { Handbook, kindName, readPackEntries } from '@/core/handbook';
import { processUploadedIcon } from '@/core/media/webpOptimizer';
import { dumpYaml } from '@/core/generators/modGenerator';
import { validateModFiles } from '@/core/validator/modValidator';
import { CorrectionList } from '../ui/CorrectionList';
import { Field } from '../ui/Field';
import { IssueList } from '../ui/IssueList';
import { FieldsEditor, FindingsContext } from './EntryForm';

const button = 'inline-flex items-center gap-1 rounded-md border border-border-warm bg-paper px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink';

export function ContentWorkspace() {
  const { meta, contents, selectedContent, selectContent, addContents } = useForgeStore();
  const bundle = useModBundle();
  const modId = modIdOf(meta);
  const [adding, setAdding] = useState(false);

  const shown = useMemo(() => contents.map((c) => ({ draft: c, entry: showEntry(c.data, modId) })), [contents, modId]);
  const selected = shown.find((c) => c.draft.uid === selectedContent) ?? shown[0];
  const packed = useMemo(() => readPackEntries(bundle.files), [bundle]);
  const book = useMemo(() => new Handbook(packed, modId), [packed, modId]);

  const taken = useMemo(() => new Set([...shown.map((c) => String(c.entry.id)), ...bundle.itemIds]), [shown, bundle]);
  const add = (drafts: ContentDraft[]) => {
    addContents(drafts);
    setAdding(false);
  };

  // Everything with an id of this mod, offered where a field takes one
  const ids = useMemo(() => {
    const byKind = new Map<string, Array<[id: string, name: string]>>();
    const push = (kind: string, id: string, name: string) => byKind.set(kind, [...(byKind.get(kind) ?? []), [id, name]]);
    const seen = new Set<string>();
    for (const row of book.rows.values()) {
      push(row.kind, row.id, row.name);
      seen.add(row.id);
    }
    for (const { entry, draft } of shown) {
      const id = String(entry.id);
      if (!draft.patch && !seen.has(id)) push(kindOf(id), id, String(entry.name ?? ''));
    }
    const vars = isObject(selected?.entry.vars) ? selected.entry.vars : {};
    for (const [name, spec] of Object.entries(vars)) {
      const from = isObject(spec) ? String(spec.from ?? '') : '';
      if (from === 'item' || from === 'enemy') push(from, `{${name}}`, t('biến của sự kiện này', 'variable of this event'));
    }
    return byKind;
  }, [book, shown, selected]);

  const problems = (uid: string) => bundle.findings.get(uid) ?? [];
  const issues = useMemo(() => [...bundle.issues, ...validateModFiles(bundle.files)].filter((i) => i.severity !== 'info'), [bundle]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {[...ids].map(([kind, list]) => (
        <datalist key={kind} id={`ids-${kind}`}>
          {list.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </datalist>
      ))}

      <div className="min-w-0 space-y-4 lg:col-span-7">
        <div className="studio-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">
              {t('Nội dung khác trong mod', 'Other content in this mod')} ({contents.length})
            </h2>
            <button
              type="button"
              aria-expanded={adding || contents.length === 0}
              onClick={() => setAdding(!adding)}
              className="inline-flex items-center gap-1 rounded-md bg-jade px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-jade/90"
            >
              <Plus className="h-3.5 w-3.5" /> {t('Thêm nội dung', 'Add content')}
            </button>
          </div>
          {contents.length > 0 && (
            <div className="mt-2.5 flex max-h-56 flex-wrap gap-1.5 overflow-auto">
              {shown.map(({ draft, entry }) => {
                const id = String(entry.id);
                const bad = problems(draft.uid).some((f) => f.hard);
                return (
                  <button
                    key={draft.uid}
                    type="button"
                    onClick={() => selectContent(draft.uid)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                      draft === selected?.draft ? 'border-vermilion bg-vermilion/10 font-semibold text-ink' : 'border-border-warm bg-white text-ink-muted hover:border-gold'
                    }`}
                  >
                    <div>
                      {String(entry.name || entry.form_of_address || ownName(id, modId) || id)}
                      {bad && <AlertTriangle className="ml-1 inline h-3 w-3 text-vermilion" aria-label={t('có lỗi', 'has errors')} />}
                    </div>
                    <div className="font-mono text-[10px] text-ink-muted">
                      {kindName(kindOf(id))}
                      {draft.patch && ` · ${t('sửa của game', 'changes the game')}`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {(adding || contents.length === 0) && <KindPicker modId={modId} taken={taken} onAdd={add} />}
        </div>

        {selected && !(adding || contents.length === 0) && <EntryEditor key={selected.draft.uid} draft={selected.draft} entry={selected.entry} modId={modId} taken={taken} />}
      </div>

      <div className="min-w-0 space-y-4 lg:col-span-5">
        <div className="space-y-2">
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
              issues.length === 0
                ? 'border-jade/40 bg-jade/10 text-jade'
                : issues.some((i) => i.severity === 'error')
                  ? 'border-vermilion/40 bg-vermilion/10 text-vermilion'
                  : 'border-gold/50 bg-gold/10 text-ink'
            }`}
          >
            {issues.length === 0 ? <Sparkles className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {issues.length === 0 ? t('Không thấy lỗi nào', 'No problems found') : t(`${issues.length} điều cần xem`, `${issues.length} things to look at`)}
          </div>
          <CorrectionList corrections={bundle.corrections} />
          <IssueList issues={issues} />
        </div>
        {selected && <EntryPreview draft={selected.draft} entry={selected.entry} packed={packed} files={bundle.files} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Adding                                                                                                              */
/* ------------------------------------------------------------------------------------------------------------------ */

function KindPicker({ modId, taken, onAdd }: { modId: string; taken: Set<string>; onAdd: (drafts: ContentDraft[]) => void }) {
  const [kind, setKind] = useState('ev');
  const info = kindInfo(kind)!;
  const presets = presetsOf(kind);
  const note = kindNote(info);
  return (
    <div className="mt-3 space-y-3 border-t border-border-warm pt-3">
      <p className="text-xs text-ink-muted">{t('Chọn loại nội dung, rồi chọn một mẫu để bắt đầu.', 'Choose a kind of content, then a starting point.')}</p>
      {(Object.keys(GROUP_LABELS) as KindGroup[]).map((group) => (
        <div key={group}>
          <div className="mb-1 text-[11px] font-semibold text-ink-muted">{pick(GROUP_LABELS[group])}</div>
          <div className="flex flex-wrap gap-1">
            {KINDS.filter((k) => k.group === group).map((k) => (
              <button
                key={k.kind}
                type="button"
                aria-pressed={k.kind === kind}
                onClick={() => setKind(k.kind)}
                className={`rounded-md border px-2 py-1 text-[11px] ${k.kind === kind ? 'border-ink bg-ink text-paper' : 'border-border-warm bg-white text-ink hover:border-gold'}`}
              >
                {pick(k.label)}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="rounded-lg border border-gold/50 bg-gold/10 p-3">
        <div className="text-xs font-bold text-ink">
          {pick(info.label)} <span className="font-mono text-[10px] font-normal text-ink-muted">{kind}.*</span>
        </div>
        <p className="mt-0.5 text-[11px] text-ink-muted">
          {t(`Game gốc có ${countInGame(kind)} mục loại này.`, `The base game has ${countInGame(kind)} of these.`)} {note}
        </p>
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {info.mode !== 'only_change' && (
            <>
              {presets.map((p) => (
                <button key={p.key} type="button" onClick={() => onAdd(draftsFrom(p, modId, taken))} className="rounded-lg border border-border-warm bg-white p-2 text-left hover:border-jade">
                  <div className="text-xs font-semibold text-ink">{pick(p.label)}</div>
                  {p.hint && <div className="text-[11px] leading-snug text-ink-muted">{pick(p.hint)}</div>}
                </button>
              ))}
              <button type="button" onClick={() => onAdd([blankDraft(kind, modId, taken)])} className="rounded-lg border border-border-warm bg-white p-2 text-left hover:border-jade">
                <div className="text-xs font-semibold text-ink">{t('Mục trống', 'Blank')}</div>
                <div className="text-[11px] leading-snug text-ink-muted">{t('Chỉ có các trường bắt buộc', 'Only the required fields')}</div>
              </button>
            </>
          )}
          <button type="button" onClick={() => onAdd([patchDraft(kind)])} className="rounded-lg border border-border-warm bg-white p-2 text-left hover:border-jade">
            <div className="text-xs font-semibold text-ink">{t('Sửa một mục của game', "Change one of the game's own")}</div>
            <div className="text-[11px] leading-snug text-ink-muted">{t('Cần id của mục đó, chỉ ghi các trường muốn đổi', 'Needs its id, and only the fields to change')}</div>
          </button>
        </div>
      </div>
    </div>
  );
}

function kindNote({ kind, mode }: KindInfo): string {
  if (mode === 'only_change') return t('Game không nhận mục mới, chỉ sửa được mục có sẵn.', 'The game takes no new ones, so you can only change those it has.');
  if (mode === 'change') return t('Game tìm chúng theo tên cố định, nên thường là sửa mục có sẵn.', 'The game looks these up by fixed names, so you usually change one it has.');
  if (kind === 'item') return t('Pháp khí, bảo vật và công pháp làm ở tab 1, có cân bằng tự động.', 'Make artifacts, treasures and techniques in tab 1, which balances them for you.');
  if (kind === 'bo') return t('Tab 2 ghép bộ dễ hơn.', 'Tab 2 is an easier way to build a set.');
  if (kind.startsWith('ban_do')) return t('Công cụ vẽ bản đồ của game dễ dùng hơn cho bản đồ.', "The game's own map maker is easier for maps.");
  return '';
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Editing                                                                                                             */
/* ------------------------------------------------------------------------------------------------------------------ */

function EntryEditor({ draft, entry, modId, taken }: { draft: ContentDraft; entry: Entry; modId: string; taken: Set<string> }) {
  const { duplicateContent, deleteContent, updateContent, renameContent, setActiveTab } = useForgeStore();
  const bundle = useModBundle();
  const [asYaml, setAsYaml] = useState(false);
  const [iconError, setIconError] = useState('');
  const id = String(entry.id);
  const kind = kindOf(id);
  const findings = bundle.findings.get(draft.uid) ?? [];
  const idFinding = findings.find((f) => f.path === 'id');
  const save = (next: Entry) => updateContent(draft.uid, { data: storeEntry({ ...next, id }, modId) });
  const rename = (raw: string) => {
    const name = raw.toLowerCase().replace(draft.patch ? /[^a-z0-9_.:]/g : /[^a-z0-9_]/g, '_');
    renameContent(draft.uid, draft.patch ? name : `${kind}.%mod%_${name}`);
  };
  const note = kindInfo(kind) && kindNote(kindInfo(kind)!);

  return (
    <section className="studio-card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-warm pb-2">
        <h2 className="text-base font-bold text-ink">{kindName(kind)}</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" aria-pressed={asYaml} onClick={() => setAsYaml(!asYaml)} className={button}>
            {asYaml ? t('Sửa bằng biểu mẫu', 'Edit as a form') : t('Sửa bằng YAML', 'Edit as YAML')}
          </button>
          <button type="button" onClick={() => setActiveTab('handbook')} className={button}>
            <BookOpen className="h-3.5 w-3.5" /> {t('Cẩm nang', 'Handbook')}
          </button>
          {!draft.patch && (
            <button
              type="button"
              onClick={() => duplicateContent(draft.uid, storeEntry(freeId(kind, `${ownName(id, modId)}_copy`, modId, taken), modId))}
              className={button}
            >
              <Copy className="h-3.5 w-3.5" /> {t('Nhân bản', 'Duplicate')}
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              if (await confirmDialog(t(`Xóa "${String(entry.name || id)}"?`, `Delete "${String(entry.name || id)}"?`))) deleteContent(draft.uid);
            }}
            className={`${button} text-vermilion!`}
          >
            <Trash2 className="h-3.5 w-3.5" /> {t('Xóa', 'Delete')}
          </button>
        </div>
      </div>
      {note && <p className="text-[11px] text-ink-muted">{note}</p>}

      <Field
        label={draft.patch ? t('Id của mục trong game', 'Id of the entry in the game') : 'Id (a-z, 0-9, _)'}
        tip={
          draft.patch
            ? t('Mở Cẩm nang trong game (Mods, Cài mod, Mod của game) để xem id.', 'Open the Handbook in the game (Mods, Install mod, Mods by the game) to look up ids.')
            : t('Đổi id thì mọi chỗ trong mod nhắc tới mục này đổi theo.', 'When you change it, every mention of this entry in the mod changes too.')
        }
        hint={idFinding?.message ?? (draft.patch ? t('App này không kiểm tra được id có thật trong game hay không.', 'This app cannot check whether the id exists in the game.') : id)}
        bad={Boolean(idFinding)}
      >
        <input className="field-input font-mono" value={draft.patch ? id : ownName(id, modId)} onChange={(e) => rename(e.target.value)} />
      </Field>

      {(kind === 'item' || kind === 'enemy') && !draft.patch && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {draft.icon && <img src={draft.icon.dataUrl} alt="" className="h-12 w-12 rounded border border-border-warm object-contain" />}
          <label className={`${button} cursor-pointer focus-within:ring-2 focus-within:ring-vermilion/40`}>
            <ImageIcon className="h-3.5 w-3.5" /> {draft.icon ? t('Đổi ảnh', 'Change picture') : t('Thêm ảnh (.png, .webp, tối đa 10 MB)', 'Add a picture (.png, .webp, max 10 MB)')}
            <input
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="sr-only"
              onChange={async (e) => {
                const input = e.target;
                const file = input.files?.[0];
                input.value = '';
                if (!file) return;
                try {
                  setIconError('');
                  updateContent(draft.uid, { icon: await processUploadedIcon(file, kind === 'item') });
                } catch (err) {
                  setIconError((err as Error).message);
                }
              }}
            />
          </label>
          {draft.icon && (
            <button type="button" className={button} onClick={() => updateContent(draft.uid, { icon: null })}>
              {t('Bỏ ảnh', 'Remove picture')}
            </button>
          )}
          {iconError && <span className="text-vermilion">{iconError}</span>}
        </div>
      )}

      {asYaml ? (
        <YamlEditor entry={entry} onChange={save} />
      ) : (
        <FindingsContext.Provider value={findings}>
          <FieldsEditor owner={kind} fields={fieldsOfKind(kind)} value={entry} path="" skip={['id']} patch={draft.patch} onChange={save} />
        </FindingsContext.Provider>
      )}
    </section>
  );
}

function YamlEditor({ entry, onChange }: { entry: Entry; onChange: (entry: Entry) => void }) {
  const [text, setText] = useState(() => {
    const { id: _, ...fields } = entry;
    return Object.keys(fields).length > 0 ? dumpYaml(fields) : '';
  });
  const [error, setError] = useState('');
  return (
    <div>
      <textarea
        aria-label="YAML"
        rows={Math.min(30, Math.max(10, text.split('\n').length))}
        className="field-input font-mono text-xs"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          try {
            const parsed = yaml.load(e.target.value) ?? {};
            if (!isObject(parsed)) throw new Error(t('cần các dòng "trường: giá trị"', 'needs "field: value" lines'));
            onChange(parsed);
            setError('');
          } catch (err) {
            setError((err as Error).message.split('\n')[0]);
          }
        }}
      />
      {error && <p className="mt-1 text-[11px] font-semibold text-vermilion">{t(`Chưa lưu được: ${error}`, `Not saved yet: ${error}`)}</p>}
    </div>
  );
}

function EntryPreview({ draft, entry, packed, files }: { draft: ContentDraft; entry: Entry; packed: Entry[]; files: Record<string, string> }) {
  const id = String(entry.id);
  const text = useMemo(() => {
    if (!draft.patch) {
      const own = packed.find((e) => e.id === id);
      return own ? dumpYaml([own]) : null;
    }
    const meta = yaml.load(files['mod.yaml']);
    const patch = isObject(meta) && isObject(meta.patch) ? meta.patch[id] : undefined;
    return patch ? dumpYaml({ patch: { [id]: patch } }) : null;
  }, [packed, files, id, draft.patch]);
  return (
    <div className="studio-card">
      <h3 className="mb-2 text-sm font-bold text-ink">{t('Sẽ xuất ra', 'What is exported')}</h3>
      {text === null ? (
        <p className="text-xs text-ink-muted">{t('Mục này chưa được xuất. Xem lỗi ở trên.', 'This entry is not exported yet. See the problems above.')}</p>
      ) : (
        <pre className="max-h-[460px] overflow-auto rounded-lg border border-border-warm bg-[#1e1b18] p-3 font-mono text-[11px] leading-relaxed text-[#f1eadc]">{text}</pre>
      )}
    </div>
  );
}
