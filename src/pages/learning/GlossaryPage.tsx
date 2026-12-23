import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui';
import { GlossaryManager } from '@/components/learning';
import { AiAssistantPanel } from '@/components/ai';
import { useSubjects } from '@/hooks';

export function GlossaryPage() {
  const { data: subjects = [] } = useSubjects();
  const [showAi, setShowAi] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Từ điển thuật ngữ Kinh tế &amp; Quản trị
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Tra cứu nhanh khái niệm song ngữ Việt – Anh, công thức và ví dụ ứng dụng thực tế.
          </p>
        </div>
        <Button
          variant={showAi ? 'primary' : 'outline'}
          leftIcon={<Sparkles className="h-4 w-4" />}
          onClick={() => setShowAi((prev) => !prev)}
        >
          AI trích xuất thuật ngữ
        </Button>
      </div>

      {showAi && (
        <AiAssistantPanel
          subjectId={subjects[0]?.id}
          defaultAction="extract_glossary"
        />
      )}

      <GlossaryManager />
    </div>
  );
}
