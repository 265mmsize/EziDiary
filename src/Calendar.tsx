import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Summary } from '../shared/model';
import type { Messages } from './i18n';
import { dateKey, fromKey } from './dates';

interface Props {
  month: Date;
  setMonth: (value: Date) => void;
  selected: string;
  today: string;
  entries: Summary[];
  select: (day: string) => void;
  locale: string;
  t: Messages;
}

export default function Calendar({ month, setMonth, selected, today, entries, select, locale, t }: Props) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const offset = (month.getDay() + 6) % 7;
  const length = new Date(year, index + 1, 0).getDate();
  const weekdays = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long' });
  const writtenDays = new Set(entries.map((entry) => entry.date));

  return <section className="calendar" aria-label={t.calendar}>
    <div className="calendar-header">
      <strong>{new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' }).format(month)}</strong>
      <div className="row">
        <button className="icon-button" type="button" aria-label={t.previous}
          onClick={() => setMonth(new Date(year, index - 1, 1))}><ChevronLeft size={17} /></button>
        <button className="icon-button" type="button" aria-label={t.next}
          onClick={() => setMonth(new Date(year, index + 1, 1))}><ChevronRight size={17} /></button>
      </div>
    </div>
    <div className="calendar-grid">
      {Array.from({ length: 7 }, (_, i) => (
        <span className="weekday" key={i}>{weekdays.format(new Date(2024, 0, i + 1))}</span>
      ))}
      {Array.from({ length: offset }, (_, i) => <span key={`gap-${i}`} />)}
      {Array.from({ length }, (_, i) => {
        const key = dateKey(new Date(year, index, i + 1));
        return <button type="button" key={key} className="calendar-day" aria-pressed={selected === key}
          aria-label={`${fullDate.format(fromKey(key))}${writtenDays.has(key) ? ` · ${t.savedEntry}` : ''}`}
          aria-current={today === key ? 'date' : undefined} onClick={() => select(key)}>
          {i + 1}{writtenDays.has(key) && <span className="day-dot" />}
        </button>;
      })}
    </div>
  </section>;
}
