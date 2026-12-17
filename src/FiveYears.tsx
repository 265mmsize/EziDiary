import { BookOpenText, PencilLine, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { DiaryAPI, Entry, Summary } from '../shared/model';
import type { Messages } from './i18n';
import { formatDay } from './dates';
import Markdown from './Markdown';

interface Props {
  firstYear: number;
  monthDay: string;
  onFirstYear: (year: number) => void;
  onMonthDay: (monthDay: string) => void;
  onOpen: (date: string) => void;
  entries: Summary[];
  getEntry: DiaryAPI['get'];
  locale: string;
  t: Messages;
}

function monthLength(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function monthDayKey(month: number, day: number) {
  return [month, day].map((part) => String(part).padStart(2, '0')).join('-');
}

export default function FiveYears({ firstYear, monthDay, onFirstYear, onMonthDay, onOpen, entries, getEntry, locale, t }: Props) {
  const [month, day] = monthDay.split('-').map(Number);
  const [yearText, setYearText] = useState(String(firstYear));
  const [retry, setRetry] = useState(0);

  const slots = useMemo(() => {
    const byDate = new Map(entries.filter((item) => item.date).map((item) => [item.date, item.id]));
    return Array.from({ length: 5 }, (_, i) => {
      const year = firstYear + i;
      const date = `${year}-${monthDay}`;
      return { year, date, id: byDate.get(date), valid: day <= monthLength(year, month) };
    });
  }, [entries, firstYear, monthDay, month, day]);

  const [loaded, setLoaded] = useState<{ slots: typeof slots; records: Map<string, Entry | null> }>();
  const records = loaded?.slots === slots ? loaded.records : undefined;

  useEffect(() => {
    let active = true;
    void Promise.all(slots.flatMap(({ id }) => id ? [getEntry(id)
      .then((result) => [id, result.ok ? result.value : null] as const)
      .catch(() => [id, null] as const)] : []))
      .then((results) => { if (active) setLoaded({ slots, records: new Map(results) }); });
    return () => { active = false; };
  }, [slots, getEntry, retry]);

  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long' });
  const yearFormat = new Intl.DateTimeFormat(locale, { year: 'numeric' });
  const heading = formatDay(`2000-${monthDay}`, locale, { month: 'long', day: 'numeric' });

  function changeMonth(nextMonth: number) {
    onMonthDay(monthDayKey(nextMonth, Math.min(day, monthLength(2000, nextMonth))));
  }

  function applyYear() {
    const next = Number(yearText);
    if (Number.isInteger(next) && next >= 1000 && next <= 9995) {
      onFirstYear(next);
      setYearText(String(next));
    } else {
      setYearText(String(firstYear));
    }
  }

  return <div className="page five-years">
    <header className="page-title"><BookOpenText size={23} /><h1>{t.fiveYears}</h1></header>
    <p className="muted">{t.fiveYearsHint}</p>
    <div className="five-controls">
      <label>{t.month}
        <select value={month} onChange={(event) => changeMonth(Number(event.target.value))}>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthFormat.format(new Date(2000, i, 1))}</option>)}
        </select>
      </label>
      <label>{t.day}
        <select value={day} onChange={(event) => onMonthDay(monthDayKey(month, Number(event.target.value)))}>
          {Array.from({ length: monthLength(2000, month) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>
      <label>{t.firstYear}
        <input type="number" min={1000} max={9995} value={yearText}
          onChange={(event) => setYearText(event.target.value)} onBlur={applyYear}
          onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      </label>
    </div>

    <section className="five-paper" aria-label={heading}>
      <header className="five-heading"><h2>{heading}</h2>
        {monthDay === '02-29' && <p>{t.leapDayHint}</p>}
      </header>
      {slots.map(({ year, date, id, valid }) => {
        const yearLabel = yearFormat.format(new Date(year, 0, 1));
        const record = id ? records?.get(id) : undefined;
        return <article className="five-slot" key={date}>
          <div className="five-slot-header">
            <h3>{yearLabel}{record?.mood && <span>{record.mood}</span>}</h3>
            {valid && <button type="button" className="button secondary" onClick={() => onOpen(date)}
              aria-label={`${yearLabel} · ${id ? t.write : t.newEntry}`}>
              {id ? <PencilLine size={14} /> : <Plus size={14} />}{id ? t.write : t.newEntry}
            </button>}
          </div>
          {!valid ? <p className="muted">{t.noLeapDay}</p> : !id ? <p className="muted">{t.emptyYear}</p> :
            record === null ? <div className="row"><p className="muted">{t.error}</p>
              <button type="button" className="button secondary" onClick={() => {
                setLoaded(undefined);
                setRetry((value) => value + 1);
              }}>{t.retry}</button></div> :
            record ? <>
              {record.title && <p className="five-entry-title">{record.title}</p>}
              {record.content.trim() && <div className="markdown-body five-content"><Markdown content={record.content} /></div>}
              {(record.category || record.tags.length > 0) && <div className="tag-row">
                {record.category && <span className="tag">{record.category}</span>}
                {record.tags.map((tag) => <span key={tag} className="tag">#{tag}</span>)}
              </div>}
            </> : <p className="muted" role="status">{t.loading}</p>}
        </article>;
      })}
    </section>
  </div>;
}
