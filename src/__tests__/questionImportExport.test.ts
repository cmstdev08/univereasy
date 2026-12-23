import { describe, expect, it } from 'vitest';
import {
  exportQuestionsToCsv,
  exportQuestionsToJson,
  exportQuestionsToXlsxBuffer,
  parseQuestionsFromCsv,
  parseQuestionsFromFile,
  parseQuestionsFromJson,
  parseQuestionsFromXlsxBuffer,
  type ExportableQuestionItem,
} from '@/services/questionImportExport';

const SAMPLE_QUESTIONS: ExportableQuestionItem[] = [
  {
    question_type: 'single_choice',
    difficulty: 'easy',
    status: 'approved',
    chapter_number: 1,
    stem: 'Chức năng đầu tiên trong quy trình quản trị là gì?',
    options: [
      { key: 'A', text: 'Hoạch định' },
      { key: 'B', text: 'Kiểm soát' },
    ],
    correct_answer: { type: 'single_choice', value: 'A' },
    explanation: 'Hoạch định là nền tảng cho các chức năng còn lại.',
    knowledge_points: ['Chức năng quản trị'],
    tags: ['chuong-1', 'co-ban'],
  },
  {
    question_type: 'multiple_choice',
    difficulty: 'medium',
    status: 'approved',
    chapter_number: 2,
    stem: 'Những yếu tố nào thuộc mô hình PESTEL?',
    options: [
      { key: 'A', text: 'Chính trị (Political)' },
      { key: 'B', text: 'Kinh tế (Economic)' },
      { key: 'C', text: 'Nội bộ phòng ban' },
    ],
    correct_answer: { type: 'multiple_choice', values: ['A', 'B'] },
    explanation: 'PESTEL phân tích môi trường vĩ mô.',
    knowledge_points: ['PESTEL'],
    tags: ['moi-truong'],
  },
  {
    question_type: 'true_false',
    difficulty: 'easy',
    status: 'approved',
    chapter_number: 3,
    stem: 'Đường cầu thông thường có độ dốc âm.',
    options: [
      { key: 'A', text: 'Đúng' },
      { key: 'B', text: 'Sai' },
    ],
    correct_answer: { type: 'true_false', value: true },
    explanation: 'Theo luật cầu, giá tăng thì lượng cầu giảm.',
    knowledge_points: ['Luật cầu'],
    tags: ['vi-mo'],
  },
  {
    question_type: 'fill_blank',
    difficulty: 'medium',
    status: 'approved',
    chapter_number: 4,
    stem: 'Điểm hòa vốn là mức sản lượng tại đó tổng doanh thu bằng ____.',
    options: [],
    correct_answer: { type: 'fill_blank', accepted: ['tổng chi phí', 'TC'] },
    explanation: 'TR = TC tại điểm hòa vốn.',
    knowledge_points: ['Hòa vốn'],
    tags: ['tcdn'],
  },
  {
    question_type: 'essay',
    difficulty: 'hard',
    status: 'approved',
    chapter_number: 5,
    stem: 'Phân tích vai trò của kiểm soát phản hồi trong doanh nghiệp.',
    options: [],
    correct_answer: {
      type: 'essay',
      rubric: 'Nêu khái niệm, ưu nhược điểm và ví dụ.',
      keywords: ['phản hồi', 'sai lệch', 'điều chỉnh'],
    },
    explanation: 'Kiểm soát phản hồi thực hiện sau khi hoạt động kết thúc.',
    knowledge_points: ['Kiểm soát'],
    tags: ['tu-luan'],
  },
  {
    question_type: 'case_study',
    difficulty: 'hard',
    status: 'approved',
    chapter_number: 6,
    stem: 'Công ty X nên chọn chiến lược nào để mở rộng thị phần?',
    case_context: 'Công ty X có chi phí sản xuất thấp nhất ngành nhưng thương hiệu mới.',
    options: [
      { key: 'A', text: 'Dẫn đầu về chi phí' },
      { key: 'B', text: 'Khác biệt hóa cao cấp' },
    ],
    correct_answer: { type: 'case_study', value: 'A' },
    explanation: 'Lợi thế chi phí thấp phù hợp chiến lược dẫn đầu chi phí.',
    knowledge_points: ['Chiến lược Porter'],
    tags: ['case'],
  },
  {
    question_type: 'formula_based',
    difficulty: 'medium',
    status: 'approved',
    chapter_number: 7,
    stem: 'Tính ROE biết Lợi nhuận sau thuế = 200 tỷ, Vốn chủ sở hữu = 1000 tỷ.',
    formula_latex: 'ROE = \\frac{LNST}{VCSH}',
    options: [],
    correct_answer: {
      type: 'formula_based',
      accepted: ['0.2', '20%'],
      numeric_value: 0.2,
      tolerance: 0.01,
    },
    explanation: 'ROE = 200 / 1000 = 0.2 (20%).',
    knowledge_points: ['Chỉ số tài chính'],
    tags: ['roe'],
  },
];

