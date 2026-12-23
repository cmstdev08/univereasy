import * as XLSX from 'xlsx';
import { z } from 'zod';
import {
  computeContentHash,
  findDuplicateQuestions,
  type DuplicateMatch,
} from '@/utils/duplicateDetector';
import type {
  CorrectAnswerPayload,
  QuestionDifficulty,
  QuestionOption,
  QuestionStatus,
  QuestionType,
} from '@/types/domain';

export const QUESTION_TYPES: readonly QuestionType[] = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_blank',
  'essay',
  'case_study',
  'image_based',
  'formula_based',
] as const;

const OptionSchema = z.object({
  key: z.string().trim().min(1),
  text: z.string().trim().min(1),
});

export const ImportedQuestionSchema = z.object({
  question_type: z.enum([
    'single_choice',
    'multiple_choice',
    'true_false',
    'fill_blank',
    'essay',
    'case_study',
    'image_based',
    'formula_based',
  ]),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  status: z.enum(['draft', 'pending_ai', 'approved', 'archived']).default('approved'),
  stem: z.string().trim().min(3, 'Nội dung câu hỏi quá ngắn.'),
  options: z.array(OptionSchema).default([]),
  correct_answer: z.record(z.unknown()),
  explanation: z.string().default(''),
  knowledge_points: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  formula_latex: z.string().nullable().optional(),
  case_context: z.string().nullable().optional(),
  media_path: z.string().nullable().optional(),
  chapter_number: z.number().int().positive().nullable().optional(),
});

export type ImportedQuestionRecord = z.infer<typeof ImportedQuestionSchema> & {
  content_hash: string;
  sourceRowIndex?: number;
};

export interface QuestionImportDuplicateWarning {
  rowIndex: number;
  stem: string;
  matches: DuplicateMatch[];
}

export interface QuestionImportRowError {
  rowIndex: number;
  message: string;
}

export interface QuestionImportParseResult {
  items: ImportedQuestionRecord[];
  errors: QuestionImportRowError[];
  duplicates: QuestionImportDuplicateWarning[];
}

export interface ExportableQuestionItem {
  question_type: QuestionType;
  difficulty: QuestionDifficulty;
  status?: QuestionStatus;
  stem: string;
  options: QuestionOption[];
  correct_answer: CorrectAnswerPayload;
  explanation?: string;
  knowledge_points?: string[];
  tags?: string[];
  formula_latex?: string | null;
  case_context?: string | null;
  media_path?: string | null;
  chapter_number?: number | null;
}

function normalizeCanonicalOptions(rawOptions: QuestionOption[]): QuestionOption[] {
  return rawOptions
    .map((opt, idx) => {
      const fallbackKey = String.fromCharCode(65 + idx);
      const cleanKey = (opt.key || fallbackKey).trim().toUpperCase();
      return {
        key: cleanKey,
        text: opt.text.trim(),
      };
    })
    .filter((opt) => opt.key.length > 0 && opt.text.length > 0);
}

function parsePipeOrJsonOptions(raw: unknown): QuestionOption[] {
  if (Array.isArray(raw)) {
    const parsed: QuestionOption[] = [];
    raw.forEach((entry, idx) => {
      if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const text = String(obj.text ?? '').trim();
        const key = String(obj.key ?? String.fromCharCode(65 + idx)).trim().toUpperCase();
        if (text) parsed.push({ key, text });
      } else if (typeof entry === 'string' && entry.trim()) {
        parsed.push({ key: String.fromCharCode(65 + idx), text: entry.trim() });
      }
    });
    return normalizeCanonicalOptions(parsed);
  }

  if (typeof raw !== 'string' || !raw.trim()) {
    return [];
  }

  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed) as unknown;
      return parsePipeOrJsonOptions(arr);
    } catch {
      // Fallback to delimited parsing
    }
  }

  const segments = trimmed
    .split(/\s*\|\s*|\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed: QuestionOption[] = segments.map((seg, idx) => {
    const match = seg.match(/^([A-Za-z0-9]{1,3})[.:)\-]\s*(.+)$/);
    if (match) {
      return {
        key: match[1].toUpperCase(),
        text: match[2].trim(),
      };
    }
    return {
      key: String.fromCharCode(65 + idx),
      text: seg,
    };
  });

  return normalizeCanonicalOptions(parsed);
}

