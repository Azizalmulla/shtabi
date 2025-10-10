"use client";

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export function MarkdownRenderer({ content, className = "" }: MarkdownRendererProps) {
  return (
    <div className={`markdown-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight, rehypeRaw]}
        components={{
          // Custom styling for different markdown elements
          h1: ({ children }) => (
            <h1 className="markdown-h1">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="markdown-h2">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="markdown-h3">{children}</h3>
          ),
          h4: ({ children }) => (
            <h4 className="markdown-h4">{children}</h4>
          ),
          p: ({ children }) => (
            <p className="markdown-p">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="markdown-ul">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="markdown-ol">{children}</ol>
          ),
          li: ({ children }) => (
            <li className="markdown-li">{children}</li>
          ),
          blockquote: ({ children }) => (
            <blockquote className="markdown-blockquote">{children}</blockquote>
          ),
          code: ({ children, className }) => {
            const isInline = !className;
            return isInline ? (
              <code className="markdown-code-inline">{children}</code>
            ) : (
              <code className={`markdown-code-block ${className || ''}`}>{children}</code>
            );
          },
          pre: ({ children }) => (
            <pre className="markdown-pre">{children}</pre>
          ),
          a: ({ href, children }) => (
            <a 
              href={href} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="markdown-link"
            >
              {children}
            </a>
          ),
          strong: ({ children }) => (
            <strong className="markdown-strong">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="markdown-em">{children}</em>
          ),
          table: ({ children }) => (
            <div className="markdown-table-wrapper">
              <table className="markdown-table">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="markdown-thead">{children}</thead>
          ),
          tbody: ({ children }) => (
            <tbody className="markdown-tbody">{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className="markdown-tr">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="markdown-th">{children}</th>
          ),
          td: ({ children }) => (
            <td className="markdown-td">{children}</td>
          ),
          hr: () => (
            <hr className="markdown-hr" />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}