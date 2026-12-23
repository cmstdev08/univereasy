import { describe, expect, it } from 'vitest';
import {
  computeContentHash,
  computeTextSimilarity,
  findDuplicateQuestions,
  normalizeQuestionText,
} from '@/utils/duplicateDetector';

describe('duplicateDetector — Vietnamese text normalization & duplicate detection', () => {
  it('normalizes Vietnamese text with and without diacritic stripping', () => {
    const raw = '  Chức năng HOẠCH ĐỊNH trong Quản trị học là gì?!  ';
    expect(normalizeQuestionText(raw, false)).toBe(
      'chức năng hoạch định trong quản trị học là gì'
    );
    expect(normalizeQuestionText(raw, true)).toBe(
      'chuc nang hoach dinh trong quan tri hoc la gi'
    );
  });

  it('produces deterministic content hashes independent of option ordering or punctuation', () => {
    const hash1 = computeContentHash('Khái niệm cung cầu là gì?', [
      { key: 'B', text: 'Lượng hàng hóa người bán sẵn sàng bán' },
      { key: 'a', text: 'Lượng hàng hóa người mua sẵn sàng mua!' },
    ]);
    const hash2 = computeContentHash('  khái niệm cung cầu là gì  ', [
      { key: 'A', text: 'Lượng hàng hóa người mua sẵn sàng mua' },
      { key: 'b', text: 'Lượng hàng hóa người bán sẵn sàng bán?' },
    ]);
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(16);

    const hash3 = computeContentHash('Khái niệm độ co giãn của cầu theo giá là gì?', []);
    expect(hash3).not.toBe(hash1);
  });

  it('detects exact and near-duplicate Vietnamese questions while ignoring unrelated ones', () => {
    const existing = [
      {
        id: 'q-1',
        stem: 'Bốn chức năng cơ bản của quản trị gồm những chức năng nào?',
        options: [
          { key: 'A', text: 'Hoạch định, Tổ chức, Lãnh đạo, Kiểm soát' },
          { key: 'B', text: 'Sản xuất, Tài chính, Nhân sự, Marketing' },
        ],
      },
      {
        id: 'q-2',
        stem: 'Công thức tính tỷ suất sinh lời trên vốn chủ sở hữu ROE là gì?',
        options: [],
      },
    ];

    // Exact match ignoring diacritics/punctuation
    const exactMatches = findDuplicateQuestions(
      {
        stem: 'Bon chuc nang co ban cua quan tri gom nhung chuc nang nao',
        options: [],
      },
      existing
    );
    expect(exactMatches).toHaveLength(1);
    expect(exactMatches[0]).toMatchObject({
      questionId: 'q-1',
      matchType: 'exact',
      similarity: 1,
    });

    // Near duplicate (>= 0.85 similarity)
    const nearMatches = findDuplicateQuestions(
      {
        stem: 'Bốn chức năng cơ bản của quản trị bao gồm những chức năng nào sau đây?',
      },
      existing,
      0.75
    );
    expect(nearMatches.length).toBeGreaterThanOrEqual(1);
    expect(nearMatches[0].questionId).toBe('q-1');
    expect(nearMatches[0].matchType).toBe('near');
    expect(nearMatches[0].similarity).toBeGreaterThanOrEqual(0.75);

    // Unrelated question
    const sim = computeTextSimilarity(
      'Đường đẳng lượng mô tả các kết hợp đầu vào khác nhau',
      'Bốn chức năng cơ bản của quản trị gồm những chức năng nào?'
    );
    expect(sim).toBeLessThan(0.5);
    expect(
      findDuplicateQuestions({ stem: 'Đường đẳng lượng mô tả các kết hợp đầu vào' }, existing)
    ).toHaveLength(0);
  });
});
