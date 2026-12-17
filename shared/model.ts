export type Kind = 'diary' | 'memo';
export type Language = 'ko' | 'en' | 'vi';
export type Theme = 'light' | 'dark' | 'system';

export const moods = ['😊', '😌', '😐', '😔', '😣'] as const;
export type Mood = typeof moods[number];

export interface Draft {
  id?: string;
  kind: Kind;
  date: string | null;
  title: string;
  content: string;
  category: string;
  tags: string[];
  mood: Mood | null;
}

export interface Entry extends Draft {
  id: string;
  updatedAt: string;
}

export interface Summary extends Omit<Entry, 'content'> {
  excerpt: string;
}

export interface Preferences {
  language: Language;
  theme: Theme;
}

export interface Status {
  locked: boolean;
  passwordEnabled: boolean;
  preferences: Preferences;
}

export type Result<T> = { ok: true; value: T } | {
  ok: false;
  error: 'locked' | 'invalid' | 'password' | 'wait' | 'missing' | 'storage';
};

export interface DiaryAPI {
  status(): Promise<Result<Status>>;
  unlock(password: string): Promise<Result<Status>>;
  lock(): Promise<Result<Status>>;
  setPassword(current: string, next: string): Promise<Result<Status>>;
  preferences(value: Preferences): Promise<Result<Status>>;
  list(query: string): Promise<Result<Summary[]>>;
  get(id: string): Promise<Result<Entry>>;
  save(draft: Draft): Promise<Result<Entry>>;
  remove(id: string): Promise<Result<null>>;
}
