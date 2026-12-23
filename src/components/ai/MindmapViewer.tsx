import { useState } from 'react';
import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react';
import { Button } from '@/components/ui';
import type { MindmapNode } from '@/types/domain';

export interface MindmapViewerProps {
  root: MindmapNode;
  className?: string;
}

interface TreeBranchProps {
  node: MindmapNode;
  depth: number;
  forceExpanded: boolean | null;
}

function TreeBranch({ node, depth, forceExpanded }: TreeBranchProps) {
  const [localExpanded, setLocalExpanded] = useState(depth < 2);
  const expanded = forceExpanded !== null ? forceExpanded : localExpanded;
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;

  return (
    <div className={depth > 0 ? 'ml-4 border-l border-[var(--border-default)] pl-3.5' : ''}>
      <div className="my-1.5 flex items-start gap-2">
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setLocalExpanded((prev) => !prev)}
            aria-label={expanded ? 'Thu gọn nhánh' : 'Mở rộng nhánh'}
            className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
          >
            {expanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-primary)]" />
        )}

        <div
          className={`rounded-lg border px-3 py-1.5 text-sm ${
            depth === 0
              ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)] font-semibold text-[var(--color-primary)]'
              : depth === 1
                ? 'border-[var(--border-default)] bg-[var(--bg-surface)] font-medium text-[var(--text-primary)]'
                : 'border-[var(--border-default)] bg-[var(--bg-muted)]/50 text-[var(--text-primary)]'
          }`}
        >
          {node.label}
        </div>
      </div>

      {hasChildren && expanded && (
        <div className="space-y-1">
          {node.children.map((child, idx) => (
            <TreeBranch
              key={child.id || `${depth}-${idx}`}
              node={child}
              depth={depth + 1}
              forceExpanded={forceExpanded}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function MindmapViewer({ root, className = '' }: MindmapViewerProps) {
  const [forceExpanded, setForceExpanded] = useState<boolean | null>(null);

  return (
    <div className={`saltmoor-card p-4 space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-2.5">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[var(--color-primary)]" />
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
            Sơ đồ tư duy kiến thức
          </h4>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setForceExpanded(true)}
          >
            Mở tất cả
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setForceExpanded(false)}
          >
            Thu gọn
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <TreeBranch node={root} depth={0} forceExpanded={forceExpanded} />
      </div>
    </div>
  );
}
