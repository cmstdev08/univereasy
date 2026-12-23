import { useState, type FormEvent } from 'react';
import { AlertTriangle, BookOpen, Bot, Send, Sparkles } from 'lucide-react';
import { Badge, Button, MarkdownRenderer } from '@/components/ui';
import { useAiAssistant } from '@/hooks';
import { AiServiceError, type AiChatDocumentCitation } from '@/services/aiService';

export interface DocumentChatPanelProps {
  documentId: string;
  documentTitle: string;
  hasExtractedContent?: boolean;
  onJumpToPage?: (pageOrSlide: number) => void;
  className?: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: AiChatDocumentCitation[];
}

export function DocumentChatPanel({
  documentId,
  documentTitle,
  hasExtractedContent = true,
  onJumpToPage,
  className = '',
}: DocumentChatPanelProps) {
  const { chatDocument } = useAiAssistant();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [errorBanner, setErrorBanner] = useState<{ code: string; message: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || chatDocument.isPending) return;

    setErrorBanner(null);
    const userMsg: ChatTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    try {
      const res = await chatDocument.mutateAsync({
        documentId,
        query: trimmed,
        history: nextHistory.slice(-6),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          content: res.answer,
          citations: res.citations ?? [],
        },
      ]);
    } catch (err) {
      if (err instanceof AiServiceError) {
        setErrorBanner({ code: err.code, message: err.message });
      } else {
        setErrorBanner({
          code: 'AI_ERROR',
          message: err instanceof Error ? err.message : 'Không thể phản hồi câu hỏi lúc này.',
        });
      }
    }
  };

  return (
    <div className={`flex flex-col rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)]">
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              Chat AI với tài liệu
            </p>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {documentTitle}
            </p>
          </div>
        </div>
        <Badge variant="primary">Có trích dẫn</Badge>
      </div>

      {!hasExtractedContent && (
        <div className="mx-3 mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Tài liệu này chưa có nội dung văn bản trích xuất. AI có thể không trả lời chính xác theo trang.
          </span>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5 max-h-[380px] min-h-[220px]">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-[var(--text-secondary)]">
            <Sparkles className="mb-2 h-6 w-6 text-[var(--color-primary)]" />
            <p className="font-medium text-[var(--text-primary)]">
              Đặt câu hỏi dựa trên nội dung tài liệu
            </p>
            <p className="mt-1 max-w-xs">
              AI sẽ trả lời theo dữ liệu trích xuất kèm trích dẫn [Trang X / Slide X] và không bịa kiến thức.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm ${
                  msg.role === 'user'
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'border border-[var(--border-default)] bg-[var(--bg-muted)]/60 text-[var(--text-primary)]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <MarkdownRenderer content={msg.content} />
                )}
              </div>

              {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                <div className="mt-2 w-full max-w-[92%] space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Nguồn trích dẫn trong tài liệu:
                  </p>
                  {msg.citations.map((cit, idx) => (
                    <div
                      key={`${msg.id}-cit-${idx}`}
                      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)]">
                          <BookOpen className="h-3 w-3" />
                          [{cit.label || `Trang ${cit.pageOrSlide}`}]
                        </span>
                        {onJumpToPage && cit.pageOrSlide > 0 && (
                          <button
                            type="button"
                            onClick={() => onJumpToPage(cit.pageOrSlide)}
                            className="text-[11px] font-medium text-[var(--color-primary)] hover:underline"
                          >
                            Đi tới trang {cit.pageOrSlide}
                          </button>
                        )}
                      </div>
                      {cit.excerpt && (
                        <p className="mt-1 text-[11px] text-[var(--text-secondary)] line-clamp-3">
                          &ldquo;{cit.excerpt}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {errorBanner && (
        <div className="mx-3 mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <span className="font-semibold">[{errorBanner.code}]</span> {errorBanner.message}
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex items-center gap-2 border-t border-[var(--border-default)] p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Hỏi nội dung trong tài liệu..."
          className="saltmoor-input h-9 flex-1 px-3 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          loading={chatDocument.isPending}
          disabled={!input.trim()}
          leftIcon={<Send className="h-3.5 w-3.5" />}
        >
          Gửi
        </Button>
      </form>
    </div>
  );
}
