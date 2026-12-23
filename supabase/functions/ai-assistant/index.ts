import { z } from 'https://esm.sh/zod@3.23.8';
import { getCorsHeaders, handleCors } from '../_shared/cors.ts';
import { requireAuth } from '../_shared/auth.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { AppError, errorResponse, jsonResponse } from '../_shared/errors.ts';

const AiRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('generate_questions'),
    subjectId: z.string().uuid(),
    chapterId: z.string().uuid().nullable().optional(),
    documentId: z.string().uuid().nullable().optional(),
    topic: z.string().min(2).max(500).optional(),
    count: z.number().int().min(1).max(15).default(5),
    difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('medium'),
    questionTypes: z
      .array(
        z.enum([
          'single_choice',
          'multiple_choice',
          'true_false',
          'fill_blank',
          'essay',
          'case_study',
          'formula_based',
        ])
      )
      .min(1)
      .optional(),
  }),
  z.object({
    action: z.literal('explain_question'),
    questionId: z.string().uuid().optional(),
    stem: z.string().min(3).max(4000).optional(),
    options: z.array(z.object({ key: z.string(), text: z.string() })).optional(),
    userAnswer: z.string().max(1500).optional(),
  }),
  z.object({
    action: z.literal('summarize_chapter'),
    chapterId: z.string().uuid().optional(),
    title: z.string().max(300).optional(),
    content: z.string().max(14000).optional(),
  }),
  z.object({
    action: z.literal('generate_flashcards'),
    subjectId: z.string().uuid().optional(),
    chapterId: z.string().uuid().optional(),
    topic: z.string().max(500).optional(),
    content: z.string().max(12000).optional(),
    count: z.number().int().min(2).max(20).default(8),
  }),
  z.object({
    action: z.literal('generate_mindmap'),
    chapterId: z.string().uuid().optional(),
    topic: z.string().max(500).optional(),
    content: z.string().max(12000).optional(),
  }),
  z.object({
    action: z.literal('extract_glossary'),
    subjectId: z.string().uuid().optional(),
    chapterId: z.string().uuid().optional(),
    content: z.string().max(12000).optional(),
    topic: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal('chat_document'),
    documentId: z.string().uuid(),
    query: z.string().min(2).max(2000),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(2000),
        })
      )
      .max(8)
      .optional(),
  }),
  z.object({
    action: z.literal('study_suggestions'),
    subjectId: z.string().uuid().optional(),
  }),
]);

interface DocumentChunk {
  page_or_slide: number;
  label: string;
  text: string;
}

const HEAVY_GENERATION_ACTIONS = new Set([
  'generate_questions',
  'generate_flashcards',
  'summarize_chapter',
  'generate_mindmap',
  'extract_glossary',
]);

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function selectRelevantDocumentChunks(
  chunks: DocumentChunk[],
  extractedText: string | null,
  query: string,
  maxChars = 12_000
): DocumentChunk[] {
  let workingChunks = chunks;

  if ((!workingChunks || workingChunks.length === 0) && extractedText) {
    const clean = extractedText.trim();
    const sliceSize = 1500;
    const generated: DocumentChunk[] = [];
    for (let i = 0, page = 1; i < clean.length; i += sliceSize, page += 1) {
      generated.push({
        page_or_slide: page,
        label: `Trang ${page}`,
        text: clean.slice(i, i + sliceSize),
      });
    }
    workingChunks = generated;
  }

  if (!workingChunks || workingChunks.length === 0) {
    return [];
  }

  const queryTokens = new Set(normalizeTokens(query));
  const scores = workingChunks.map((chunk, idx) => {
    const chunkTokens = normalizeTokens(`${chunk.label} ${chunk.text}`);
    let hits = 0;
    for (const tok of chunkTokens) {
      if (queryTokens.has(tok)) hits += 1;
    }
    return { idx, score: hits };
  });

  // Boost neighboring chunks around top matches to preserve surrounding context
  const boosted = new Map<number, number>();
  for (const s of scores) {
    boosted.set(s.idx, (boosted.get(s.idx) ?? 0) + s.score);
    if (s.score > 0) {
      if (s.idx - 1 >= 0) boosted.set(s.idx - 1, (boosted.get(s.idx - 1) ?? 0) + 0.5);
      if (s.idx + 1 < workingChunks.length) {
        boosted.set(s.idx + 1, (boosted.get(s.idx + 1) ?? 0) + 0.5);
      }
    }
  }

  const rankedIndices = [...boosted.entries()]
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0] - b[0]))
    .map(([idx]) => idx);

  const selected: DocumentChunk[] = [];
  let totalChars = 0;

  for (const idx of rankedIndices) {
    const ch = workingChunks[idx];
    const header = `[${ch.label || `Trang ${ch.page_or_slide}`}]\n`;
    const body = (ch.text || '').trim();
    if (!body) continue;

    const remaining = maxChars - totalChars;
    if (remaining <= 100) break;

    if (header.length + body.length <= remaining) {
      selected.push(ch);
      totalChars += header.length + body.length + 2;
    } else {
      selected.push({
        ...ch,
        text: body.slice(0, Math.max(0, remaining - header.length - 3)) + '...',
      });
      break;
    }
  }

  return selected.sort((a, b) => a.page_or_slide - b.page_or_slide);
}

