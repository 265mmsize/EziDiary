import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export default function Markdown({ content }: { content: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
    a: ({ children }) => <span className="md-link">{children}</span>,
    img: ({ alt }) => alt ? <span>{alt}</span> : null,
  }}>{content}</ReactMarkdown>;
}
