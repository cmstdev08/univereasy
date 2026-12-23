import { Loader2 } from 'lucide-react';

export interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  fullPage?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-9 w-9',
};

export function LoadingSpinner({
  size = 'md',
  label,
  fullPage = false,
  className = '',
}: LoadingSpinnerProps) {
  const content = (
    <div className={`inline-flex flex-col items-center justify-center gap-2.5 ${className}`}>
      <Loader2 className={`${SIZE_MAP[size]} animate-spin text-[var(--color-primary)]`} />
      {label && <span className="text-sm text-[var(--text-secondary)]">{label}</span>}
    </div>
  );

  if (fullPage) {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center">{content}</div>
    );
  }

  return content;
}
