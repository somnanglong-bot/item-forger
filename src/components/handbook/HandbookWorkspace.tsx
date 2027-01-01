import { type ReactNode, useMemo, useState } from 'react';
import { BookOpen, Pencil, Search } from 'lucide-react';
import { useForgeStore } from '@/store/useForgeStore';
import { useModBundle } from '@/store/useModBundle';
import { assignSlugs } from '@/core/rules/gameRules';
import { pick, t } from '@/core/i18n';
import { GENERATED_MARK } from '@/core/generators/mainJs';
import { Handbook, type Row, type Source, type SourceKind, kindName, readPackEntries, realmName } from '@/core/handbook';
import { KINDS, waysToGet } from '@/core/content/kinds';
import { draftsFrom, modIdOf, showEntry } from '@/core/content/drafts';
import { valueLabel } from '@/core/content/labels';
import { kindOf } from '@/core/content/catalog';

const SOURCE_LABEL: Record<SourceKind, () => string> = {
  drop: () => t('Rơi từ', 'Dropped by'),
  rare_drop: () => t('Rơi hiếm từ', 'Rare drop of'),
  event: () => t('Từ sự kiện', 'From the event'),
  rare_event: () => t('Hiếm khi có từ', 'Rarely from the event'),
  shop: () => t('Bán ở', 'Sold at'),
  loot: () => t('Trong bảng rơi', 'In the loot table'),
  recipe: () => t('Luyện theo', 'Made with'),
  other: () => t('Cách khác', 'Another way'),
};

