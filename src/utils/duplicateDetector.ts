import type { QuestionOption } from '@/types/domain';

export function normalizeQuestionText(text: string, stripDiacritics = false): string {
  let normalized = text.toLowerCase().trim();

  if (stripDiacritics) {
    normalized = normalized
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  return normalized
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeContentHash(stem: string, options: QuestionOption[] = []): string {
  const normalizedStem = normalizeQuestionText(stem, false);
  const normalizedOptions = options
    .map((opt) => `${opt.key.toUpperCase()}:${normalizeQuestionText(opt.text, false)}`)
    .sort()
    .join('|');
  const payload = `${normalizedStem}::${normalizedOptions}`;

  // Dual 32-bit FNV-1a hashes combined into a deterministic 16-char hex fingerprint
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
  );
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}

export function computeTextSimilarity(a: string, b: string): number {
  const normA = normalizeQuestionText(a, true);
  const normB = normalizeQuestionText(b, true);

  if (!normA && !normB) return 1;
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const tokensA = new Set(normA.split(' ').filter(Boolean));
  const tokensB = new Set(normB.split(' ').filter(Boolean));
  let intersection = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) intersection += 1;
  });
  const union = tokensA.size + tokensB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;

  const maxLen = Math.max(normA.length, normB.length);
  const levSim = maxLen > 0 ? 1 - levenshteinDistance(normA, normB) / maxLen : 0;

  return Number((0.5 * jaccard + 0.5 * levSim).toFixed(4));
}

export interface DuplicateMatch {
  questionId: string;
  stem: string;
  similarity: number;
  matchType: 'exact' | 'near';
}

export function findDuplicateQuestions(
  candidate: { stem: string; options?: QuestionOption[] },
  existing: Array<{ id: string; stem: string; options?: QuestionOption[]; content_hash?: string }>,
  threshold = 0.85
): DuplicateMatch[] {
  const candidateHash = computeContentHash(candidate.stem, candidate.options ?? []);
  const candidateNorm = normalizeQuestionText(candidate.stem, true);
  const matches: DuplicateMatch[] = [];

  for (const item of existing) {
    const itemHash = item.content_hash ?? computeContentHash(item.stem, item.options ?? []);
    if (itemHash === candidateHash || normalizeQuestionText(item.stem, true) === candidateNorm) {
      matches.push({
        questionId: item.id,
        stem: item.stem,
        similarity: 1,
        matchType: 'exact',
      });
      continue;
    }

    const sim = computeTextSimilarity(candidate.stem, item.stem);
    if (sim >= threshold) {
      matches.push({
        questionId: item.id,
        stem: item.stem,
        similarity: sim,
        matchType: 'near',
      });
    }
  }

  return matches.sort((a, b) => b.similarity - a.similarity);
}
