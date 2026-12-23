import { Fragment, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MathRenderer } from './MathRenderer';

export interface MarkdownRendererProps {
  content: string;
  className?: string;
}

type Segment =
  | { type: 'markdown'; value: string }
  | { type: 'math-block'; value: string }
  | { type: 'math-inline'; value: string };

function splitContentWithMath(raw: string): Segment[] {
  if (!raw) return [];

  // Split by fenced code blocks first so LaTeX delimiters inside code examples remain untouched
  const codeBlockRegex = /(```[\s\S]*?```|`[^`\n]+`)/g;
  const parts = raw.split(codeBlockRegex);
  const segments: Segment[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('```') || (part.startsWith('`') && part.endsWith('`'))) {
      segments.push({ type: 'markdown', value: part });
      continue;
    }

    // Extract display math $$...$$ and inline math $...$ (avoid matching currency like $100)
    const mathRegex = /\$\$([\s\S]+?)\$\$|\$([^\n$]+?)\$/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = mathRegex.exec(part)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          type: 'markdown',
          value: part.slice(lastIndex, match.index),
        });
      }

      if (match[1] !== undefined) {
        segments.push({ type: 'math-block', value: match[1].trim() });
      } else if (match[2] !== undefined) {
        const inner = match[2].trim();
        const looksLikeCurrency = /^\d[\d.,\s]*$/.test(inner);
        if (looksLikeCurrency) {
          segments.push({ type: 'markdown', value: match[0] });
        } else {
          segments.push({ type: 'math-inline', value: inner });
        }
      }

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < part.length) {
      segments.push({ type: 'markdown', value: part.slice(lastIndex) });
    }
  }

  return segments;
}

export function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
  const segments = useMemo(() => splitContentWithMath(content), [content]);

  if (!content.trim()) {
    return null;
  }

  return (
    <div className={`prose-econ text-sm ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.type === 'math-block') {
          return <MathRenderer key={idx} formula={seg.value} displayMode />;
        }
        if (seg.type === 'math-inline') {
          return (
            <Fragment key={idx}>
              <MathRenderer formula={seg.value} />
            </Fragment>
          );
        }
        return (
          <ReactMarkdown key={idx} remarkPlugins={[remarkGfm]}>
            {seg.value}
          </ReactMarkdown>
        );
      })}
    </div>
  );
}
