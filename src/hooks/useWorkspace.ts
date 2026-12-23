import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  createPlannerEvent,
  createStudyGoal,
  deletePlannerEvent,
  deleteStudyGoal,
  getStudyAnalyticsSummary,
  getStudyStreak,
  getUserSettings,
  globalSearch,
  listAchievementBadges,
  listNotifications,
  listPlannerEvents,
  listStudyGoals,
  listStudySessions,
  listUserBadges,
  logManualStudySession,
  markAllNotificationsRead,
  markNotificationRead,
  updateOwnProfile,
  updatePlannerEvent,
  updateStudyGoal,
  uploadUserAvatar,
  upsertUserSettings,
} from '@/services/workspaceService';
import type { TableInsert, TableUpdate } from '@/types/domain';

export const workspaceKeys = {
  all: ['workspace'] as const,
  settings: (userId: string) => ['workspace', 'settings', userId] as const,
  sessions: (userId: string) => ['workspace', 'sessions', userId] as const,
  goals: (userId: string) => ['workspace', 'goals', userId] as const,
  planner: (userId: string) => ['workspace', 'planner', userId] as const,
  streak: (userId: string) => ['workspace', 'streak', userId] as const,
  badges: ['workspace', 'badges'] as const,
  userBadges: (userId: string) => ['workspace', 'user-badges', userId] as const,
  notifications: (userId: string) => ['workspace', 'notifications', userId] as const,
  analytics: (userId: string, days: number) =>
    ['workspace', 'analytics', userId, days] as const,
  search: (query: string) => ['workspace', 'global-search', query] as const,
};

export function useUserSettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.settings(user?.id ?? ''),
    queryFn: () => getUserSettings(user!.id),
    enabled: Boolean(user?.id),
  });
}

export function useStudySessions(limit = 50) {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.sessions(user?.id ?? ''),
    queryFn: () => listStudySessions(user!.id, limit),
    enabled: Boolean(user?.id),
  });
}

export function useStudyGoals() {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.goals(user?.id ?? ''),
    queryFn: () => listStudyGoals(user!.id),
    enabled: Boolean(user?.id),
  });
}

export function usePlannerEvents() {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.planner(user?.id ?? ''),
    queryFn: () => listPlannerEvents(user!.id),
    enabled: Boolean(user?.id),
  });
}

export function useStudyStreak() {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.streak(user?.id ?? ''),
    queryFn: () => getStudyStreak(user!.id),
    enabled: Boolean(user?.id),
  });
}

export function useAchievementBadges() {
  return useQuery({
    queryKey: workspaceKeys.badges,
    queryFn: () => listAchievementBadges(),
  });
}

export function useUserBadges() {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.userBadges(user?.id ?? ''),
    queryFn: () => listUserBadges(user!.id),
    enabled: Boolean(user?.id),
  });
}

export function useNotifications(limit = 30) {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.notifications(user?.id ?? ''),
    queryFn: () => listNotifications(user!.id, limit),
    enabled: Boolean(user?.id),
  });
}

export function useStudyAnalytics(days = 14) {
  const { user } = useAuth();
  return useQuery({
    queryKey: workspaceKeys.analytics(user?.id ?? '', days),
    queryFn: () => getStudyAnalyticsSummary(user!.id, days),
    enabled: Boolean(user?.id),
  });
}

export function useGlobalSearch(query: string, limit = 20) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: workspaceKeys.search(trimmed),
    queryFn: () => globalSearch(trimmed, limit),
    enabled: trimmed.length >= 2,
    staleTime: 30_000,
  });
}

export function useWorkspaceMutations() {
  const qc = useQueryClient();
  const { user, refreshProfile } = useAuth();

  const updateProfile = useMutation({
    mutationFn: (
      payload: Pick<
        TableUpdate<'profiles'>,
        'full_name' | 'university' | 'major' | 'student_code' | 'avatar_path'
      >
    ) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return updateOwnProfile(user.id, payload);
    },
    onSuccess: async () => {
      await refreshProfile();
    },
  });

  const uploadAvatar = useMutation({
    mutationFn: (file: File) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return uploadUserAvatar(user.id, file);
    },
    onSuccess: async () => {
      await refreshProfile();
    },
  });

  const saveSettings = useMutation({
    mutationFn: (payload: TableUpdate<'user_settings'>) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return upsertUserSettings(user.id, payload);
    },
    onSuccess: () => {
      if (user) {
        void qc.invalidateQueries({ queryKey: workspaceKeys.settings(user.id) });
      }
    },
  });

  const logSession = useMutation({
    mutationFn: (payload: Omit<TableInsert<'study_sessions'>, 'user_id'>) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return logManualStudySession({ ...payload, user_id: user.id });
    },
    onSuccess: () => {
      if (user) {
        void qc.invalidateQueries({ queryKey: workspaceKeys.sessions(user.id) });
        void qc.invalidateQueries({ queryKey: workspaceKeys.streak(user.id) });
        void qc.invalidateQueries({ queryKey: workspaceKeys.userBadges(user.id) });
      }
    },
  });

  const createGoal = useMutation({
    mutationFn: (payload: Omit<TableInsert<'study_goals'>, 'user_id'>) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return createStudyGoal({ ...payload, user_id: user.id });
    },
    onSuccess: () => {
      if (user) void qc.invalidateQueries({ queryKey: workspaceKeys.goals(user.id) });
    },
  });

  const editGoal = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'study_goals'> }) =>
      updateStudyGoal(id, payload),
    onSuccess: () => {
      if (user) void qc.invalidateQueries({ queryKey: workspaceKeys.goals(user.id) });
    },
  });

  const removeGoal = useMutation({
    mutationFn: (goalId: string) => deleteStudyGoal(goalId),
    onSuccess: () => {
      if (user) void qc.invalidateQueries({ queryKey: workspaceKeys.goals(user.id) });
    },
  });

  const createEvent = useMutation({
    mutationFn: (payload: Omit<TableInsert<'planner_events'>, 'user_id'>) => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return createPlannerEvent({ ...payload, user_id: user.id });
    },
    onSuccess: () => {
      if (user) void qc.invalidateQueries({ queryKey: workspaceKeys.planner(user.id) });
    },
  });

  const editEvent = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TableUpdate<'planner_events'> }) =>
      updatePlannerEvent(id, payload),
    onSuccess: () => {
      if (user) void qc.invalidateQueries({ queryKey: workspaceKeys.planner(user.id) });
    },
  });

  const removeEvent = useMutation({
    mutationFn: (eventId: string) => deletePlannerEvent(eventId),
    onSuccess: () => {
      if (user) void qc.invalidateQueries({ queryKey: workspaceKeys.planner(user.id) });
    },
  });

  const markRead = useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(notificationId),
    onSuccess: () => {
      if (user) {
        void qc.invalidateQueries({ queryKey: workspaceKeys.notifications(user.id) });
      }
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => {
      if (!user) throw new Error('Vui lòng đăng nhập.');
      return markAllNotificationsRead(user.id);
    },
    onSuccess: () => {
      if (user) {
        void qc.invalidateQueries({ queryKey: workspaceKeys.notifications(user.id) });
      }
    },
  });

  return {
    updateProfile,
    uploadAvatar,
    saveSettings,
    logSession,
    createGoal,
    editGoal,
    removeGoal,
    createEvent,
    editEvent,
    removeEvent,
    markRead,
    markAllRead,
  };
}