function nonEmptyString(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeAnswerArray(
  questionType: QuestionType,
  arr: unknown[]
): Record<string, unknown> {
  const stringItems = arr.map((v) => String(v).trim()).filter(Boolean);
  switch (questionType) {
    case 'single_choice':
      return {
        type: 'single_choice',
        value: (stringItems[0] ?? 'A').toUpperCase(),
      };
    case 'image_based':
      if (stringItems.length > 1) {
        return {
          type: 'image_based',
          values: stringItems.map((v) => v.toUpperCase()),
        };
      }
      return {
        type: 'image_based',
        value: (stringItems[0] ?? 'A').toUpperCase(),
      };
    case 'multiple_choice':
      return {
        type: 'multiple_choice',
        values: stringItems.map((v) => v.toUpperCase()),
      };
    case 'true_false': {
      const first = arr[0];
      const boolVal =
        typeof first === 'boolean'
          ? first
          : ['true', 'đúng', 'dung', '1', 'yes', 't'].includes(
              String(first ?? '').trim().toLowerCase()
            );
      return { type: 'true_false', value: boolVal };
    }
    case 'fill_blank':
      return { type: 'fill_blank', accepted: stringItems };
    case 'formula_based': {
      const numericCandidate = stringItems.find((p) => /^[-+]?\d+([.,]\d+)?$/.test(p));
      return {
        type: 'formula_based',
        accepted: stringItems,
        numeric_value: numericCandidate ? Number(numericCandidate.replace(',', '.')) : null,
        tolerance: 0.01,
      };
    }
    case 'case_study':
      return { type: 'case_study', accepted: stringItems };
    case 'essay':
      return {
        type: 'essay',
        rubric:
          stringItems.join(' | ') ||
          'Chấm theo từ khóa và lập luận chuẩn kinh tế học.',
        keywords: stringItems,
      };
  }
}

function normalizeCorrectAnswer(
  questionType: QuestionType,
  rawAnswer: unknown
): Record<string, unknown> {
  if (Array.isArray(rawAnswer)) {
    return normalizeAnswerArray(questionType, rawAnswer);
  }

  if (rawAnswer && typeof rawAnswer === 'object') {
    const obj = { ...(rawAnswer as Record<string, unknown>) };
    if (questionType === 'multiple_choice' && Array.isArray(obj.values)) {
      return {
        ...obj,
        type: 'multiple_choice',
        values: obj.values.map((v) => String(v).trim().toUpperCase()).filter(Boolean),
      };
    }
    if (questionType === 'single_choice' && obj.value !== undefined) {
      return {
        ...obj,
        type: 'single_choice',
        value: String(obj.value).trim().toUpperCase(),
      };
    }
    return obj;
  }

  const rawText = String(rawAnswer ?? '').trim();
  if (rawText.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return normalizeCorrectAnswer(questionType, parsed);
      }
    } catch {
      // Fall through to scalar parsing
    }
  }

  if (rawText.startsWith('[')) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      if (Array.isArray(parsed)) {
        return normalizeAnswerArray(questionType, parsed);
      }
    } catch {
      // Fall through to scalar parsing
    }
  }

  switch (questionType) {
    case 'single_choice':
      return { type: 'single_choice', value: rawText.toUpperCase() || 'A' };
    case 'image_based':
      if (rawText.includes(',') || rawText.includes('|')) {
        return {
          type: 'image_based',
          values: rawText
            .split(/[,|]/)
            .map((v) => v.trim().toUpperCase())
            .filter(Boolean),
        };
      }
      return { type: 'image_based', value: rawText.toUpperCase() || 'A' };
    case 'multiple_choice':
      return {
        type: 'multiple_choice',
        values: rawText
          .split(/[,|;]/)
          .map((v) => v.trim().toUpperCase())
          .filter(Boolean),
      };
    case 'true_false': {
      const lower = rawText.toLowerCase();
      const boolVal = ['true', 'đúng', 'dung', '1', 'yes', 't'].includes(lower);
      return { type: 'true_false', value: boolVal };
    }
    case 'fill_blank':
      return {
        type: 'fill_blank',
        accepted: rawText
          .split(/\||;/)
          .map((s) => s.trim())
          .filter(Boolean),
      };
    case 'formula_based': {
      const parts = rawText
        .split(/\||;/)
        .map((s) => s.trim())
        .filter(Boolean);
      const numericCandidate = parts.find((p) => /^[-+]?\d+([.,]\d+)?$/.test(p));
      return {
        type: 'formula_based',
        accepted: parts,
        numeric_value: numericCandidate ? Number(numericCandidate.replace(',', '.')) : null,
        tolerance: 0.01,
      };
    }
    case 'case_study': {
      if (rawText.includes('|') || rawText.length > 4) {
        return {
          type: 'case_study',
          accepted: rawText
            .split(/\||;/)
            .map((s) => s.trim())
            .filter(Boolean),
        };
      }
      return { type: 'case_study', value: rawText.toUpperCase() || 'A' };
    }
    case 'essay': {
      const keywords = rawText
        .split(/\||;/)
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        type: 'essay',
        rubric: rawText || 'Chấm theo từ khóa và lập luận chuẩn kinh tế học.',
        keywords,
      };
    }
  }
}

