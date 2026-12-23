import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimerStateRow } from '@/types/domain';

const mockState = vi.hoisted(() => ({
  user: { id: 'student-1', email: 'sv@econ.edu.vn' },
  timerRow: null as TimerStateRow | null,
  insertedSessions: [] as Array<Record<string, unknown>>,
  upsertedTimerStates: [] as Array<Record<string, unknown>>,
  rpcMock: vi.fn().mockResolvedValue({ data: null, error: null }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockState.user,
    profile: { id: 'student-1', role: 'student' },
    loading: false,
  }),
}));

vi.mock('@/services/supabase', () => {
  const buildChain = (table: string) => {
    const chain: Record<string, unknown> = {};
    chain.select = vi.fn().mockReturnValue(chain);
    chain.eq = vi.fn().mockReturnValue(chain);
    chain.maybeSingle = vi.fn().mockImplementation(() => {
      if (table === 'timer_states') {
        return Promise.resolve({ data: mockState.timerRow, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
    chain.insert = vi.fn().mockImplementation((payload: Record<string, unknown>) => {
      if (table === 'study_sessions') {
        mockState.insertedSessions.push(payload);
      }
      return Promise.resolve({ error: null });
    });
    chain.upsert = vi.fn().mockImplementation((payload: Record<string, unknown>) => {
      if (table === 'timer_states') {
        mockState.upsertedTimerStates.push(payload);
      }
      return Promise.resolve({ error: null });
    });
    return chain;
  };

  return {
    isSupabaseConfigured: true,
    supabase: {
      from: vi.fn((table: string) => buildChain(table)),
      rpc: mockState.rpcMock,
    },
  };
});

import { ToastProvider } from '@/contexts/ToastContext';
import { TimerProvider, useTimer } from '@/contexts/TimerContext';

function TimerHarness() {
  const timer = useTimer();
  return (
    <div>
      <div data-testid="phase">{timer.timerState.phase}</div>
      <div data-testid="status">{timer.timerState.status}</div>
      <div data-testid="target-ms">{String(timer.timerState.targetMs)}</div>
      <div data-testid="subject-id">{timer.subjectId ?? ''}</div>
      <div data-testid="chapter-id">{timer.chapterId ?? ''}</div>
      <div data-testid="goal-text">{timer.goalText}</div>
    </div>
  );
}

describe('TimerContext — expired timer hydration & study_sessions metadata preservation', () => {
  beforeEach(() => {
    mockState.insertedSessions = [];
    mockState.upsertedTimerStates = [];
    mockState.rpcMock.mockClear();
  });

  it('auto-completes expired timer_states on mount and preserves subject_id, chapter_id, goal_text & pomodoro_break_ms', async () => {
    const expiredStartIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    mockState.timerRow = {
      user_id: 'student-1',
      mode: 'pomodoro',
      status: 'running',
      phase: 'focus',
      started_at: expiredStartIso,
      paused_at: null,
      accumulated_ms: 0,
      target_ms: 25 * 60 * 1000,
      pomodoro_focus_ms: 25 * 60 * 1000,
      pomodoro_break_ms: 10 * 60 * 1000,
      subject_id: 'subj-qth',
      chapter_id: 'ch-3',
      goal_text: 'Ôn tập chương 3 PESTEL',
      laps: [],
      updated_at: expiredStartIso,
    };

    render(
      <ToastProvider>
        <TimerProvider>
          <TimerHarness />
        </TimerProvider>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(mockState.insertedSessions).toHaveLength(1);
    });

    expect(mockState.insertedSessions[0]).toMatchObject({
      user_id: 'student-1',
      subject_id: 'subj-qth',
      chapter_id: 'ch-3',
      mode: 'pomodoro',
      goal_text: 'Ôn tập chương 3 PESTEL',
      duration_seconds: 1500,
    });

    expect(mockState.rpcMock).toHaveBeenCalledWith('update_study_streak', {
      p_user_id: 'student-1',
      p_minutes: 25,
    });

    await waitFor(() => {
      expect(screen.getByTestId('phase')).toHaveTextContent('break');
      expect(screen.getByTestId('status')).toHaveTextContent('idle');
      expect(screen.getByTestId('target-ms')).toHaveTextContent(String(10 * 60 * 1000));
    });

    expect(screen.getByTestId('subject-id')).toHaveTextContent('subj-qth');
    expect(screen.getByTestId('chapter-id')).toHaveTextContent('ch-3');
    expect(screen.getByTestId('goal-text')).toHaveTextContent('Ôn tập chương 3 PESTEL');

    expect(mockState.upsertedTimerStates.length).toBeGreaterThanOrEqual(1);
    expect(mockState.upsertedTimerStates[mockState.upsertedTimerStates.length - 1]).toMatchObject({
      subject_id: 'subj-qth',
      chapter_id: 'ch-3',
      goal_text: 'Ôn tập chương 3 PESTEL',
      phase: 'break',
      target_ms: 10 * 60 * 1000,
    });
  });
});
