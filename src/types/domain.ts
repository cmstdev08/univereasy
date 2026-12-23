import type {
  AnswerDisplayMode,
  Database,
  ExamArea,
  ExamAttemptStatus,
  ExamDifficultyFilter,
  ExamMode,
  MediaKind,
  MediaSourceType,
  NotificationCategory,
  PlannerEventType,
  QuestionDifficulty,
  QuestionStatus,
  QuestionType,
  RepeatMode,
  StudyGoalType,
  StudySessionMode,
  ThemeMode,
  TimerMode,
  TimerPhase,
  TimerStatus,
  UserRole,
} from './database';

export type TableRow<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
export type TableInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];
export type TableUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];

export type Profile = TableRow<'profiles'>;
export type UserSettings = TableRow<'user_settings'>;
export type NotificationItem = TableRow<'notifications'>;
export type AuditLog = TableRow<'audit_logs'>;
export type SecurityEvent = TableRow<'security_events'>;
export type AdminActivityLog = TableRow<'admin_activity_logs'>;
export type Subject = TableRow<'subjects'>;
export type Chapter = TableRow<'chapters'>;
export type GlossaryTerm = TableRow<'glossary_terms'>;
export type Flashcard = TableRow<'flashcards'>;
export type FlashcardReview = TableRow<'flashcard_reviews'>;
export type StudyDocument = TableRow<'study_documents'>;
export type DocumentBookmark = TableRow<'document_bookmarks'>;
export type DocumentNote = TableRow<'document_notes'>;
export type PersonalNote = TableRow<'personal_notes'>;
export type Question = TableRow<'questions'>;
export type QuestionSolution = TableRow<'question_solutions'>;
export type QuestionErrorReport = TableRow<'question_error_reports'>;
export type Exam = TableRow<'exams'>;
export type ExamQuestion = TableRow<'exam_questions'>;
export type ExamAttempt = TableRow<'exam_attempts'>;
export type ExamAnswer = TableRow<'exam_answers'>;
export type StudySession = TableRow<'study_sessions'>;
export type TimerStateRow = TableRow<'timer_states'>;
export type StudyGoal = TableRow<'study_goals'>;
export type PlannerEvent = TableRow<'planner_events'>;
export type StudyStreak = TableRow<'study_streaks'>;
export type AchievementBadge = TableRow<'achievement_badges'>;
export type UserBadge = TableRow<'user_badges'>;
export type MusicTrack = TableRow<'music_tracks'>;
export type MusicPlaylist = TableRow<'music_playlists'>;
export type MusicPlaylistItem = TableRow<'music_playlist_items'>;
export type AmbientSound = TableRow<'ambient_sounds'>;
export type UserMusicPreferences = TableRow<'user_music_preferences'>;

export interface QuestionOption {
  key: string;
  text: string;
}

export interface DocumentChunk {
  page_or_slide: number;
  label: string;
  text: string;
}

export interface ChapterConcept {
  term: string;
  definition: string;
}

export interface ChapterFormula {
  name: string;
  latex: string;
  description?: string;
}

export interface ChapterExample {
  title: string;
  content: string;
}

export interface ChapterExercise {
  question: string;
  hint?: string;
  solution?: string;
}

export type CorrectAnswerPayload =
  | { type?: 'single_choice' | 'image_based' | 'case_study'; value: string }
  | { type?: 'multiple_choice' | 'image_based'; values: string[] }
  | { type?: 'true_false'; value: boolean | 'true' | 'false' }
  | { type?: 'fill_blank' | 'case_study'; accepted: string[] }
  | { type?: 'formula_based'; accepted: string[]; numeric_value?: number | null; tolerance?: number }
  | { type?: 'essay'; rubric: string; keywords?: string[] };

export interface SelectedAnswerPayload {
  value?: string | boolean;
  values?: string[];
}

export interface ExamPaperQuestion {
  id: string;
  question_type: QuestionType;
  difficulty: QuestionDifficulty;
  stem: string;
  options: QuestionOption[];
  media_path: string | null;
  formula_latex: string | null;
  case_context: string | null;
  points: number;
}

export interface ExamPaperResponse {
  attempt: ExamAttempt;
  exam: Exam;
  questions: ExamPaperQuestion[];
  answers: ExamAnswer[];
}

export interface PracticeRevealResponse {
  is_correct: boolean;
  correct_answer: CorrectAnswerPayload;
  explanation: string;
  knowledge_points: string[];
}

export interface AttemptReviewItem {
  question: ExamPaperQuestion;
  answer: ExamAnswer | null;
  correct_answer: CorrectAnswerPayload | null;
  explanation: string | null;
  knowledge_points: string[];
}

export interface AttemptReviewResponse {
  attempt: ExamAttempt;
  exam: Pick<
    Exam,
    'id' | 'subject_id' | 'exam_area' | 'title' | 'passing_score' | 'answer_display_mode' | 'close_at'
  > & {
    shuffle_options?: boolean;
  };
  answers_visible: boolean;
  items: AttemptReviewItem[];
}

export interface TimerLap {
  id: string;
  label: string;
  elapsedMs: number;
  splitMs: number;
  recordedAt: string;
}

export interface AmbientMixEntry {
  volume: number;
  enabled: boolean;
}

export type AmbientMixMap = Record<string, AmbientMixEntry>;

export interface MindmapNode {
  id: string;
  label: string;
  children: MindmapNode[];
}

export type AiAction =
  | 'generate_questions'
  | 'explain_question'
  | 'summarize_chapter'
  | 'generate_flashcards'
  | 'generate_mindmap'
  | 'extract_glossary'
  | 'chat_document'
  | 'study_suggestions';

export interface GlobalSearchResultItem {
  id: string;
  type: 'subject' | 'chapter' | 'question' | 'document' | 'exam' | 'note';
  title: string;
  subtitle?: string;
  path: string;
}

export type {
  UserRole,
  ThemeMode,
  NotificationCategory,
  QuestionType,
  QuestionDifficulty,
  QuestionStatus,
  ExamArea,
  ExamDifficultyFilter,
  AnswerDisplayMode,
  ExamMode,
  ExamAttemptStatus,
  StudySessionMode,
  TimerMode,
  TimerPhase,
  TimerStatus,
  StudyGoalType,
  PlannerEventType,
  MediaSourceType,
  MediaKind,
  RepeatMode,
};
