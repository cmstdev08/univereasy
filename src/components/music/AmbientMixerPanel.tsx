import { Volume2, VolumeX, Waves } from 'lucide-react';
import { useMusic } from '@/contexts/MusicContext';
import { Badge } from '@/components/ui';

export interface AmbientMixerPanelProps {
  className?: string;
}

export function AmbientMixerPanel({ className = '' }: AmbientMixerPanelProps) {
  const { ambientSounds, ambientMix, toggleAmbient, setAmbientVolume } = useMusic();

  const activeCount = ambientSounds.filter((s) => ambientMix[s.id]?.enabled).length;

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Waves className="h-4 w-4 text-[var(--color-primary)]" />
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
            Âm thanh tập trung (Ambient)
          </h4>
        </div>
        {activeCount > 0 && <Badge variant="primary">{activeCount} đang bật</Badge>}
      </div>

      {ambientSounds.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-default)] px-3 py-4 text-center text-xs text-[var(--text-secondary)]">
          Chưa có âm thanh môi trường nào được quản trị viên thêm vào thư viện.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
          {ambientSounds.map((sound) => {
            const state = ambientMix[sound.id] ?? { volume: 0.5, enabled: false };
            return (
              <div
                key={sound.id}
                className={`rounded-lg border p-2.5 transition-colors ${
                  state.enabled
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/35'
                    : 'border-[var(--border-default)] bg-[var(--bg-muted)]/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleAmbient(sound.id)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs ${
                        state.enabled
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {state.enabled ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {sound.name}
                      </p>
                      <p className="truncate text-[10px] text-[var(--text-secondary)]">
                        {sound.category}
                      </p>
                    </div>
                  </button>

                  <span className="text-[11px] font-medium text-[var(--text-secondary)] w-9 text-right">
                    {Math.round(state.volume * 100)}%
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={state.volume}
                  aria-label={`Âm lượng ${sound.name}`}
                  onChange={(e) => setAmbientVolume(sound.id, Number(e.target.value))}
                  className="mt-2 h-1.5 w-full cursor-pointer accent-[var(--color-primary)]"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
