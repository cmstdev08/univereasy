export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'student' | 'teacher' | 'admin';
export type ThemeMode = 'light' | 'dark' | 'system';
export type NotificationCategory = 'exam' | 'goal' | 'system' | 'ai' | 'admin';
export type SecuritySeverity = 'info' | 'warning' | 'critical';
export type DocumentFileExt = 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'txt' | 'md' | 'png' | 'jpg' | 'jpeg';
export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'essay'
  | 'case_study'
  | 'image_based'
  | 'formula_based';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'draft' | 'pending_ai' | 'approved' | 'archived';
export type ErrorReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';
export type ExamArea = 'tp1' | 'tp2' | 'tp3' | 'final';
export type ExamDifficultyFilter = 'mixed' | 'easy' | 'medium' | 'hard';
export type AnswerDisplayMode = 'after_submit' | 'immediate' | 'after_close';
export type ExamMode = 'practice' | 'exam';
export type ExamAttemptStatus = 'in_progress' | 'submitted' | 'graded' | 'expired';
export type StudySessionMode = 'pomodoro' | 'stopwatch' | 'countdown' | 'free';
export type TimerMode = 'pomodoro' | 'stopwatch' | 'countdown';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type TimerPhase = 'focus' | 'break';
export type StudyGoalType = 'daily' | 'weekly' | 'exam' | 'custom';
export type PlannerEventType = 'study' | 'exam' | 'deadline' | 'review';
export type MediaSourceType = 'storage' | 'direct_url';
export type MediaKind = 'audio' | 'video_audio_only';
export type RepeatMode = 'off' | 'one' | 'all';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          avatar_path: string | null;
          role: UserRole;
          university: string | null;
          major: string | null;
          student_code: string | null;
          is_suspended: boolean;
          mfa_enforced: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          avatar_path?: string | null;
          role?: UserRole;
          university?: string | null;
          major?: string | null;
          student_code?: string | null;
          is_suspended?: boolean;
          mfa_enforced?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          email?: string;
          full_name?: string;
          avatar_path?: string | null;
          role?: UserRole;
          university?: string | null;
          major?: string | null;
          student_code?: string | null;
          is_suspended?: boolean;
          mfa_enforced?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
          user_id: string;
          theme: ThemeMode;
          daily_study_target_minutes: number;
          weekly_study_target_minutes: number;
          pomodoro_focus_min: number;
          pomodoro_break_min: number;
          notifications_enabled: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          theme?: ThemeMode;
          daily_study_target_minutes?: number;
          weekly_study_target_minutes?: number;
          pomodoro_focus_min?: number;
          pomodoro_break_min?: number;
          notifications_enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          theme?: ThemeMode;
          daily_study_target_minutes?: number;
          weekly_study_target_minutes?: number;
          pomodoro_focus_min?: number;
          pomodoro_break_min?: number;
          notifications_enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          body: string;
          category: NotificationCategory;
          link_path: string | null;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          body: string;
          category: NotificationCategory;
          link_path?: string | null;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          title?: string;
          body?: string;
          category?: NotificationCategory;
          link_path?: string | null;
          is_read?: boolean;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          actor_role: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          ip_hash: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          actor_role?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          metadata?: Json;
          ip_hash?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      security_events: {
        Row: {
          id: string;
          user_id: string | null;
          event_type: string;
          severity: SecuritySeverity;
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          event_type: string;
          severity: SecuritySeverity;
          details?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      admin_activity_logs: {
        Row: {
          id: string;
          admin_id: string | null;
          action: string;
          target_table: string | null;
          target_id: string | null;
          before_state: Json | null;
          after_state: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_id?: string | null;
          action: string;
          target_table?: string | null;
          target_id?: string | null;
          before_state?: Json | null;
          after_state?: Json | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      edge_rate_limits: {
        Row: {
          rate_key: string;
          window_start: string;
          request_count: number;
        };
        Insert: {
          rate_key: string;
          window_start: string;
          request_count?: number;
        };
        Update: {
          window_start?: string;
          request_count?: number;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          id: string;
          code: string;
          name: string;
          slug: string;
          category: string;
          credits: number;
          description: string | null;
          icon: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          slug: string;
          category: string;
          credits?: number;
          description?: string | null;
          icon?: string | null;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          name?: string;
          slug?: string;
          category?: string;
          credits?: number;
          description?: string | null;
          icon?: string | null;
          sort_order?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      chapters: {
        Row: {
          id: string;
          subject_id: string;
          chapter_number: number;
          title: string;
          summary: string | null;
          theory_markdown: string | null;
          key_points: Json;
          concepts: Json;
          formulas: Json;
          examples: Json;
          review_questions: Json;
          exercises: Json;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          chapter_number: number;
          title: string;
          summary?: string | null;
          theory_markdown?: string | null;
          key_points?: Json;
          concepts?: Json;
          formulas?: Json;
          examples?: Json;
          review_questions?: Json;
          exercises?: Json;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string;
          chapter_number?: number;
          title?: string;
          summary?: string | null;
          theory_markdown?: string | null;
          key_points?: Json;
          concepts?: Json;
          formulas?: Json;
          examples?: Json;
          review_questions?: Json;
          exercises?: Json;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      glossary_terms: {
        Row: {
          id: string;
          subject_id: string;
          chapter_id: string | null;
          term: string;
          english_term: string | null;
          definition: string;
          formula_latex: string | null;
          example: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          chapter_id?: string | null;
          term: string;
          english_term?: string | null;
          definition: string;
          formula_latex?: string | null;
          example?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string;
          chapter_id?: string | null;
          term?: string;
          english_term?: string | null;
          definition?: string;
          formula_latex?: string | null;
          example?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      flashcards: {
        Row: {
          id: string;
          subject_id: string;
          chapter_id: string | null;
          user_id: string | null;
          front_text: string;
          back_text: string;
          hint: string | null;
          formula_latex: string | null;
          is_public: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          chapter_id?: string | null;
          user_id?: string | null;
          front_text: string;
          back_text: string;
          hint?: string | null;
          formula_latex?: string | null;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string;
          chapter_id?: string | null;
          front_text?: string;
          back_text?: string;
          hint?: string | null;
          formula_latex?: string | null;
          is_public?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      flashcard_reviews: {
        Row: {
          id: string;
          user_id: string;
          flashcard_id: string;
          ease_factor: number;
          interval_days: number;
          repetitions: number;
          last_rating: number | null;
          was_wrong_last: boolean;
          next_review_at: string;
          reviewed_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          flashcard_id: string;
          ease_factor?: number;
          interval_days?: number;
          repetitions?: number;
          last_rating?: number | null;
          was_wrong_last?: boolean;
          next_review_at?: string;
          reviewed_at?: string;
        };
        Update: {
          ease_factor?: number;
          interval_days?: number;
          repetitions?: number;
          last_rating?: number | null;
          was_wrong_last?: boolean;
          next_review_at?: string;
          reviewed_at?: string;
        };
        Relationships: [];
      };
      study_documents: {
        Row: {
          id: string;
          subject_id: string;
          chapter_id: string | null;
          uploaded_by: string;
          title: string;
          description: string | null;
          file_name: string;
          file_ext: DocumentFileExt;
          mime_type: string;
          file_size_bytes: number;
          storage_path: string;
          extracted_text: string | null;
          extracted_chunks: Json;
          is_public: boolean;
          download_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          chapter_id?: string | null;
          uploaded_by: string;
          title: string;
          description?: string | null;
          file_name: string;
          file_ext: DocumentFileExt;
          mime_type: string;
          file_size_bytes: number;
          storage_path: string;
          extracted_text?: string | null;
          extracted_chunks?: Json;
          is_public?: boolean;
          download_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string;
          chapter_id?: string | null;
          title?: string;
          description?: string | null;
          extracted_text?: string | null;
          extracted_chunks?: Json;
          is_public?: boolean;
          download_count?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      document_bookmarks: {
        Row: {
          id: string;
          user_id: string;
          document_id: string;
          page_number: number;
          label: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          document_id: string;
          page_number?: number;
          label?: string | null;
          created_at?: string;
        };
        Update: {
          page_number?: number;
          label?: string | null;
        };
        Relationships: [];
      };
      document_notes: {
        Row: {
          id: string;
          user_id: string;
          document_id: string;
          page_number: number | null;
          content: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          document_id: string;
          page_number?: number | null;
          content: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          page_number?: number | null;
          content?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      personal_notes: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string | null;
          chapter_id: string | null;
          linked_question_id: string | null;
          title: string;
          content_markdown: string;
          formulas: Json;
          attachment_paths: string[];
          is_important: boolean;
          is_wrong_question_note: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          subject_id?: string | null;
          chapter_id?: string | null;
          linked_question_id?: string | null;
          title: string;
          content_markdown?: string;
          formulas?: Json;
          attachment_paths?: string[];
          is_important?: boolean;
          is_wrong_question_note?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string | null;
          chapter_id?: string | null;
          linked_question_id?: string | null;
          title?: string;
          content_markdown?: string;
          formulas?: Json;
          attachment_paths?: string[];
          is_important?: boolean;
          is_wrong_question_note?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      questions: {
        Row: {
          id: string;
          subject_id: string;
          chapter_id: string | null;
          source_document_id: string | null;
          question_type: QuestionType;
          difficulty: QuestionDifficulty;
          status: QuestionStatus;
          stem: string;
          options: Json;
          media_path: string | null;
          formula_latex: string | null;
          case_context: string | null;
          tags: string[];
          content_hash: string;
          created_by: string | null;
          approved_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          chapter_id?: string | null;
          source_document_id?: string | null;
          question_type: QuestionType;
          difficulty?: QuestionDifficulty;
          status?: QuestionStatus;
          stem: string;
          options?: Json;
          media_path?: string | null;
          formula_latex?: string | null;
          case_context?: string | null;
          tags?: string[];
          content_hash: string;
          created_by?: string | null;
          approved_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string;
          chapter_id?: string | null;
          source_document_id?: string | null;
          question_type?: QuestionType;
          difficulty?: QuestionDifficulty;
          status?: QuestionStatus;
          stem?: string;
          options?: Json;
          media_path?: string | null;
          formula_latex?: string | null;
          case_context?: string | null;
          tags?: string[];
          content_hash?: string;
          approved_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      question_solutions: {
        Row: {
          question_id: string;
          correct_answer: Json;
          explanation: string;
          knowledge_points: string[];
          updated_at: string;
        };
        Insert: {
          question_id: string;
          correct_answer: Json;
          explanation?: string;
          knowledge_points?: string[];
          updated_at?: string;
        };
        Update: {
          correct_answer?: Json;
          explanation?: string;
          knowledge_points?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      question_favorites: {
        Row: {
          user_id: string;
          question_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          question_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      question_bookmarks: {
        Row: {
          user_id: string;
          question_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          question_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      question_error_reports: {
        Row: {
          id: string;
          question_id: string;
          reporter_id: string;
          reason: string;
          status: ErrorReportStatus;
          admin_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          question_id: string;
          reporter_id: string;
          reason: string;
          status?: ErrorReportStatus;
          admin_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: ErrorReportStatus;
          admin_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      exams: {
        Row: {
          id: string;
          subject_id: string;
          exam_area: ExamArea;
          title: string;
          description: string | null;
          chapter_ids: string[];
          question_count: number;
          duration_minutes: number;
          passing_score: number;
          difficulty: ExamDifficultyFilter;
          shuffle_questions: boolean;
          shuffle_options: boolean;
          max_attempts: number | null;
          answer_display_mode: AnswerDisplayMode;
          exam_mode: ExamMode;
          auto_submit_on_timeout: boolean;
          open_at: string | null;
          close_at: string | null;
          is_published: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          subject_id: string;
          exam_area: ExamArea;
          title: string;
          description?: string | null;
          chapter_ids?: string[];
          question_count: number;
          duration_minutes: number;
          passing_score?: number;
          difficulty?: ExamDifficultyFilter;
          shuffle_questions?: boolean;
          shuffle_options?: boolean;
          max_attempts?: number | null;
          answer_display_mode?: AnswerDisplayMode;
          exam_mode?: ExamMode;
          auto_submit_on_timeout?: boolean;
          open_at?: string | null;
          close_at?: string | null;
          is_published?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string;
          exam_area?: ExamArea;
          title?: string;
          description?: string | null;
          chapter_ids?: string[];
          question_count?: number;
          duration_minutes?: number;
          passing_score?: number;
          difficulty?: ExamDifficultyFilter;
          shuffle_questions?: boolean;
          shuffle_options?: boolean;
          max_attempts?: number | null;
          answer_display_mode?: AnswerDisplayMode;
          exam_mode?: ExamMode;
          auto_submit_on_timeout?: boolean;
          open_at?: string | null;
          close_at?: string | null;
          is_published?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      exam_questions: {
        Row: {
          id: string;
          exam_id: string;
          question_id: string;
          order_index: number;
          points: number;
        };
        Insert: {
          id?: string;
          exam_id: string;
          question_id: string;
          order_index: number;
          points?: number;
        };
        Update: {
          order_index?: number;
          points?: number;
        };
        Relationships: [];
      };
      exam_attempts: {
        Row: {
          id: string;
          exam_id: string;
          user_id: string;
          mode: ExamMode;
          status: ExamAttemptStatus;
          question_order: string[];
          started_at: string;
          expires_at: string | null;
          submitted_at: string | null;
          graded_at: string | null;
          score: number | null;
          max_score: number;
          correct_count: number;
          total_questions: number;
          passed: boolean | null;
          is_graded: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          exam_id: string;
          user_id: string;
          mode: ExamMode;
          status?: ExamAttemptStatus;
          question_order?: string[];
          started_at?: string;
          expires_at?: string | null;
          submitted_at?: string | null;
          graded_at?: string | null;
          score?: number | null;
          max_score?: number;
          correct_count?: number;
          total_questions?: number;
          passed?: boolean | null;
          is_graded?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: ExamAttemptStatus;
          submitted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      exam_answers: {
        Row: {
          id: string;
          attempt_id: string;
          question_id: string;
          selected_answer: Json | null;
          text_answer: string | null;
          is_flagged: boolean;
          is_correct: boolean | null;
          points_awarded: number;
          answered_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          question_id: string;
          selected_answer?: Json | null;
          text_answer?: string | null;
          is_flagged?: boolean;
          is_correct?: boolean | null;
          points_awarded?: number;
          answered_at?: string;
          updated_at?: string;
        };
        Update: {
          selected_answer?: Json | null;
          text_answer?: string | null;
          is_flagged?: boolean;
          answered_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      study_sessions: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string | null;
          chapter_id: string | null;
          mode: StudySessionMode;
          goal_text: string | null;
          post_session_note: string | null;
          started_at: string;
          ended_at: string | null;
          duration_seconds: number;
          laps: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          subject_id?: string | null;
          chapter_id?: string | null;
          mode: StudySessionMode;
          goal_text?: string | null;
          post_session_note?: string | null;
          started_at: string;
          ended_at?: string | null;
          duration_seconds?: number;
          laps?: Json;
          created_at?: string;
        };
        Update: {
          subject_id?: string | null;
          chapter_id?: string | null;
          goal_text?: string | null;
          post_session_note?: string | null;
          ended_at?: string | null;
          duration_seconds?: number;
          laps?: Json;
        };
        Relationships: [];
      };
      timer_states: {
        Row: {
          user_id: string;
          mode: TimerMode;
          status: TimerStatus;
          phase: TimerPhase;
          started_at: string | null;
          paused_at: string | null;
          accumulated_ms: number;
          target_ms: number;
          pomodoro_focus_ms: number;
          pomodoro_break_ms: number;
          subject_id: string | null;
          chapter_id: string | null;
          goal_text: string | null;
          laps: Json;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          mode?: TimerMode;
          status?: TimerStatus;
          phase?: TimerPhase;
          started_at?: string | null;
          paused_at?: string | null;
          accumulated_ms?: number;
          target_ms?: number;
          pomodoro_focus_ms?: number;
          pomodoro_break_ms?: number;
          subject_id?: string | null;
          chapter_id?: string | null;
          goal_text?: string | null;
          laps?: Json;
          updated_at?: string;
        };
        Update: {
          mode?: TimerMode;
          status?: TimerStatus;
          phase?: TimerPhase;
          started_at?: string | null;
          paused_at?: string | null;
          accumulated_ms?: number;
          target_ms?: number;
          pomodoro_focus_ms?: number;
          pomodoro_break_ms?: number;
          subject_id?: string | null;
          chapter_id?: string | null;
          goal_text?: string | null;
          laps?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      study_goals: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string | null;
          title: string;
          goal_type: StudyGoalType;
          target_value: number;
          current_value: number;
          unit: string;
          due_date: string | null;
          is_completed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          subject_id?: string | null;
          title: string;
          goal_type: StudyGoalType;
          target_value: number;
          current_value?: number;
          unit?: string;
          due_date?: string | null;
          is_completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string | null;
          title?: string;
          goal_type?: StudyGoalType;
          target_value?: number;
          current_value?: number;
          unit?: string;
          due_date?: string | null;
          is_completed?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      planner_events: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string | null;
          exam_id: string | null;
          title: string;
          event_type: PlannerEventType;
          start_at: string;
          end_at: string | null;
          description: string | null;
          is_completed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          subject_id?: string | null;
          exam_id?: string | null;
          title: string;
          event_type: PlannerEventType;
          start_at: string;
          end_at?: string | null;
          description?: string | null;
          is_completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          subject_id?: string | null;
          exam_id?: string | null;
          title?: string;
          event_type?: PlannerEventType;
          start_at?: string;
          end_at?: string | null;
          description?: string | null;
          is_completed?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      study_streaks: {
        Row: {
          user_id: string;
          current_streak: number;
          longest_streak: number;
          last_study_date: string | null;
          total_study_minutes: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          current_streak?: number;
          longest_streak?: number;
          last_study_date?: string | null;
          total_study_minutes?: number;
          updated_at?: string;
        };
        Update: {
          current_streak?: number;
          longest_streak?: number;
          last_study_date?: string | null;
          total_study_minutes?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      achievement_badges: {
        Row: {
          id: string;
          code: string;
          name: string;
          description: string;
          icon: string;
          criteria_type: string;
          criteria_value: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          description: string;
          icon: string;
          criteria_type: string;
          criteria_value: number;
          created_at?: string;
        };
        Update: {
          name?: string;
          description?: string;
          icon?: string;
          criteria_type?: string;
          criteria_value?: number;
        };
        Relationships: [];
      };
      user_badges: {
        Row: {
          id: string;
          user_id: string;
          badge_id: string;
          earned_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          badge_id: string;
          earned_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      music_tracks: {
        Row: {
          id: string;
          title: string;
          artist: string | null;
          genre: string;
          source_type: MediaSourceType;
          storage_path: string | null;
          direct_url: string | null;
          cover_path: string | null;
          media_kind: MediaKind;
          audio_only: boolean;
          mime_type: string | null;
          duration_seconds: number | null;
          is_active: boolean;
          uploaded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          artist?: string | null;
          genre?: string;
          source_type: MediaSourceType;
          storage_path?: string | null;
          direct_url?: string | null;
          cover_path?: string | null;
          media_kind?: MediaKind;
          audio_only?: boolean;
          mime_type?: string | null;
          duration_seconds?: number | null;
          is_active?: boolean;
          uploaded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          artist?: string | null;
          genre?: string;
          source_type?: MediaSourceType;
          storage_path?: string | null;
          direct_url?: string | null;
          cover_path?: string | null;
          media_kind?: MediaKind;
          audio_only?: boolean;
          mime_type?: string | null;
          duration_seconds?: number | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      music_playlists: {
        Row: {
          id: string;
          user_id: string | null;
          name: string;
          description: string | null;
          is_public: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          name: string;
          description?: string | null;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          is_public?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      music_playlist_items: {
        Row: {
          id: string;
          playlist_id: string;
          track_id: string;
          position: number;
        };
        Insert: {
          id?: string;
          playlist_id: string;
          track_id: string;
          position?: number;
        };
        Update: {
          position?: number;
        };
        Relationships: [];
      };
      ambient_sounds: {
        Row: {
          id: string;
          name: string;
          category: string;
          source_type: MediaSourceType;
          storage_path: string | null;
          direct_url: string | null;
          icon: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          category: string;
          source_type: MediaSourceType;
          storage_path?: string | null;
          direct_url?: string | null;
          icon?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          category?: string;
          source_type?: MediaSourceType;
          storage_path?: string | null;
          direct_url?: string | null;
          icon?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_music_preferences: {
        Row: {
          user_id: string;
          current_track_id: string | null;
          current_playlist_id: string | null;
          volume: number;
          is_muted: boolean;
          shuffle_enabled: boolean;
          repeat_mode: RepeatMode;
          position_seconds: number;
          ambient_mix: Json;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          current_track_id?: string | null;
          current_playlist_id?: string | null;
          volume?: number;
          is_muted?: boolean;
          shuffle_enabled?: boolean;
          repeat_mode?: RepeatMode;
          position_seconds?: number;
          ambient_mix?: Json;
          updated_at?: string;
        };
        Update: {
          current_track_id?: string | null;
          current_playlist_id?: string | null;
          volume?: number;
          is_muted?: boolean;
          shuffle_enabled?: boolean;
          repeat_mode?: RepeatMode;
          position_seconds?: number;
          ambient_mix?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      start_exam_attempt: {
        Args: {
          p_exam_id: string;
          p_mode?: string;
        };
        Returns: Database['public']['Tables']['exam_attempts']['Row'];
      };
      get_exam_paper: {
        Args: {
          p_attempt_id: string;
        };
        Returns: Json;
      };
      reveal_practice_answer: {
        Args: {
          p_attempt_id: string;
          p_question_id: string;
          p_selected_answer?: Json | null;
          p_text_answer?: string | null;
        };
        Returns: Json;
      };
      grade_exam_attempt: {
        Args: {
          p_attempt_id: string;
          p_caller_id?: string | null;
        };
        Returns: Json;
      };
      get_attempt_review: {
        Args: {
          p_attempt_id: string;
        };
        Returns: Json;
      };
      get_question_study_solution: {
        Args: {
          p_question_id: string;
        };
        Returns: Json;
      };
      update_study_streak: {
        Args: {
          p_user_id: string;
          p_minutes: number;
        };
        Returns: Database['public']['Tables']['study_streaks']['Row'];
      };
      global_search: {
        Args: {
          p_query: string;
          p_limit?: number;
        };
        Returns: Array<{
          entity_type: string;
          entity_id: string;
          title: string;
          subtitle: string;
          path: string;
        }>;
      };
      check_rate_limit: {
        Args: {
          p_rate_key: string;
          p_max_requests: number;
          p_window_seconds: number;
        };
        Returns: Json;
      };
      log_audit_event: {
        Args: {
          p_actor_id: string | null;
          p_actor_role: string | null;
          p_action: string;
          p_entity_type: string;
          p_entity_id?: string | null;
          p_metadata?: Json;
          p_target_table?: string | null;
          p_before_state?: Json | null;
          p_after_state?: Json | null;
          p_ip_hash?: string | null;
        };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