function parseListField(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed) as unknown;
      if (Array.isArray(arr)) return arr.map((v) => String(v).trim()).filter(Boolean);
    } catch {
      // Fallback
    }
  }
  return trimmed
    .split(/[,|;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeRowToQuestion(
  rawRow: Record<string, unknown>,
  rowIndex: number
): { ok: true; record: ImportedQuestionRecord } | { ok: false; error: QuestionImportRowError } {
  const rawType = (
    nonEmptyString(rawRow.question_type) ??
    nonEmptyString(rawRow.type) ??
    'single_choice'
  ).toLowerCase();

  if (!QUESTION_TYPES.includes(rawType as QuestionType)) {
    return {
      ok: false,
      error: {
        rowIndex,
        message: `Loại câu hỏi "${rawType}" không hợp lệ.`,
      },
    };
  }

  const questionType = rawType as QuestionType;
  const stem = nonEmptyString(rawRow.stem) ?? nonEmptyString(rawRow.question) ?? '';
  const options = parsePipeOrJsonOptions(rawRow.options);

  // Also collect option_a..option_f columns if present in flat spreadsheet rows
  if (options.length === 0) {
    const letters = ['a', 'b', 'c', 'd', 'e', 'f'];
    for (const ch of letters) {
      const val = rawRow[`option_${ch}`] ?? rawRow[`option_${ch.toUpperCase()}`];
      if (typeof val === 'string' && val.trim()) {
        options.push({ key: ch.toUpperCase(), text: val.trim() });
      }
    }
  }

  const rawCorrect = rawRow.correct_answer ?? rawRow.answer ?? '';
  const correctAnswer = normalizeCorrectAnswer(questionType, rawCorrect);

  const chapterRaw = nonEmptyString(rawRow.chapter_number) ?? nonEmptyString(rawRow.chapter);
  const chapterNumber = chapterRaw !== undefined ? Number(chapterRaw) : null;

  const candidate = {
    question_type: questionType,
    difficulty: (nonEmptyString(rawRow.difficulty) ?? 'medium').toLowerCase(),
    status: (nonEmptyString(rawRow.status) ?? 'approved').toLowerCase(),
    stem,
    options,
    correct_answer: correctAnswer,
    explanation: nonEmptyString(rawRow.explanation) ?? '',
    knowledge_points: parseListField(rawRow.knowledge_points),
    tags: parseListField(rawRow.tags),
    formula_latex: nonEmptyString(rawRow.formula_latex) ?? null,
    case_context: nonEmptyString(rawRow.case_context) ?? null,
    media_path: nonEmptyString(rawRow.media_path) ?? null,
    chapter_number:
      chapterNumber !== null && Number.isInteger(chapterNumber) && chapterNumber > 0
        ? chapterNumber
        : null,
  };

  const parsed = ImportedQuestionSchema.safeParse(candidate);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: {
        rowIndex,
        message: issue?.message || 'Dữ liệu dòng không hợp lệ.',
      },
    };
  }

  return {
    ok: true,
    record: {
      ...parsed.data,
      content_hash: computeContentHash(parsed.data.stem, parsed.data.options),
      sourceRowIndex: rowIndex,
    },
  };
}

function finalizeRowsWithDuplicateDetection(
  rows: Record<string, unknown>[],
  existingQuestions: Array<{
    id: string;
    stem: string;
    options?: QuestionOption[];
    content_hash?: string;
  }> = []
): QuestionImportParseResult {
  const items: ImportedQuestionRecord[] = [];
  const errors: QuestionImportRowError[] = [];
  const duplicates: QuestionImportDuplicateWarning[] = [];

  const pool = [...existingQuestions];

  rows.forEach((rawRow, idx) => {
    const rowNumber = idx + 1;
    const res = normalizeRowToQuestion(rawRow, rowNumber);
    if (!res.ok) {
      errors.push(res.error);
      return;
    }

    const matches = findDuplicateQuestions(
      { stem: res.record.stem, options: res.record.options },
      pool,
      0.85
    );
    if (matches.length > 0) {
      duplicates.push({
        rowIndex: rowNumber,
        stem: res.record.stem,
        matches,
      });
    }

    pool.push({
      id: `import-row-${rowNumber}`,
      stem: res.record.stem,
      options: res.record.options,
      content_hash: res.record.content_hash,
    });
    items.push(res.record);
  });

  return { items, errors, duplicates };
}