describe('questionImportExport — CSV / JSON / XLSX parsing, validation & round-trip', () => {
  it('round-trips all 7 question types through JSON export and import', () => {
    const json = exportQuestionsToJson(SAMPLE_QUESTIONS);
    const parsed = parseQuestionsFromJson(json);

    expect(parsed.errors).toEqual([]);
    expect(parsed.duplicates).toEqual([]);
    expect(parsed.items).toHaveLength(SAMPLE_QUESTIONS.length);

    SAMPLE_QUESTIONS.forEach((orig, idx) => {
      const item = parsed.items[idx];
      expect(item.question_type).toBe(orig.question_type);
      expect(item.stem).toBe(orig.stem);
      expect(item.correct_answer).toEqual(orig.correct_answer);
      expect(item.content_hash).toHaveLength(16);
    });
    expect(parsed.items[5].case_context).toContain('Công ty X');
    expect(parsed.items[6].formula_latex).toContain('ROE');
  });

  it('round-trips all 7 question types through CSV export and import', () => {
    const csv = exportQuestionsToCsv(SAMPLE_QUESTIONS);
    const parsed = parseQuestionsFromCsv(csv);

    expect(parsed.errors).toEqual([]);
    expect(parsed.items).toHaveLength(SAMPLE_QUESTIONS.length);
    expect(parsed.items.map((i) => i.question_type)).toEqual(
      SAMPLE_QUESTIONS.map((q) => q.question_type)
    );
    expect(parsed.items[1].correct_answer).toEqual({
      type: 'multiple_choice',
      values: ['A', 'B'],
    });
    expect(parsed.items[2].correct_answer).toEqual({
      type: 'true_false',
      value: true,
    });
  });

  it('round-trips all 7 question types through XLSX buffer export and import', () => {
    const bytes = exportQuestionsToXlsxBuffer(SAMPLE_QUESTIONS);
    const buffer = new Uint8Array(bytes).buffer;
    const parsed = parseQuestionsFromXlsxBuffer(buffer);

    expect(parsed.errors).toEqual([]);
    expect(parsed.items).toHaveLength(SAMPLE_QUESTIONS.length);
    expect(parsed.items[4].question_type).toBe('essay');
    expect(parsed.items[6].question_type).toBe('formula_based');
  });

  it('validates invalid rows with Zod and flags duplicate questions against existing bank', () => {
    const jsonWithErrorsAndDupes = JSON.stringify([
      {
        question_type: 'invalid_type',
        stem: 'Câu hỏi sai loại',
        correct_answer: 'A',
      },
      {
        question_type: 'single_choice',
        stem: 'AB', // too short (< 3 chars)
        correct_answer: 'A',
      },
      {
        question_type: 'single_choice',
        stem: 'Chức năng đầu tiên trong quy trình quản trị là gì?',
        options: 'A. Hoạch định | B. Kiểm soát',
        correct_answer: 'A',
      },
    ]);

    const res = parseQuestionsFromJson(jsonWithErrorsAndDupes, [
      {
        id: 'existing-1',
        stem: 'Chức năng đầu tiên trong quy trình quản trị là gì?',
        options: [
          { key: 'A', text: 'Hoạch định' },
          { key: 'B', text: 'Kiểm soát' },
        ],
      },
    ]);

    expect(res.errors).toHaveLength(2);
    expect(res.errors[0].rowIndex).toBe(1);
    expect(res.errors[1].rowIndex).toBe(2);
    expect(res.items).toHaveLength(1);
    expect(res.duplicates).toHaveLength(1);
    expect(res.duplicates[0].matches[0].questionId).toBe('existing-1');
  });

  it('rejects unsupported file extensions via parseQuestionsFromFile', async () => {
    const file = new File(['hello'], 'questions.txt', { type: 'text/plain' });
    const res = await parseQuestionsFromFile(file);
    expect(res.items).toEqual([]);
    expect(res.errors).toHaveLength(1);
  });

  it('preserves question_type on UTF-8 BOM CSV round-trip and normalizes blank CSV cells & JSON array answers', () => {
    const bomCsv = '\uFEFF' + exportQuestionsToCsv(SAMPLE_QUESTIONS);
    const bomParsed = parseQuestionsFromCsv(bomCsv);
    expect(bomParsed.errors).toEqual([]);
    expect(bomParsed.items.map((i) => i.question_type)).toEqual(
      SAMPLE_QUESTIONS.map((q) => q.question_type)
    );
    expect(bomParsed.items[1].question_type).toBe('multiple_choice');
    expect(bomParsed.items[2].question_type).toBe('true_false');
    expect(bomParsed.items[3].question_type).toBe('fill_blank');
    expect(bomParsed.items[6].question_type).toBe('formula_based');

    const csvWithBlankCells = [
      'question_type,difficulty,status,stem,options,correct_answer',
      '"","","","Khái niệm hiệu quả trong quản trị là gì?","A. Làm đúng việc | B. Làm nhanh","A"',
    ].join('\n');
    const blankRes = parseQuestionsFromCsv(csvWithBlankCells);
    expect(blankRes.errors).toEqual([]);
    expect(blankRes.items).toHaveLength(1);
    expect(blankRes.items[0].question_type).toBe('single_choice');
    expect(blankRes.items[0].difficulty).toBe('medium');
    expect(blankRes.items[0].status).toBe('approved');

    const jsonArrayAnswerRes = parseQuestionsFromJson(
      JSON.stringify([
        {
          question_type: 'multiple_choice',
          stem: 'Chọn các chức năng quản trị cơ bản?',
          options: [
            { key: 'A', text: 'Hoạch định' },
            { key: 'B', text: 'Bán hàng' },
            { key: 'C', text: 'Tổ chức' },
          ],
          correct_answer: '["A","C"]',
        },
      ])
    );
    expect(jsonArrayAnswerRes.errors).toEqual([]);
    expect(jsonArrayAnswerRes.items[0].correct_answer).toEqual({
      type: 'multiple_choice',
      values: ['A', 'C'],
    });
  });

  it('keeps sourceRowIndex aligned with duplicates[].rowIndex when earlier rows have validation errors', () => {
    const jsonMixed = JSON.stringify([
      { question_type: 'bad_type', stem: 'Lỗi dòng 1', correct_answer: 'A' },
      { question_type: 'single_choice', stem: 'AB', correct_answer: 'A' },
      {
        question_type: 'single_choice',
        stem: 'Chức năng đầu tiên trong quy trình quản trị là gì?',
        options: 'A. Hoạch định | B. Kiểm soát',
        correct_answer: 'A',
      },
    ]);

    const res = parseQuestionsFromJson(jsonMixed, [
      {
        id: 'existing-1',
        stem: 'Chức năng đầu tiên trong quy trình quản trị là gì?',
        options: [
          { key: 'A', text: 'Hoạch định' },
          { key: 'B', text: 'Kiểm soát' },
        ],
      },
    ]);

    expect(res.errors.map((e) => e.rowIndex)).toEqual([1, 2]);
    expect(res.items).toHaveLength(1);
    expect(res.duplicates).toHaveLength(1);
    expect(res.items[0].sourceRowIndex).toBe(3);
    expect(res.duplicates[0].rowIndex).toBe(res.items[0].sourceRowIndex);
  });
});