async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input.toLowerCase().replace(/\s+/g, ' ').trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function parseAiJson(rawContent: string): Record<string, unknown> {
  const trimmed = rawContent.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch?.[1]) {
      return JSON.parse(fencedMatch[1].trim()) as Record<string, unknown>;
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new AppError(502, 'AI_INVALID_RESPONSE', 'Phản hồi từ AI không đúng định dạng JSON hợp lệ.');
  }
}

async function callOpenAiCompatibleJson(
  systemPrompt: string,
  userPrompt: string
): Promise<Record<string, unknown>> {
  const aiApiKey = Deno.env.get('AI_API_KEY')?.trim();
  if (!aiApiKey) {
    throw new AppError(
      503,
      'AI_NOT_CONFIGURED',
      'Trợ lý AI chưa được cấu hình AI_API_KEY trên máy chủ Supabase.'
    );
  }

  const aiApiUrl =
    Deno.env.get('AI_API_URL')?.trim() || 'https://api.openai.com/v1/chat/completions';
  const aiModel = Deno.env.get('AI_MODEL')?.trim() || 'gpt-4o-mini';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25_000);

  try {
    const response = await fetch(aiApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiApiKey}`,
      },
      body: JSON.stringify({
        model: aiModel,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new AppError(502, 'AI_PROVIDER_AUTH', 'Cấu hình xác thực nhà cung cấp AI không hợp lệ.');
      }
      if (response.status === 429) {
        throw new AppError(429, 'AI_PROVIDER_RATE_LIMIT', 'Hệ thống AI đang quá tải. Vui lòng thử lại sau.');
      }
      throw new AppError(502, 'AI_PROVIDER_ERROR', 'Dịch vụ AI tạm thời không phản hồi hợp lệ.');
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new AppError(502, 'AI_EMPTY_RESPONSE', 'AI trả về nội dung trống.');
    }

    return parseAiJson(content);
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new AppError(504, 'AI_TIMEOUT', 'Yêu cầu AI vượt quá thời gian chờ 25 giây.');
    }
    throw new AppError(502, 'AI_REQUEST_FAILED', 'Không thể kết nối tới dịch vụ AI.');
  } finally {
    clearTimeout(timeoutId);
  }
}

Deno.serve(async (req: Request) => {
  const corsPre = handleCors(req);
  if (corsPre) return corsPre;

  const corsHeaders = getCorsHeaders(req);

  try {
    if (req.method !== 'POST') {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ phương thức POST.');
    }

    const auth = await requireAuth(req);
    await enforceRateLimit(auth.supabaseAdminClient, auth.user.id, 'ai-assistant', 15, 60);

    const rawBody = await req.json().catch(() => {
      throw new AppError(400, 'INVALID_JSON', 'Nội dung JSON không hợp lệ.');
    });
    const input = AiRequestSchema.parse(rawBody);

    if (HEAVY_GENERATION_ACTIONS.has(input.action)) {
      await enforceRateLimit(auth.supabaseAdminClient, auth.user.id, 'ai-heavy', 60, 3600);
    }

    // Role check for generate_questions BEFORE calling AI
    if (input.action === 'generate_questions') {
      const canGenerate =
        auth.profile.role === 'teacher' || (auth.profile.role === 'admin' && auth.isAal2);
      if (!canGenerate) {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Chỉ Giảng viên hoặc Quản trị viên (đã xác thực MFA AAL2) mới có quyền tạo câu hỏi AI.'
        );
      }
    }

    // Early check for AI_API_KEY
    const aiApiKey = Deno.env.get('AI_API_KEY')?.trim();
    if (!aiApiKey) {
      throw new AppError(
        503,
        'AI_NOT_CONFIGURED',
        'Trợ lý AI chưa được cấu hình AI_API_KEY trên máy chủ Supabase.'
      );
    }

    switch (input.action) {
      case 'generate_questions': {
        const { data: subject } = await auth.supabaseAdminClient
          .from('subjects')
          .select('id, code, name')
          .eq('id', input.subjectId)
          .single();

        if (!subject) {
          throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Không tìm thấy môn học.');
        }

        let contextText = input.topic ? `Chủ đề trọng tâm: ${input.topic}\n` : '';
        if (input.chapterId) {
          const { data: chapter } = await auth.supabaseAdminClient
            .from('chapters')
            .select('chapter_number, title, summary, theory_markdown')
            .eq('id', input.chapterId)
            .single();
          if (chapter) {
            contextText += `Chương ${chapter.chapter_number}: ${chapter.title}\n${chapter.summary ?? ''}\n${(chapter.theory_markdown ?? '').slice(0, 6000)}\n`;
          }
        }
        if (input.documentId) {
          const { data: doc } = await auth.supabaseAdminClient
            .from('study_documents')
            .select('title, extracted_text')
            .eq('id', input.documentId)
            .single();
          if (doc?.extracted_text) {
            contextText += `Tài liệu "${doc.title}":\n${doc.extracted_text.slice(0, 6000)}\n`;
          }
        }

        const typesList = input.questionTypes ?? ['single_choice', 'multiple_choice', 'true_false'];
        const systemPrompt =
          'Bạn là giảng viên đại học khối Kinh tế - Quản trị. Hãy tạo câu hỏi ôn thi chuẩn học thuật tiếng Việt dưới dạng JSON thuần túy.';
        const userPrompt = `Tạo đúng ${input.count} câu hỏi cho môn "${subject.name} (${subject.code})", độ khó "${input.difficulty}", thuộc các loại: ${typesList.join(', ')}.
Ngữ cảnh học liệu:
${contextText || 'Theo chương trình chuẩn đại học Việt Nam.'}

Trả về JSON có khóa "questions" là mảng các object với cấu trúc:
{
  "question_type": "single_choice|multiple_choice|true_false|fill_blank|essay|case_study|formula_based",
  "difficulty": "easy|medium|hard",
  "stem": "Nội dung câu hỏi",
  "options": [{"key":"A","text":"..."}],
  "formula_latex": null hoặc "công thức",
  "case_context": null hoặc "đoạn tình huống",
  "tags": ["tag1"],
  "correct_answer": {"value":"B"} hoặc {"values":["A","C"]} hoặc {"value":true} hoặc {"accepted":["..."]} hoặc {"rubric":"...","keywords":["..."]},
  "explanation": "Giải thích chi tiết tiếng Việt",
  "knowledge_points": ["điểm kiến thức"]
}`;

        const aiResult = await callOpenAiCompatibleJson(systemPrompt, userPrompt);
        const generatedList = Array.isArray(aiResult.questions) ? aiResult.questions : [];
        if (generatedList.length === 0) {
          throw new AppError(502, 'AI_NO_QUESTIONS', 'AI không tạo được câu hỏi hợp lệ.');
        }

        const createdIds: string[] = [];
        for (const item of generatedList.slice(0, input.count)) {
          const qObj = item as Record<string, unknown>;
          const stem = String(qObj.stem ?? '').trim();
          if (!stem) continue;

          const qType = String(qObj.question_type ?? 'single_choice');
          const allowedTypes = new Set([
            'single_choice',
            'multiple_choice',
            'true_false',
            'fill_blank',
            'essay',
            'case_study',
            'image_based',
            'formula_based',
          ]);
          const safeType = allowedTypes.has(qType) ? qType : 'single_choice';
          const diff = String(qObj.difficulty ?? 'medium');
          const safeDiff = diff === 'easy' || diff === 'hard' ? diff : 'medium';
          const options = Array.isArray(qObj.options) ? qObj.options : [];
          const contentHash = await computeSha256Hex(stem + JSON.stringify(options));

          const { data: insertedQ, error: insertQErr } = await auth.supabaseAdminClient
            .from('questions')
            .insert({
              subject_id: input.subjectId,
              chapter_id: input.chapterId ?? null,
              source_document_id: input.documentId ?? null,
              question_type: safeType,
              difficulty: safeDiff,
              status: 'pending_ai',
              stem,
              options,
              formula_latex: typeof qObj.formula_latex === 'string' ? qObj.formula_latex : null,
              case_context: typeof qObj.case_context === 'string' ? qObj.case_context : null,
              tags: Array.isArray(qObj.tags) ? qObj.tags.map(String) : ['ai-generated'],
              content_hash: contentHash,
              created_by: auth.user.id,
            })
            .select('id')
            .single();

          if (insertQErr || !insertedQ) continue;

          const correctAnswer =
            qObj.correct_answer && typeof qObj.correct_answer === 'object'
              ? qObj.correct_answer
              : { value: 'A' };

          await auth.supabaseAdminClient.from('question_solutions').insert({
            question_id: insertedQ.id,
            correct_answer: correctAnswer,
            explanation: typeof qObj.explanation === 'string' ? qObj.explanation : '',
            knowledge_points: Array.isArray(qObj.knowledge_points)
              ? qObj.knowledge_points.map(String)
              : [],
          });

          createdIds.push(insertedQ.id);
        }

        return jsonResponse(
          {
            createdCount: createdIds.length,
            status: 'pending_ai',
            questionIds: createdIds,
          },
          200,
          corsHeaders
        );
      }

      case 'explain_question': {
        let stem = input.stem ?? '';
        let options = input.options ?? [];
        let solutionContext = '';

        if (input.questionId) {
          // Ensure student is NOT in an active official exam on this question
          const { data: qData } = await auth.supabaseAdminClient
            .from('questions')
            .select('id, subject_id, status, stem, options, case_context, formula_latex')
            .eq('id', input.questionId)
            .single();

          if (!qData) {
            throw new AppError(404, 'QUESTION_NOT_FOUND', 'Không tìm thấy câu hỏi.');
          }

          if (auth.profile.role === 'student' && qData.status !== 'approved') {
            throw new AppError(
              403,
              'FORBIDDEN',
              'Bạn không có quyền xem giải thích cho câu hỏi chưa được duyệt.'
            );
          }

          const { data: activeExams } = await auth.supabaseAdminClient
            .from('exam_attempts')
            .select('id, question_order, exams!inner(subject_id)')
            .eq('user_id', auth.user.id)
            .eq('status', 'in_progress')
            .eq('mode', 'exam');

          const inExam = (activeExams ?? []).some((att: Record<string, unknown>) => {
            const qOrder = Array.isArray(att.question_order) ? att.question_order : [];
            const ex = att.exams as { subject_id?: string } | null;
            return qOrder.includes(input.questionId) || ex?.subject_id === qData.subject_id;
          });

          if (inExam) {
            throw new AppError(
              403,
              'EXAM_IN_PROGRESS',
              'Không thể dùng AI giải thích câu hỏi khi bạn đang làm bài thi chính thức.'
            );
          }

          stem = qData.stem;
          options = Array.isArray(qData.options) ? qData.options : [];

          const { data: sol } = await auth.supabaseAdminClient
            .from('question_solutions')
            .select('correct_answer, explanation, knowledge_points')
            .eq('question_id', input.questionId)
            .maybeSingle();

          if (sol) {
            solutionContext = `\nĐáp án chuẩn tham khảo: ${JSON.stringify(sol.correct_answer)}\nGiải thích gốc: ${sol.explanation}`;
          }
        }

        if (!stem) {
          throw new AppError(400, 'MISSING_QUESTION', 'Cần cung cấp questionId hoặc nội dung câu hỏi.');
        }

        const result = await callOpenAiCompatibleJson(
          'Bạn là trợ giảng môn Kinh tế & Quản trị. Hãy giải thích câu hỏi súc tích, dễ hiểu bằng tiếng Việt. Trả về JSON.',
          `Câu hỏi: ${stem}
Lựa chọn: ${JSON.stringify(options)}
Câu trả lời của sinh viên: ${input.userAnswer ?? '(chưa trả lời)'}
${solutionContext}

Trả về JSON đúng schema:
{"explanation": "Giải thích chi tiết vì sao đúng/sai", "keyConcept": "Khái niệm trọng tâm", "relatedFormula": "Công thức liên quan nếu có hoặc chuỗi rỗng"}`
        );

        return jsonResponse(
          {
            explanation: String(result.explanation ?? ''),
            keyConcept: String(result.keyConcept ?? ''),
            relatedFormula: result.relatedFormula ? String(result.relatedFormula) : undefined,
          },
          200,
          corsHeaders
        );
      }

      case 'summarize_chapter': {
        let title = input.title ?? '';
        let content = input.content ?? '';

        if (input.chapterId) {
          const { data: ch } = await auth.supabaseAdminClient
            .from('chapters')
            .select('chapter_number, title, summary, theory_markdown, key_points')
            .eq('id', input.chapterId)
            .single();
          if (!ch) throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Không tìm thấy chương học.');
          title = `Chương ${ch.chapter_number}: ${ch.title}`;
          content = `${ch.summary ?? ''}\n${ch.theory_markdown ?? ''}\n${JSON.stringify(ch.key_points ?? [])}`;
        }

        const result = await callOpenAiCompatibleJson(
          'Bạn là chuyên gia sư phạm khối Kinh tế. Tóm tắt kiến thức chương học rõ ràng bằng Markdown tiếng Việt. Trả về JSON.',
          `Tiêu đề: ${title}
Nội dung (tối đa 12000 ký tự):
${content.slice(0, 12_000)}

Trả về JSON đúng schema:
{"summaryMarkdown": "Nội dung tóm tắt Markdown", "keyTakeaways": ["Ý chính 1", "Ý chính 2"]}`
        );

        return jsonResponse(
          {
            summaryMarkdown: String(result.summaryMarkdown ?? ''),
            keyTakeaways: Array.isArray(result.keyTakeaways) ? result.keyTakeaways.map(String) : [],
          },
          200,
          corsHeaders
        );
      }

      case 'generate_flashcards': {
        let sourceText = input.content ?? input.topic ?? '';
        if (input.chapterId) {
          const { data: ch } = await auth.supabaseAdminClient
            .from('chapters')
            .select('title, summary, theory_markdown, concepts')
            .eq('id', input.chapterId)
            .single();
          if (ch) {
            sourceText = `${ch.title}\n${ch.summary ?? ''}\n${ch.theory_markdown ?? ''}\n${JSON.stringify(ch.concepts ?? [])}`;
          }
        }

        const result = await callOpenAiCompatibleJson(
          'Bạn là trợ lý tạo thẻ ghi nhớ Flashcard tiếng Việt cho sinh viên Kinh tế. Trả về JSON.',
          `Tạo ${input.count} flashcard ngắn gọn, chuẩn xác từ nội dung sau:
${sourceText.slice(0, 11_000)}

Trả về JSON đúng schema:
{"cards": [{"front_text": "Mặt trước (câu hỏi/khái niệm)", "back_text": "Mặt sau (đáp án/giải thích)", "hint": "Gợi ý ngắn", "formula_latex": null}]}`
        );

        const cards = Array.isArray(result.cards) ? result.cards : [];
        return jsonResponse({ cards }, 200, corsHeaders);
      }

      case 'generate_mindmap': {
        let topic = input.topic ?? 'Sơ đồ tư duy';
        let sourceText = input.content ?? '';

        if (input.chapterId) {
          const { data: ch } = await auth.supabaseAdminClient
            .from('chapters')
            .select('chapter_number, title, summary, theory_markdown')
            .eq('id', input.chapterId)
            .single();
          if (ch) {
            topic = `Chương ${ch.chapter_number}: ${ch.title}`;
            sourceText = `${ch.summary ?? ''}\n${ch.theory_markdown ?? ''}`;
          }
        }

        const result = await callOpenAiCompatibleJson(
          'Bạn là chuyên gia hệ thống hóa kiến thức Kinh tế thành sơ đồ tư duy phân cấp. Trả về JSON.',
          `Tạo sơ đồ tư duy phân cấp 3 tầng cho chủ đề "${topic}" dựa trên nội dung:
${sourceText.slice(0, 11_000)}

Trả về JSON đúng schema:
{"root": {"id": "root", "label": "Chủ đề chính", "children": [{"id": "n1", "label": "Nhánh 1", "children": [{"id": "n1-1", "label": "Ý chi tiết", "children": []}]}]}}`
        );

        return jsonResponse({ root: result.root ?? { id: 'root', label: topic, children: [] } }, 200, corsHeaders);
      }

      case 'extract_glossary': {
        let sourceText = input.content ?? input.topic ?? '';
        if (input.chapterId) {
          const { data: ch } = await auth.supabaseAdminClient
            .from('chapters')
            .select('title, theory_markdown, concepts')
            .eq('id', input.chapterId)
            .single();
          if (ch) {
            sourceText = `${ch.title}\n${ch.theory_markdown ?? ''}\n${JSON.stringify(ch.concepts ?? [])}`;
          }
        }

        const result = await callOpenAiCompatibleJson(
          'Bạn là từ điển học thuật Kinh tế song ngữ Việt - Anh. Trích xuất các thuật ngữ quan trọng dưới dạng JSON.',
          `Trích xuất tối đa 10 thuật ngữ cốt lõi từ nội dung:
${sourceText.slice(0, 11_000)}

Trả về JSON đúng schema:
{"terms": [{"term": "Thuật ngữ tiếng Việt", "english_term": "English term", "definition": "Định nghĩa chuẩn xác", "formula_latex": null, "example": "Ví dụ ngắn"}]}`
        );

        const terms = Array.isArray(result.terms) ? result.terms : [];
        return jsonResponse({ terms }, 200, corsHeaders);
      }

      case 'chat_document': {
        const { data: doc, error: docErr } = await auth.supabaseAdminClient
          .from('study_documents')
          .select('id, title, is_public, uploaded_by, extracted_chunks, extracted_text')
          .eq('id', input.documentId)
          .single();

        if (docErr || !doc) {
          throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Không tìm thấy tài liệu.');
        }

        const canReadDoc =
          doc.is_public ||
          doc.uploaded_by === auth.user.id ||
          auth.profile.role === 'teacher' ||
          (auth.profile.role === 'admin' && auth.isAal2);

        if (!canReadDoc) {
          throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập tài liệu này.');
        }

        const rawChunks = Array.isArray(doc.extracted_chunks)
          ? (doc.extracted_chunks as DocumentChunk[])
          : [];
        const selectedChunks = selectRelevantDocumentChunks(
          rawChunks,
          doc.extracted_text as string | null,
          input.query,
          12_000
        );

        if (selectedChunks.length === 0) {
          return jsonResponse(
            {
              answer:
                'Tài liệu này chưa có nội dung văn bản được trích xuất để đối chiếu. Vui lòng tải lên tệp có văn bản hoặc trích xuất lại tài liệu.',
              citations: [],
            },
            200,
            corsHeaders
          );
        }

        const contextBlock = selectedChunks
          .map((c) => `[${c.label || `Trang ${c.page_or_slide}`}]\n${c.text}`)
          .join('\n\n');

        const historyBlock = (input.history ?? [])
          .map((m) => `${m.role === 'user' ? 'Sinh viên' : 'AI'}: ${m.content}`)
          .join('\n');

        const systemPrompt = `Bạn là trợ lý học tập tài liệu của ECON STUDY.
QUY TẮC BẮT BUỘC:
1. Chỉ trả lời dựa trên các đoạn trích tài liệu được cung cấp bên dưới.
2. Luôn trích dẫn rõ nguồn theo định dạng [Trang X] hoặc [Slide X] ngay trong câu trả lời.
3. Nếu tài liệu KHÔNG đề cập đến thông tin được hỏi, phải nói thẳng: "Tài liệu hiện tại không đề cập đủ thông tin về vấn đề này." — tuyệt đối KHÔNG bịa đặt kiến thức ngoài tài liệu.
4. Trả về JSON đúng schema.`;

        const userPrompt = `Tài liệu: "${doc.title}"
Các đoạn trích liên quan (tối đa 12.000 ký tự):
${contextBlock}

Lịch sử hội thoại gần đây:
${historyBlock || '(Không có)'}

Câu hỏi của sinh viên: ${input.query}

Trả về JSON đúng schema:
{"answer": "Câu trả lời có trích dẫn [Trang X / Slide X]", "citations": [{"pageOrSlide": 1, "label": "Trang 1", "excerpt": "Trích đoạn ngắn liên quan"}]}`;

        const result = await callOpenAiCompatibleJson(systemPrompt, userPrompt);
        return jsonResponse(
          {
            answer: String(result.answer ?? ''),
            citations: Array.isArray(result.citations) ? result.citations : [],
          },
          200,
          corsHeaders
        );
      }

      case 'study_suggestions': {
        const [{ data: streak }, { data: recentAttempts }, { data: goals }] = await Promise.all([
          auth.supabaseAdminClient
            .from('study_streaks')
            .select('current_streak, total_study_minutes')
            .eq('user_id', auth.user.id)
            .maybeSingle(),
          auth.supabaseAdminClient
            .from('exam_attempts')
            .select('score, passed, exams(title, subject_id)')
            .eq('user_id', auth.user.id)
            .eq('status', 'graded')
            .order('graded_at', { ascending: false })
            .limit(5),
          auth.supabaseAdminClient
            .from('study_goals')
            .select('title, target_value, current_value, is_completed, subject_id')
            .eq('user_id', auth.user.id)
            .eq('is_completed', false)
            .limit(5),
        ]);

        const result = await callOpenAiCompatibleJson(
          'Bạn là cố vấn học tập đại học khối Kinh tế. Đưa ra gợi ý học tập thực tế, ngắn gọn bằng tiếng Việt dưới dạng JSON.',
          `Hồ sơ học tập sinh viên:
- Chuỗi ngày học: ${streak?.current_streak ?? 0} ngày, tổng phút học: ${streak?.total_study_minutes ?? 0}
- Kết quả thi gần đây: ${JSON.stringify(recentAttempts ?? [])}
- Mục tiêu đang mở: ${JSON.stringify(goals ?? [])}
- Môn học ưu tiên (nếu có): ${input.subjectId ?? 'Tổng quát'}

Trả về JSON đúng schema:
{"focusSummary": "Nhận xét tổng quan 1-2 câu", "recommendations": [{"title": "Tiêu đề hành động", "reason": "Lý do ngắn", "subjectId": null, "actionPath": "/exams", "priority": "high"}]}`
        );

        return jsonResponse(
          {
            focusSummary: String(result.focusSummary ?? ''),
            recommendations: Array.isArray(result.recommendations) ? result.recommendations : [],
          },
          200,
          corsHeaders
        );
      }
    }
  } catch (err) {
    return errorResponse(err, corsHeaders);
  }
});
