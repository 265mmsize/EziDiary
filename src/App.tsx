import { BookOpen, BookOpenText, CalendarDays, Database, FileText, LockKeyhole, PanelLeft, Plus, Search, Settings2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Draft, Entry, Preferences, Result, Status, Summary } from '../shared/model';
import { dateKey, formatDay, fromKey, monthStart } from './dates';
import { locales, messages } from './i18n';
import Calendar from './Calendar';
import FiveYears from './FiveYears';
import Editor from './Editor';
import type { Editing } from './Editor';
import Settings, { LockScreen } from './Settings';

type View = 'diary' | 'fiveYears' | 'memo' | 'search' | 'settings';
type Notice = { message: string; error?: boolean };

const api = window.eziDiary;
const views = { diary: BookOpen, fiveYears: BookOpenText, memo: FileText, search: Search, settings: Settings2 };

function newDraft(kind: Draft['kind'], date: string | null = null): Editing {
  return { draft: { kind, date, title: '', content: '', category: '', tags: [], mood: null }, tagsText: '' };
}

function fromEntry(entry: Entry): Editing {
  return { draft: entry, tagsText: entry.tags.join(', ') };
}

function App() {
  const today = dateKey(new Date());
  const [status, setStatus] = useState<Status>();
  const [view, setView] = useState<View>('diary');
  const [day, setDay] = useState(today);
  const [comparisonDay, setComparisonDay] = useState(today.slice(5));
  const [firstYear, setFirstYear] = useState(() => new Date().getFullYear() - 4);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [entries, setEntries] = useState<Summary[]>([]);
  const [results, setResults] = useState<Summary[]>([]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [original, setOriginal] = useState<Editing | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [searchPending, setSearchPending] = useState(false);
  const pending = useRef(false);
  const dirty = editing !== original;
  const language = status?.preferences.language ?? 'ko';
  const t = messages[language];
  const locale = locales[language];
  const diaries = entries.filter((item) => item.kind === 'diary');
  const notes = entries.filter((item) => item.kind === 'memo');
  const filterEntries = view === 'memo' ? notes : entries;
  const categories = [...new Set(filterEntries.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale));
  const tags = [...new Set(filterEntries.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b, locale));

  function setDocument(value: Editing | null) {
    setOriginal(value);
    setEditing(value);
  }

  function showError(code: Extract<Result<never>, { ok: false }>['error']) {
    setNotice({ error: true, message: ({
      locked: t.locked, invalid: t.invalid, password: t.passwordError,
      wait: t.wait, missing: t.missing, storage: t.error,
    })[code] });
  }

  async function getValue<T>(promise: Promise<Result<T>>) {
    const result = await promise;
    if (!result.ok) {
      showError(result.error);
      return undefined;
    }
    return result.value;
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      await action();
    } catch {
      showError('storage');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function refresh() {
    const list = await getValue(api.list(''));
    if (list) setEntries(list);
    return list;
  }

  async function loadDay(date: string, list: Summary[]) {
    const existing = list.find((item) => item.kind === 'diary' && item.date === date);
    if (existing) {
      const item = await getValue(api.get(existing.id));
      if (!item) return false;
      setDocument(fromEntry(item));
    } else {
      setDocument(newDraft('diary', date));
    }
    setDay(date);
    setListOpen(false);
    return true;
  }

  async function enterWorkspace() {
    setView('diary');
    setQuery('');
    setResults([]);
    setDocument(null);
    setMonth(monthStart(fromKey(today)));
    const list = await refresh();
    if (list) await loadDay(today, list);
  }

  function boot() {
    void run(async () => {
      if (!api) { showError('storage'); return; }
      const initial = await getValue(api.status());
      if (!initial) return;
      setStatus(initial);
      if (!initial.locked) await enterWorkspace();
    });
  }

  useEffect(boot, []);

  useEffect(() => {
    document.documentElement.lang = language;
    const preference = status?.preferences.theme ?? 'system';
    const media = matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      document.documentElement.dataset.theme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [language, status?.preferences.theme]);

  useEffect(() => {
    const preventLoss = (event: BeforeUnloadEvent) => {
      if (dirty || pending.current) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', preventLoss);
    return () => window.removeEventListener('beforeunload', preventLoss);
  }, [dirty]);

  useEffect(() => {
    if (view !== 'search' || status?.locked !== false || !query.trim()) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const list = await getValue(api.list(query));
        if (active) setResults(list ?? []);
      } catch {
        if (active) showError('storage');
      } finally {
        if (active) setSearchPending(false);
      }
    }, 150);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, view, status?.locked]);

  function canLeave() {
    return !pending.current && (!dirty || window.confirm(t.discard));
  }

  function go(next: View) {
    if (view === next || !canLeave()) return;
    setCategory('');
    setTag('');
    setListOpen(false);
    void run(async () => {
      if (next === 'diary' && !await loadDay(day, entries)) return;
      if (next !== 'diary') setDocument(null);
      if (next === 'fiveYears' && view === 'diary') setComparisonDay(day.slice(5));
      if (next === 'search') setSearchPending(Boolean(query.trim()));
      setView(next);
    });
  }

  function chooseDay(date: string, moveMonth = false) {
    if (view === 'diary' && date === editing?.draft.date) {
      if (moveMonth) setMonth(monthStart(fromKey(date)));
      setListOpen(false);
      return;
    }
    if (!canLeave()) return;
    void run(async () => {
      if (!await loadDay(date, entries)) return;
      if (moveMonth) setMonth(monthStart(fromKey(date)));
      setView('diary');
    });
  }

  function openEntry(entry: Summary) {
    if (entry.id === editing?.draft.id) { setListOpen(false); return; }
    if (!canLeave()) return;
    void run(async () => {
      const record = await getValue(api.get(entry.id));
      if (!record) return;
      if (record.date) {
        setDay(record.date);
        setMonth(monthStart(fromKey(record.date)));
      }
      if (view !== record.kind) { setCategory(''); setTag(''); }
      setDocument(fromEntry(record));
      setView(record.kind);
      setListOpen(false);
    });
  }

  function addMemo() {
    if (!canLeave()) return;
    setNotice(undefined);
    if (view !== 'memo') { setCategory(''); setTag(''); }
    setView('memo');
    setDocument(newDraft('memo'));
    setListOpen(false);
  }

  function save() {
    if (!editing) return;
    const { draft, tagsText } = editing;
    if (draft.kind === 'memo' && !draft.title.trim()) {
      setNotice({ error: true, message: t.titleRequired });
      return;
    }
    const parsedTags = [...new Set(tagsText.split(',').map((name) => name.trim()).filter(Boolean))];
    void run(async () => {
      const saved = await getValue(api.save({ ...draft, tags: parsedTags }));
      if (!saved) return;
      setDocument(fromEntry(saved));
      if (await refresh()) setNotice({ message: t.saved });
    });
  }

  function remove() {
    if (!editing?.draft.id || pending.current || !window.confirm(t.confirmDelete)) return;
    const { id, kind, date } = editing.draft;
    void run(async () => {
      if (await getValue(api.remove(id)) !== null) return;
      setDocument(kind === 'diary' ? newDraft(kind, date) : null);
      if (await refresh()) setNotice({ message: t.deleted });
    });
  }

  async function changePassword(current: string, next: string) {
    let saved = false;
    await run(async () => {
      const nextStatus = await getValue(api.setPassword(current, next));
      if (!nextStatus) return;
      setStatus(nextStatus);
      setNotice({ message: t.passwordSaved });
      saved = true;
    });
    return saved;
  }

  function lock() {
    if (!canLeave()) return;
    void run(async () => {
      const nextStatus = await getValue(api.lock());
      if (!nextStatus?.locked) return;
      setEntries([]);
      setResults([]);
      setQuery('');
      setCategory('');
      setTag('');
      setDocument(null);
      setStatus(nextStatus);
    });
  }

  function unlock(password: string) {
    void run(async () => {
      const nextStatus = await getValue(api.unlock(password));
      if (!nextStatus) return;
      setStatus(nextStatus);
      await enterWorkspace();
    });
  }

  function preferences(value: Preferences) {
    void run(async () => {
      const nextStatus = await getValue(api.preferences(value));
      if (nextStatus) setStatus(nextStatus);
    });
  }

  const flash = notice && <div className={`notice ${notice.error ? 'notice-error' : ''}`} role={notice.error ? 'alert' : 'status'}>
    {notice.message}<button className="icon-button" aria-label={t.close} onClick={() => setNotice(undefined)}><X size={15} /></button>
  </div>;

  if (!status) return <main className="center-page"><div className="lock-card">
    <span className="brand-icon"><BookOpen size={23} /></span><h1>EziDiary</h1>
    {busy ? <p>{t.loading}</p> : <button className="button primary" onClick={boot}>{t.retry}</button>}{flash}
  </div></main>;

  if (status.locked) return <LockScreen t={t} busy={busy} onUnlock={unlock} notice={flash} />;

  const matchesFilters = (item: Summary) => (!category || item.category === category) && (!tag || item.tags.includes(tag));
  const visibleNotes = notes.filter(matchesFilters);
  const visibleResults = (query.trim() ? results : entries).filter(matchesFilters);

  const filters = <div className="filters">
    <select aria-label={t.category} value={category} onChange={(event) => setCategory(event.target.value)}>
      <option value="">{t.allCategories}</option>{categories.map((value) => <option key={value}>{value}</option>)}
    </select>
    <select aria-label={t.tags} value={tag} onChange={(event) => setTag(event.target.value)}>
      <option value="">{t.allTags}</option>{tags.map((value) => <option key={value}>{value}</option>)}
    </select>
  </div>;

  function entryButton(entry: Summary, showExcerpt = false) {
    const date = entry.date
      ? formatDay(entry.date, locale, { month: 'short', day: 'numeric', year: showExcerpt ? 'numeric' : undefined })
      : new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(new Date(entry.updatedAt));
    const Icon = entry.kind === 'diary' ? BookOpen : FileText;
    return <button className="entry-button" key={entry.id} type="button" onClick={() => openEntry(entry)}
      aria-current={editing?.draft.id === entry.id ? 'true' : undefined}>
      <span className="entry-icon">{entry.mood || <Icon size={16} />}</span>
      <span className="entry-label">
        <strong>{entry.title || t.untitled}</strong>
        <small>{showExcerpt ? `${t[entry.kind]} · ` : ''}{date}{entry.category && ` · ${entry.category}`}</small>
        {showExcerpt && entry.excerpt && <span className="excerpt">{entry.excerpt}</span>}
        {showExcerpt && entry.tags.length > 0 && <span className="excerpt">{entry.tags.map((value) => `#${value}`).join(' ')}</span>}
      </span>
    </button>;
  }

  return <div className={`app ${view === 'diary' || view === 'memo' ? 'has-list' : ''}`}>
    <aside className="nav-rail">
      <div className="brand"><span className="brand-icon"><BookOpen size={21} /></span><strong>EziDiary</strong></div>
      <div className="nav-label">{t.workspace}</div>
      <nav aria-label={t.workspace}>
        {(Object.keys(views) as View[]).map((key) => {
          const Icon = views[key];
          return <button key={key} onClick={() => go(key)} title={t[key]} aria-label={t[key]}
            aria-current={key === view ? 'page' : undefined}><Icon size={19} /><span>{t[key]}</span></button>;
        })}
      </nav>
      <div className="nav-bottom">
        {status.passwordEnabled && <button className="lock-shortcut" onClick={lock} aria-label={t.lockNow} title={t.lockNow}>
          <LockKeyhole size={16} /><span>{t.lockNow}</span>
        </button>}
        <div className="local-label" title={t.local}><Database size={15} /><span>{t.local}</span></div>
      </div>
    </aside>
    {(view === 'diary' || view === 'memo') && <aside className={`list-panel ${listOpen ? 'is-open' : ''}`}>
      <div className="list-title">
        <h2>{t[view]}</h2>
        <button className="icon-button list-close" aria-label={t.close} onClick={() => setListOpen(false)}><X size={18} /></button>
      </div>
      <p className="list-description">{view === 'diary' ? t.diarySubtitle : t.memoSubtitle}</p>
      {view === 'diary' ? <>
        <button className="button secondary list-action" onClick={() => chooseDay(dateKey(new Date()), true)}><CalendarDays size={16} />{t.today}</button>
        <Calendar month={month} setMonth={setMonth} selected={day} today={today} entries={diaries} select={chooseDay} locale={locale} t={t} />
        <div className="list-section-title"><h3>{t.recent}</h3><span>{t.entryCount.replace('{count}', String(diaries.length))}</span></div>
        <div className="entry-list">{diaries.length ? diaries.slice(0, 20).map((entry) => entryButton(entry)) :
          <p className="empty-list">{t.emptyRecent}</p>}</div>
      </> : <>
        <button className="button primary list-action" onClick={addMemo}><Plus size={17} />{t.newMemo}</button>
        {filters}
        <div className="list-section-title"><h3>{t.memo}</h3><span>{t.entryCount.replace('{count}', String(visibleNotes.length))}</span></div>
        <div className="entry-list">{visibleNotes.length ? visibleNotes.map((entry) => entryButton(entry)) :
          <p className="empty-list">{notes.length ? t.noResults : t.emptyMemo}</p>}</div>
      </>}
    </aside>}
    <main className="main-panel">
      {(view === 'diary' || view === 'memo') && <div className="mobile-bar">
        <button className="button secondary" onClick={() => setListOpen(!listOpen)} aria-expanded={listOpen}><PanelLeft size={17} />{t.openSidebar}</button>
      </div>}
      {view === 'fiveYears' && <FiveYears firstYear={firstYear} monthDay={comparisonDay}
        onFirstYear={setFirstYear} onMonthDay={setComparisonDay} onOpen={(date) => chooseDay(date, true)}
        entries={entries} getEntry={api.get} locale={locale} t={t} />}
      {view === 'settings' && <Settings status={status} t={t} busy={busy} onPreferences={preferences} onPassword={changePassword}
        onLock={lock} onError={(message) => setNotice({ message, error: true })} />}
      {view === 'search' && <div className="page search-page">
        <header className="page-title"><Search size={22} /><h1>{t.search}</h1></header>
        <p className="muted">{t.searchHint}</p>
        <div className="search-field"><Search size={20} /><input type="search" autoFocus maxLength={240}
          value={query} aria-label={t.search} placeholder={t.searchPlaceholder} onChange={(event) => {
            setSearchPending(Boolean(event.target.value.trim()));
            setQuery(event.target.value);
          }} /></div>
        {filters}
        <div className="list-section-title"><h3>{t.all}</h3>
          {!searchPending && <span>{t.entryCount.replace('{count}', String(visibleResults.length))}</span>}
        </div>
        <div className="search-results">{searchPending ? <p role="status" className="empty-list">{t.loading}</p> :
          visibleResults.length ? visibleResults.map((entry) => entryButton(entry, true)) : <p className="empty-list">{t.noResults}</p>}</div>
      </div>}
      {(view === 'diary' || view === 'memo') && (editing ? <Editor key={editing.draft.date ?? editing.draft.id ?? 'new-memo'}
        editing={editing} update={(value) => { if (!pending.current) setEditing(value); }}
        heading={editing.draft.date ? formatDay(editing.draft.date, locale, { dateStyle: 'full' }) : (editing.draft.id ? t.memo : t.newMemo)}
        t={t} dirty={dirty} busy={busy} today={editing.draft.date === today} save={save} remove={remove}
        categories={[...new Set(entries.map((entry) => entry.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale))} /> :
        <div className="empty-main"><span className="brand-icon"><FileText size={23} /></span>
          <h1>{view === 'memo' ? t.memo : t.diary}</h1>
          <p>{busy ? t.loading : view === 'memo' ? (notes.length ? t.chooseEntry : t.emptyMemo) : t.chooseEntry}</p>
          {!busy && (view === 'memo' ? <button className="button primary" onClick={addMemo}><Plus size={16} />{t.newMemo}</button> :
            <button className="button secondary" onClick={() => chooseDay(today, true)}>{t.today}</button>)}
        </div>)}
      {flash}
    </main>
  </div>;
}

export default App;
