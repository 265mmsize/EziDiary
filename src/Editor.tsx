import { BookOpen, Code2, Eye, FileText, Hash, PencilLine, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { moods } from '../shared/model';
import type { Draft } from '../shared/model';
import type { Messages } from './i18n';

export interface Editing {
  draft: Draft;
  tagsText: string;
}

interface Props {
  editing: Editing;
  update: (value: Editing) => void;
  heading: string;
  t: Messages;
  dirty: boolean;
  busy: boolean;
  today: boolean;
  save: () => void;
  remove: () => void;
  categories: string[];
}

export default function Editor({ editing, update, heading, t, dirty, busy, today, save, remove, categories }: Props) {
  const [preview, setPreview] = useState(false);
  const { draft, tagsText } = editing;
  const diary = draft.kind === 'diary';
  const change = (fields: Partial<Draft>) => update({ ...editing, draft: { ...draft, ...fields } });
  const tags = tagsText.split(',').map((tag) => tag.trim()).filter(Boolean);

  return <div className="editor">
    <header className="editor-header">
      <div className="editor-heading">
        <div className="eyebrow">{diary ? <BookOpen size={15} /> : <FileText size={15} />}
          {diary ? t.diary : t.memo}{today && <span className="today-pill">{t.today}</span>}
        </div>
        <h1>{heading}</h1>
      </div>
      <div className="row editor-actions">
        {draft.id && <button className="icon-button danger" title={t.delete} aria-label={t.delete} disabled={busy} onClick={remove}><Trash2 size={17} /></button>}
        <button className="button primary" disabled={busy || (!dirty && Boolean(draft.id))} onClick={save}>
          <Save size={16} />{busy ? t.saving : t.save}
        </button>
      </div>
    </header>

    <div className="paper">
      <div className="paper-top">
        <input className="entry-title" aria-label={t.title} maxLength={180}
          placeholder={diary ? t.diaryTitle : t.memoTitle} value={draft.title}
          onChange={(event) => change({ title: event.target.value })} />
        {diary && <fieldset className="mood-field">
          <legend>{t.mood}</legend>
          <div className="mood-options">
            {moods.map((mood, i) => <button key={mood} type="button" title={t.moodNames[i]}
              aria-label={t.moodNames[i]} aria-pressed={draft.mood === mood}
              onClick={() => change({ mood: draft.mood === mood ? null : mood })}>{mood}</button>)}
          </div>
        </fieldset>}
      </div>

      <div className="writing">
        <div className="writing-toolbar">
          <div className="segmented" role="group" aria-label={t.markdown}>
            <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}><PencilLine size={14} />{t.write}</button>
            <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}><Eye size={15} />{t.preview}</button>
          </div>
          <span className="markdown-label" title={t.editorHint}><Code2 size={15} />{t.markdown}</span>
        </div>
        {preview ? <div className="markdown-body">
          {draft.content.trim() ? <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml
            components={{ a: ({ children }) => <span className="md-link">{children}</span>, img: ({ alt }) => alt ? <span>{alt}</span> : null }}>
            {draft.content}
          </ReactMarkdown> : <p className="muted">{t.emptyPreview}</p>}
        </div> : <textarea aria-label={t.content} maxLength={500_000}
          placeholder={diary ? t.diaryBody : t.memoBody} value={draft.content}
          onChange={(event) => change({ content: event.target.value })} />}
      </div>

      <div className="metadata">
        <label>{t.category}
          <input value={draft.category} maxLength={60} list="categories" placeholder={t.categoryPlaceholder}
            onChange={(event) => change({ category: event.target.value })} />
        </label>
        <datalist id="categories">{categories.map((category) => <option key={category} value={category} />)}</datalist>
        <label>{t.tags}
          <input value={tagsText} maxLength={620} placeholder={t.tagPlaceholder}
            title={t.tagHelp} onChange={(event) => update({ ...editing, tagsText: event.target.value })} />
        </label>
        {tags.length > 0 && <div className="tag-row">
          {[...new Set(tags)].map((tag) => <span className="tag" key={tag}><Hash size={12} />{tag}</span>)}
        </div>}
      </div>
    </div>
    <p className="editor-footer"><span className={dirty ? 'status-dot pending' : 'status-dot'} />
      {dirty ? t.unsaved : draft.id ? t.savedEntry : t.newEntry}
    </p>
  </div>;
}