export function HandbookWorkspace() {
  const { meta, items, contents, selectItem, selectContent, addContents, setActiveTab } = useForgeStore();
  const lastEdited = useForgeStore((s) => s.contents.find((c) => c.uid === s.selectedContent)?.data.id);
  const bundle = useModBundle();
  const modId = modIdOf(meta);
  const book = useMemo(() => {
    const hasPanel = Object.entries(bundle.files).some(([path, text]) => path.endsWith('.js') && text.startsWith(GENERATED_MARK));
    return new Handbook(readPackEntries(bundle.files), modId, hasPanel ? bundle.itemIds : []);
  }, [bundle, modId]);

  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [type, setType] = useState('');
  const [realm, setRealm] = useState('');
  const [grade, setGrade] = useState('');
  const [openId, setOpenId] = useState(() => (lastEdited ? showEntry(String(lastEdited), modId) : ''));

  const found = useMemo(
    () => book.search({ query, kind, type, realm: realm === '' ? undefined : Number(realm), grade: grade === '' ? undefined : Number(grade) }),
    [book, query, kind, type, realm, grade],
  );
  const all = useMemo(() => book.search(), [book]);
  const kinds = KINDS.filter((k) => all.some((r) => r.kind === k.kind));
  const types = [...new Set(all.filter((r) => !kind || r.kind === kind).map((r) => r.type).filter((x): x is string => Boolean(x)))];
  const realms = [...new Set(all.map((r) => r.realm).filter((x) => x !== undefined))].sort();
  const grades = [...new Set(all.map((r) => r.grade).filter((x) => x !== undefined))].sort();
  const unreachable = useMemo(() => book.unreachable(), [book]);
  const row = book.rows.get(openId) ?? found[0];

  const edit = (id: string) => {
    const content = contents.find((c) => String(showEntry(c.data, modId).id) === id);
    if (content) {
      selectContent(content.uid);
      setActiveTab('content');
      return;
    }
    const { slugs } = assignSlugs(items);
    // Longest name first: `kiem_lon` before `kiem` for `kiem_lon_b2`.
    const own = [...slugs].sort((a, b) => b[1].length - a[1].length).find(([, slug]) => id === `item.${modId}_${slug}` || id.startsWith(`item.${modId}_${slug}_`));
    if (own) {
      selectItem(own[0]);
      setActiveTab('forge');
    } else if (id.startsWith('bo.')) setActiveTab('set');
  };

  const addWay = (how: 'event' | 'enemy', item: Row) => {
    addContents(draftsFrom(waysToGet(how, item.id, item.name), modId, new Set(book.rows.keys())));
    setActiveTab('content');
  };

  const filter = (label: string, value: string, set: (v: string) => void, options: Array<[string, string]>) =>
    options.length > 1 && (
      <label className="block min-w-0">
        <span className="field-label">{label}</span>
        <select className="field-input text-xs" value={value} onChange={(e) => {
            set(e.target.value);
            setOpenId('');
          }}>
          <option value="">{t('Tất cả', 'All')}</option>
          {options.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
      </label>
    );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-5">
        <div className="studio-card space-y-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <BookOpen className="h-4 w-4 text-vermilion" /> {t('Cẩm nang của mod', 'Handbook of this mod')} ({all.length})
          </h2>
          <p className="text-[11px] text-ink-muted">
            {t(
              'Người chơi lấy món đồ ở đâu, địch rơi gì, sự kiện xảy ra chỗ nào. Chỉ gồm nội dung của mod này; nội dung game gốc tra bằng Cẩm nang trong game.',
              'Where players get an item, what an enemy drops and where an event happens. It covers only this mod; for the base game, use the Handbook inside the game.',
            )}
          </p>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              className="field-input pl-8!"
              value={query}
              aria-label={t('Tìm trong cẩm nang', 'Search the handbook')}
              placeholder={t('Tìm theo tên hoặc id, không cần dấu', 'Search by name or id, accents optional')}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpenId('');
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {filter(t('Nội dung', 'Content'), kind, (v) => { setKind(v); setType(''); }, kinds.map((k) => [k.kind, pick(k.label)]))}
            {filter(t('Loại', 'Type'), type, setType, types.map((x) => [x, valueLabel('type', x)]))}
            {filter(t('Cảnh giới', 'Realm'), realm, setRealm, realms.map((n) => [String(n), realmName(n!)]))}
            {filter(t('Bậc', 'Grade'), grade, setGrade, grades.map((n) => [String(n), String(n)]))}
          </div>
          <ul className="max-h-96 divide-y divide-border-warm/60 overflow-auto">
            {found.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  aria-current={r === row}
                  onClick={() => setOpenId(r.id)}
                  className={`w-full rounded px-2 py-1.5 text-left text-xs ${r === row ? 'bg-vermilion/10' : 'hover:bg-paper-muted'}`}
                >
                  <span className="font-semibold text-ink">{r.name}</span>
                  <span className="block text-[11px] text-ink-muted">{summaryOf(r)}</span>
                </button>
              </li>
            ))}
            {found.length === 0 && (
              <li className="px-2 py-3 text-xs text-ink-muted">
                {all.length === 0 ? t('Mod chưa có nội dung nào để tra.', 'The mod has no content to look up yet.') : t('Không có mục nào khớp.', 'Nothing matches.')}
              </li>
            )}
          </ul>
        </div>

        {unreachable.length > 0 && (
          <div className="studio-card">
            <h3 className="text-sm font-bold text-ink">
              {t('Người chơi có thể không gặp', 'Players may never meet these')} ({unreachable.length})
            </h3>
            <ul className="mt-2 max-h-60 space-y-1.5 overflow-auto text-xs">
              {unreachable.map((u) => (
                <li key={u.id}>
                  <button type="button" className="font-semibold text-vermilion underline-offset-2 hover:underline" onClick={() => setOpenId(u.id)}>
                    {book.nameOf(u.id)}
                  </button>
                  <span className="block text-[11px] text-ink-muted">{u.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="min-w-0 lg:col-span-7">{row && <Page row={row} book={book} onOpen={setOpenId} onEdit={edit} onAddWay={addWay} />}</div>
    </div>
  );
}

function summaryOf(row: Row): string {
  return [
    row.type ? valueLabel(row.kind === 'ev' ? 'kind' : 'type', row.type) : kindName(row.kind),
    row.grade !== undefined && t(`bậc ${row.grade}`, `grade ${row.grade}`),
    row.realm !== undefined && realmName(row.realm),
    ...row.elements.map((x) => valueLabel('element', x)),
  ]
    .filter(Boolean)
    .join(' · ');
}

interface PageProps {
  row: Row;
  book: Handbook;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onAddWay: (how: 'event' | 'enemy', item: Row) => void;
}

function Page({ row, book, onOpen, onEdit, onAddWay }: PageProps) {
  const { entry } = row;
  const link = (id: string) =>
    book.rows.has(id) ? (
      <button type="button" onClick={() => onOpen(id)} className="font-semibold text-vermilion underline-offset-2 hover:underline">
        {book.nameOf(id)}
      </button>
    ) : (
      <span className="font-mono text-[11px]">{id}</span>
    );
  const links = (ids: string[]) => (ids.length === 0 ? null : <Joined>{ids.map((id) => <span key={id}>{link(id)}</span>)}</Joined>);
  const text = String(entry.description ?? (typeof entry.text === 'string' ? entry.text : '') ?? '');

  return (
    <article className="studio-card space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-border-warm pb-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink">{row.name}</h2>
          <p className="text-xs text-ink-muted">{summaryOf(row)}</p>
          <p className="break-all font-mono text-[10px] text-ink-muted">{row.id}</p>
        </div>
        <button
          type="button"
          onClick={() => onEdit(row.id)}
          className="inline-flex items-center gap-1 rounded-md border border-border-warm bg-paper px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
        >
          <Pencil className="h-3.5 w-3.5" /> {t('Sửa', 'Edit')}
        </button>
      </header>
      {text && <p className="whitespace-pre-line text-sm italic text-ink">{text}</p>}
      {row.kind === 'item' && <ItemPage row={row} book={book} link={link} links={links} onAddWay={onAddWay} />}
      {row.kind === 'ev' && <EventPage row={row} book={book} links={links} />}
      {(row.kind === 'enemy' || row.kind === 'ho_quai') && <EnemyPage row={row} book={book} links={links} />}
      <Section title={t('Được nhắc tới trong', 'Mentioned in')}>{links(book.mentionedIn(row.id).map((r) => r.id))}</Section>
    </article>
  );
}

const Joined = ({ children }: { children: ReactNode }) => <span className="flex flex-wrap gap-x-3 gap-y-1">{children}</span>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <section>
      <h3 className="mb-1 text-xs font-bold text-ink-muted">{title}</h3>
      <div className="text-xs text-ink">{children}</div>
    </section>
  );
}

type Links = (ids: string[]) => ReactNode;

function ItemPage({ row, book, link, links, onAddWay }: { row: Row; book: Handbook; link: (id: string) => ReactNode; links: Links; onAddWay: PageProps['onAddWay'] }) {
  const sources = book.whereToFind(row.id);
  const groups = new Map<SourceKind, Source[]>();
  for (const s of sources) groups.set(s.kind, [...(groups.get(s.kind) ?? []), s]);
  return (
    <>
      <section>
        <h3 className="mb-1 text-xs font-bold text-ink-muted">{t('Kiếm ở đâu', 'Where to get it')}</h3>
        {sources.length > 0 ? (
          <dl className="space-y-1 text-xs text-ink">
            {[...groups].map(([kind, list]) => (
              <div key={kind} className="flex flex-wrap gap-x-2">
                <dt className="text-ink-muted">{SOURCE_LABEL[kind]()}</dt>
                <dd className="flex flex-wrap gap-x-3">{list.map((s, i) => <span key={i}>{s.from ? link(s.from) : s.text}</span>)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-xs text-ink">
            {t(
              'Mod chưa có chỗ cố định nào cho món này. Chợ và bảng rơi của game vẫn có thể rút trúng theo loại, bậc và cảnh giới.',
              "No fixed source in this mod. The game's shops and loot may still pick it by type, grade and realm.",
            )}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(['event', 'enemy'] as const).map((how) => (
            <button key={how} type="button" onClick={() => onAddWay(how, row)} className="rounded-md border border-dashed border-jade/50 bg-jade/5 px-2 py-1 text-[11px] font-semibold text-jade hover:bg-jade/10">
              + {how === 'event' ? t('Sự kiện cho món này', 'Event that gives it') : t('Kẻ địch rơi món này', 'Enemy that drops it')}
            </button>
          ))}
        </div>
      </section>
      <Section title={t('Công thức', 'Recipes')}>
        {book.recipesOf(row.id).length > 0 && (
          <ul className="space-y-1">
            {book.recipesOf(row.id).map((r) => (
              <li key={r.id}>
                {link(r.id)}: {materials(r).map(([id, n], i) => <span key={id}>{i > 0 && ', '}{link(id)} × {n}</span>)}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={t('Dùng để luyện', 'Used to make')}>{links(book.usedIn(row.id).map((r) => String(r.entry.produces ?? r.id)))}</Section>
      <Section title={t('Món tương tự', 'Similar items')}>{links(book.similar(row.id).map((r) => r.id))}</Section>
    </>
  );
}

const materials = (recipe: Row): Array<[string, string]> =>
  (Array.isArray(recipe.entry.main_materials) ? recipe.entry.main_materials : []).map((m: { id?: unknown; number?: unknown }) => [String(m?.id ?? ''), String(m?.number ?? 1)]);

function EventPage({ row, book, links }: { row: Row; book: Handbook; links: Links }) {
  const parts = book.eventParts(row.id);
  const limits = [
    parts.perLife !== undefined && t(`tối đa ${parts.perLife} lần mỗi kiếp`, parts.perLife === 1 ? 'once per life' : `at most ${parts.perLife} times per life`),
    parts.cooldown !== undefined && t(`nghỉ ${parts.cooldown} năm`, `${parts.cooldown} years between`),
  ].filter(Boolean);
  return (
    <>
      <Section title={t('Xảy ra ở', 'Happens at')}>{[...parts.places, ...parts.terrain].join(', ') || t('Mọi nơi', 'Anywhere')}</Section>
      <Section title={t('Cảnh giới người chơi', 'Realm of the player')}>{parts.realms.length > 0 && [...new Set(parts.realms)].join(t(' đến ', ' to '))}</Section>
      <Section title={t('Lặp lại', 'Repeats')}>{limits.join(', ')}</Section>
      <Section title={t('Kẻ địch', 'Enemies')}>{links(parts.foes)}</Section>
      <Section title={t('Có thể cho', 'May give')}>{links(parts.gives)}</Section>
      <Section title={t('Ngẫu nhiên theo loại', 'Random, by type')}>{parts.random.join(', ')}</Section>
    </>
  );
}

function EnemyPage({ row, book, links }: { row: Row; book: Handbook; links: Links }) {
  const { entry } = row;
  const list = (value: unknown) => (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(String);
  const given = (kind: SourceKind) =>
    [...book.rows.keys()].filter((id) => kindOf(id) === 'item' && book.whereToFind(id).some((s) => s.kind === kind && s.from === row.id));
  const family = typeof entry.enemy_family === 'string' ? entry.enemy_family : '';
  return (
    <>
      <Section title={t('Sống ở', 'Lives in')}>{list(entry.terrain).map((x) => valueLabel('terrain', x)).join(', ')}</Section>
      <Section title={t('Đặc tính', 'Traits')}>{list(entry.innate_traits).map((x) => valueLabel('innate_traits', x)).join(', ')}</Section>
      <Section title={t('Chiêu', 'Skills')}>{links(list(entry.skills).filter((x) => x.startsWith('chieu.')))}</Section>
      <Section title={t('Rơi', 'Drops')}>{links(given('drop'))}</Section>
      <Section title={t('Rơi hiếm', 'Rare drops')}>{links(given('rare_drop'))}</Section>
      <Section title={t('Họ quái', 'Family')}>{family && links([family])}</Section>
      <Section title={t('Cùng họ', 'Same family')}>{family && links(book.search({ kind: 'enemy' }).filter((r) => r.entry.enemy_family === family && r.id !== row.id).map((r) => r.id))}</Section>
    </>
  );
}
