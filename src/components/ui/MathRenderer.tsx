import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

export interface MathRendererProps {
  formula: string;
  displayMode?: boolean;
  className?: string;
}

export function MathRenderer({
  formula,
  displayMode = false,
  className = '',
}: MathRendererProps) {
  const html = useMemo(() => {
    const clean = formula.trim();
    if (!clean) return '';
    try {
      return katex.renderToString(clean, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return '';
    }
  }, [displayMode, formula]);

  if (!html) {
    return (
      <code className={`rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs ${className}`}>
        {formula}
      </code>
    );
  }

  if (displayMode) {
    return (
      <div
        className={`my-2 overflow-x-auto text-center ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`inline-block align-middle ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
