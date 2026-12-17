import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type { Draft, Entry, Summary } from '../shared/model';

interface Row {
  id: string;
  kind: Draft['kind'];
  date: string | null;
  title: string;
  content: string;
  category: string;
  tags: string;
  mood: Draft['mood'];
  updated_at: string;
}

function entryFromRow({ updated_at, tags, ...row }: Row): Entry {
  return { ...row, tags: JSON.parse(tags), updatedAt: updated_at };
}

function searchText(entry: Pick<Draft, 'date' | 'title' | 'content' | 'category' | 'tags' | 'mood'>) {
  return [entry.date, entry.title, entry.content, entry.category, ...entry.tags, entry.mood]
    .join('\n').normalize('NFC').toLowerCase();
}

export class Store {
  private readonly db: Database.Database;

  constructor(filename: string) {
    this.db = new Database(filename);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS preferences (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('diary', 'memo')),
        date TEXT,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        category TEXT NOT NULL,
        tags TEXT NOT NULL,
        mood TEXT,
        updated_at TEXT NOT NULL,
        search_text TEXT NOT NULL,
        CHECK ((kind = 'diary' AND date IS NOT NULL) OR (kind = 'memo' AND date IS NULL))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS diary_date ON entries(date) WHERE kind = 'diary';
    `);
  }

  setting(key: string) {
    return (this.db.prepare('SELECT value FROM preferences WHERE key = ?').get(key) as { value: string } | undefined)?.value;
  }

  setSetting(key: string, value: string | null) {
    if (value === null) {
      this.db.prepare('DELETE FROM preferences WHERE key = ?').run(key);
      return;
    }
    this.db.prepare('INSERT INTO preferences VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }

  list(query: string): Summary[] {
    const tokens = query.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
    const conditions = tokens.map(() => 'instr(search_text, ?) > 0').join(' AND ');
    const rows = this.db.prepare(`
      SELECT id, kind, date, title, category, tags, mood, updated_at, substr(content, 1, 220) AS content
      FROM entries ${conditions ? `WHERE ${conditions}` : ''} ORDER BY updated_at DESC, id
    `).all(...tokens) as Row[];
    return rows.map((row) => {
      const { content, ...entry } = entryFromRow(row);
      return { ...entry, excerpt: content };
    });
  }

  get(id: string) {
    const row = this.db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Row | undefined;
    return row && entryFromRow(row);
  }

  save(draft: Draft): Entry | undefined {
    return this.db.transaction(() => {
      const existing = draft.id ? this.get(draft.id) : undefined;
      if (draft.id && (!existing || existing.kind !== draft.kind || existing.date !== draft.date)) return;
      const sameDate = draft.date
        ? this.db.prepare("SELECT id FROM entries WHERE kind = 'diary' AND date = ?").get(draft.date) as { id: string } | undefined
        : undefined;
      const id = existing?.id ?? sameDate?.id ?? randomUUID();
      const updatedAt = new Date().toISOString();
      this.db.prepare(`
        INSERT INTO entries (id, kind, date, title, content, category, tags, mood, updated_at, search_text)
        VALUES (@id, @kind, @date, @title, @content, @category, @tags, @mood, @updatedAt, @searchText)
        ON CONFLICT(id) DO UPDATE SET title = excluded.title, content = excluded.content,
          category = excluded.category, tags = excluded.tags, mood = excluded.mood,
          updated_at = excluded.updated_at, search_text = excluded.search_text
      `).run({
        ...draft, id, updatedAt, tags: JSON.stringify(draft.tags), searchText: searchText(draft),
      });
      return { ...draft, id, updatedAt };
    })();
  }

  remove(id: string) {
    return this.db.prepare('DELETE FROM entries WHERE id = ?').run(id).changes > 0;
  }

  close() {
    this.db.close();
  }
}
