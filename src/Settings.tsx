import { LockKeyhole, Monitor, Settings2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Language, Preferences, Status, Theme } from '../shared/model';
import { languageNames } from './i18n';
import type { Messages } from './i18n';

interface SettingsProps {
  status: Status;
  t: Messages;
  busy: boolean;
  onPreferences: (preferences: Preferences) => void;
  onPassword: (current: string, next: string) => Promise<boolean>;
  onLock: () => void;
  onError: (message: string) => void;
}

export function LockScreen({ t, onUnlock, busy, notice }: {
  t: Messages; onUnlock: (password: string) => void; busy: boolean; notice: ReactNode;
}) {
  const [password, setPassword] = useState('');
  return <main className="center-page">
    <section className="lock-card">
      <span className="brand-icon"><LockKeyhole size={23} /></span>
      <h1>{t.locked}</h1>
      <form onSubmit={(event) => { event.preventDefault(); onUnlock(password); }}>
        <label>{t.password}
          <input type="password" autoComplete="current-password" autoFocus required maxLength={256}
            value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button className="button primary" disabled={busy}>{t.unlock}</button>
      </form>
      {notice}
    </section>
  </main>;
}

export default function Settings({ status, t, busy, onPreferences, onPassword, onLock, onError }: SettingsProps) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');

  async function updatePassword(event: FormEvent) {
    event.preventDefault();
    if (next !== confirmation) { onError(t.passwordMismatch); return; }
    if (await onPassword(current, next)) reset();
  }

  function reset() {
    setCurrent('');
    setNext('');
    setConfirmation('');
  }

  return <div className="page settings-page">
    <header className="page-title"><Settings2 size={21} /><h1>{t.settings}</h1></header>
    <section className="settings-card">
      <h2><Monitor size={19} />{t.appearance}</h2>
      <div className="settings-fields">
        <label>{t.language}
          <select value={status.preferences.language} disabled={busy}
            onChange={(event) => onPreferences({ ...status.preferences, language: event.target.value as Language })}>
            {Object.entries(languageNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        <label>{t.theme}
          <select value={status.preferences.theme} disabled={busy}
            onChange={(event) => onPreferences({ ...status.preferences, theme: event.target.value as Theme })}>
            {(['system', 'light', 'dark'] as const).map((theme) => <option key={theme} value={theme}>{t[theme]}</option>)}
          </select>
        </label>
      </div>
    </section>
    <section className="settings-card">
      <div className="settings-heading">
        <h2><LockKeyhole size={18} />{t.privacy}</h2>
        {status.passwordEnabled && <button type="button" className="button secondary" disabled={busy} onClick={onLock}>{t.lockNow}</button>}
      </div>
      <p className="muted">{status.passwordEnabled ? t.passwordEnabled : t.passwordDisabled}</p>
      <form className="password-form" onSubmit={updatePassword}>
        {status.passwordEnabled && <label>{t.currentPassword}
          <input type="password" autoComplete="current-password" required maxLength={256} value={current}
            onChange={(event) => setCurrent(event.target.value)} />
        </label>}
        <label>{t.newPassword}
          <input type="password" autoComplete="new-password" required minLength={6} maxLength={256} value={next}
            onChange={(event) => setNext(event.target.value)} placeholder={t.passwordHint} />
        </label>
        <label>{t.confirmPassword}
          <input type="password" autoComplete="new-password" required maxLength={256} value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)} />
        </label>
        <div className="row">
          <button className="button primary" disabled={busy}>{t.save}</button>
          {status.passwordEnabled && <button type="button" className="button secondary danger" disabled={busy || !current}
            onClick={async () => { if (await onPassword(current, '')) reset(); }}>{t.removePassword}</button>}
        </div>
      </form>
    </section>
  </div>;
}
