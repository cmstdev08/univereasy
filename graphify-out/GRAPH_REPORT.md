# Graph Report - webhoctapdaihoc  (2026-12-23)

## Corpus Check
- 49 files · ~28,912 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: .example 1, (none) 1)

## Summary
- 353 nodes · 568 edges · 27 communities (24 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `686eccc7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- domain.ts
- package.json
- MusicContext.tsx
- fileValidator.ts
- AuthContext.tsx
- TimerContext.tsx
- devDependencies
- compilerOptions
- database.ts
- Button.tsx
- react
- mediaValidator.ts
- @vitejs/plugin-react
- MarkdownRenderer.tsx
- duplicateDetector.ts
- ConfirmDialog.tsx
- scripts
- Card.tsx
- Badge.tsx
- Skeleton.tsx
- tailwindcss
- LoadingSpinner.tsx
- Select.tsx
- vercel.json
- QuestionDifficulty
- react-router-dom@^6.28.0

## God Nodes (most connected - your core abstractions)
1. `react` - 19 edges
2. `compilerOptions` - 18 edges
3. `TimerProvider()` - 13 edges
4. `lucide-react` - 10 edges
5. `Button` - 7 edges
6. `useToast()` - 7 edges
7. `TimerMathState` - 7 edges
8. `computeElapsedMs()` - 7 edges
9. `scripts` - 6 edges
10. `TimerMode` - 6 edges

## Surprising Connections (you probably didn't know these)
- `ConfirmDialog()` --calls--> `Button`  [EXTRACTED]
  src/components/ui/ConfirmDialog.tsx → src/components/ui/Button.tsx
- `ErrorState()` --calls--> `Button`  [EXTRACTED]
  src/components/ui/ErrorState.tsx → src/components/ui/Button.tsx
- `Pagination()` --calls--> `Button`  [EXTRACTED]
  src/components/ui/Pagination.tsx → src/components/ui/Button.tsx
- `ToastContainer()` --calls--> `useToast()`  [EXTRACTED]
  src/components/ui/ToastContainer.tsx → src/contexts/ToastContext.tsx
- `TimerProvider()` --calls--> `useAuth()`  [EXTRACTED]
  src/contexts/TimerContext.tsx → src/contexts/AuthContext.tsx

## Import Cycles
- None detected.

## Communities (27 total, 3 thin omitted)

### Community 0 - "domain.ts"
Cohesion: 0.04
Nodes (47): AchievementBadge, AdminActivityLog, AiAction, AmbientMixEntry, AttemptReviewItem, AttemptReviewResponse, AuditLog, Chapter (+39 more)

### Community 1 - "package.json"
Cohesion: 0.09
Nodes (32): dependencies, @hookform/resolvers@^3.9.1, jszip@^3.10.1, katex@^0.16.11, mammoth@^1.8.0, pdfjs-dist@^4.8.69, react@^18.3.1, react-dom@^18.3.1 (+24 more)

### Community 2 - "MusicContext.tsx"
Cohesion: 0.11
Nodes (20): ToastContainer(), VARIANT_STYLES, useAuth(), MusicContext, MusicContextValue, MusicProvider(), parseAmbientMix(), SignedUrlEntry (+12 more)

### Community 3 - "fileValidator.ts"
Cohesion: 0.09
Nodes (15): CATEGORY_RULES, CategoryRule, EXPECTED_MIMES, FileValidationResult, isLikelyUtf8Text(), matchesPrefix(), readLeadingBytes(), UploadCategory (+7 more)

### Community 4 - "AuthContext.tsx"
Cohesion: 0.14
Nodes (19): @supabase/supabase-js@^2.46.1, @supabase/supabase-js, AssuranceLevel, AuthContext, AuthContextValue, AuthProvider(), MfaEnrollmentResult, SignUpParams (+11 more)

### Community 5 - "TimerContext.tsx"
Cohesion: 0.24
Nodes (19): parseLaps(), TimerContext, TimerContextValue, TimerProvider(), TimerMode, TimerPhase, TimerStatus, TimerLap (+11 more)

### Community 6 - "devDependencies"
Cohesion: 0.10
Nodes (21): devDependencies, autoprefixer@^10.4.20, jsdom@^25.0.1, postcss@^8.4.49, @testing-library/jest-dom@^6.6.3, @testing-library/react@^16.0.1, @testing-library/user-event@^14.5.2, @types/katex@^0.16.7 (+13 more)

### Community 7 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, baseUrl, isolatedModules, jsx, lib, module, moduleResolution (+11 more)

### Community 8 - "database.ts"
Cohesion: 0.12
Nodes (15): AnswerDisplayMode, DocumentFileExt, ErrorReportStatus, ExamArea, ExamAttemptStatus, ExamDifficultyFilter, ExamMode, MediaSourceType (+7 more)

### Community 9 - "Button.tsx"
Cohesion: 0.19
Nodes (12): lucide-react@^0.460.0, lucide-react, Button, ButtonProps, ButtonSize, ButtonVariant, SIZE_CLASSES, VARIANT_CLASSES (+4 more)

### Community 10 - "react"
Cohesion: 0.16
Nodes (8): react, EmptyStateProps, Input, InputProps, TabItem, TabsProps, Textarea, TextareaProps

### Community 11 - "mediaValidator.ts"
Cohesion: 0.24
Nodes (11): MediaKind, AUDIO_EXTENSIONS, classifyMediaUrl(), EXTERNAL_PLATFORM_HOSTS, extractExtensionHint(), matchExternalPlatform(), MediaClassification, MediaProbeResult (+3 more)

### Community 12 - "@vitejs/plugin-react"
Cohesion: 0.25
Nodes (6): vite@^5.4.11, @vitejs/plugin-react@^4.3.4, vitest@^2.1.5, vite, @vitejs/plugin-react, vitest

### Community 13 - "MarkdownRenderer.tsx"
Cohesion: 0.36
Nodes (6): MarkdownRenderer(), MarkdownRendererProps, Segment, splitContentWithMath(), MathRenderer(), MathRendererProps

### Community 14 - "duplicateDetector.ts"
Cohesion: 0.46
Nodes (7): QuestionOption, computeContentHash(), computeTextSimilarity(), DuplicateMatch, findDuplicateQuestions(), levenshteinDistance(), normalizeQuestionText()

### Community 15 - "ConfirmDialog.tsx"
Cohesion: 0.38
Nodes (5): ConfirmDialog(), ConfirmDialogProps, Modal(), ModalProps, SIZE_MAP

### Community 16 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, preview, test, typecheck

### Community 17 - "Card.tsx"
Cohesion: 0.33
Nodes (3): CardHeaderProps, CardProps, PADDING_MAP

### Community 18 - "Badge.tsx"
Cohesion: 0.40
Nodes (3): BADGE_CLASSES, BadgeProps, BadgeVariant

### Community 19 - "Skeleton.tsx"
Cohesion: 0.60
Nodes (4): CardSkeleton(), Skeleton(), SkeletonProps, TableSkeleton()

### Community 20 - "tailwindcss"
Cohesion: 0.50
Nodes (3): tailwindcss@^3.4.15, tailwindcss, config

### Community 22 - "Select.tsx"
Cohesion: 0.50
Nodes (3): Select, SelectOption, SelectProps

### Community 23 - "vercel.json"
Cohesion: 0.50
Nodes (3): headers, rewrites, $schema

### Community 24 - "QuestionDifficulty"
Cohesion: 0.67
Nodes (3): QuestionDifficulty, QuestionType, ExamPaperQuestion

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `package.json`, `MusicContext.tsx`, `AuthContext.tsx`, `TimerContext.tsx`, `Button.tsx`, `MarkdownRenderer.tsx`, `ConfirmDialog.tsx`, `Card.tsx`, `Badge.tsx`, `Select.tsx`?**
  _High betweenness centrality (0.433) - this node is a cross-community bridge._
- **Should `domain.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.041666666666666664 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `package.json` to `AuthContext.tsx`, `Button.tsx`, `react-router-dom@^6.28.0`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08522727272727272 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Button.tsx` to `package.json`, `MusicContext.tsx`, `react`, `ConfirmDialog.tsx`, `LoadingSpinner.tsx`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `MusicContext.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11384615384615385 - nodes in this community are weakly interconnected._
- **Should `fileValidator.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09230769230769231 - nodes in this community are weakly interconnected._