export function parseQuestionsFromJson(
  jsonText: string,
  existingQuestions: Array<{
    id: string;
    stem: string;
    options?: QuestionOption[];
    content_hash?: string;
  }> = []
): QuestionImportParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText.replace(/^\uFEFF/, ''));
  } catch {
    return {
      items: [],
      errors: [{ rowIndex: 1, message: 'Tệp JSON không đúng cú pháp.' }],
      duplicates: [],
    };
  }

  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).questions)
      ? ((raw as Record<string, unknown>).questions as unknown[])
      : null;

  if (!list) {
    return {
      items: [],
      errors: [{ rowIndex: 1, message: 'JSON phải là mảng câu hỏi hoặc đối tượng có khóa "questions".' }],
      duplicates: [],
    };
  }

  const rows = list.filter(
    (item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item))
  );
  return finalizeRowsWithDuplicateDetection(rows, existingQuestions);
}

export function parseQuestionsFromWorkbook(
  workbook: XLSX.WorkBook,
  existingQuestions: Array<{
    id: string;
    stem: string;
    options?: QuestionOption[];
    content_hash?: string;
  }> = []
): QuestionImportParseResult {
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      items: [],
      errors: [{ rowIndex: 1, message: 'Tệp bảng tính không có trang tính nào.' }],
      duplicates: [],
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });
  return finalizeRowsWithDuplicateDetection(rows, existingQuestions);
}

export function parseQuestionsFromCsv(
  csvText: string,
  existingQuestions: Array<{
    id: string;
    stem: string;
    options?: QuestionOption[];
    content_hash?: string;
  }> = []
): QuestionImportParseResult {
  const cleanCsv = csvText.replace(/^\uFEFF/, '');
  const workbook = XLSX.read(cleanCsv, { type: 'string' });
  return parseQuestionsFromWorkbook(workbook, existingQuestions);
}

export function parseQuestionsFromXlsxBuffer(
  buffer: ArrayBuffer,
  existingQuestions: Array<{
    id: string;
    stem: string;
    options?: QuestionOption[];
    content_hash?: string;
  }> = []
): QuestionImportParseResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  return parseQuestionsFromWorkbook(workbook, existingQuestions);
}

export async function parseQuestionsFromFile(
  file: File,
  existingQuestions: Array<{
    id: string;
    stem: string;
    options?: QuestionOption[];
    content_hash?: string;
  }> = []
): Promise<QuestionImportParseResult> {
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx > 0 ? file.name.slice(dotIdx + 1).toLowerCase() : '';

  if (ext === 'json') {
    const text = await file.text();
    return parseQuestionsFromJson(text, existingQuestions);
  }
  if (ext === 'csv') {
    const text = await file.text();
    return parseQuestionsFromCsv(text, existingQuestions);
  }
  if (ext === 'xlsx') {
    const buffer = await file.arrayBuffer();
    return parseQuestionsFromXlsxBuffer(buffer, existingQuestions);
  }

  return {
    items: [],
    errors: [{ rowIndex: 1, message: `Định dạng .${ext || 'không xác định'} không được hỗ trợ.` }],
    duplicates: [],
  };
}

function toFlatExportRow(item: ExportableQuestionItem): Record<string, string | number> {
  return {
    question_type: item.question_type,
    difficulty: item.difficulty,
    status: item.status ?? 'approved',
    chapter_number: item.chapter_number ?? '',
    stem: item.stem,
    options: JSON.stringify(normalizeCanonicalOptions(item.options ?? [])),
    correct_answer: JSON.stringify(item.correct_answer ?? {}),
    explanation: item.explanation ?? '',
    knowledge_points: (item.knowledge_points ?? []).join(' | '),
    tags: (item.tags ?? []).join(', '),
    formula_latex: item.formula_latex ?? '',
    case_context: item.case_context ?? '',
    media_path: item.media_path ?? '',
  };
}

export function exportQuestionsToJson(items: ExportableQuestionItem[]): string {
  const normalized = items.map((item) => ({
    ...item,
    options: normalizeCanonicalOptions(item.options ?? []),
    status: item.status ?? 'approved',
    explanation: item.explanation ?? '',
    knowledge_points: item.knowledge_points ?? [],
    tags: item.tags ?? [],
  }));
  return JSON.stringify(normalized, null, 2);
}

export function exportQuestionsToCsv(items: ExportableQuestionItem[]): string {
  const rows = items.map(toFlatExportRow);
  const sheet = XLSX.utils.json_to_sheet(rows);
  return XLSX.utils.sheet_to_csv(sheet);
}

export function exportQuestionsToXlsxBuffer(items: ExportableQuestionItem[]): Uint8Array {
  const rows = items.map(toFlatExportRow);
  const sheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Questions');
  const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

export function triggerBlobDownload(
  content: BlobPart,
  fileName: string,
  mimeType: string
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
