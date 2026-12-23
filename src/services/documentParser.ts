import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type { DocumentChunk } from '@/types/domain';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

export interface ParsedDocumentResult {
  extractedText: string;
  chunks: DocumentChunk[];
  htmlPreview?: string;
}

const DEFAULT_CHUNK_SIZE = 1800;

function chunkPlainText(
  text: string,
  labelPrefix = 'Trang',
  chunkSize = DEFAULT_CHUNK_SIZE
): DocumentChunk[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const chunks: DocumentChunk[] = [];
  let cursor = 0;
  let index = 1;

  while (cursor < clean.length) {
    let end = Math.min(cursor + chunkSize, clean.length);
    if (end < clean.length) {
      const lastBreak = clean.lastIndexOf('\n', end);
      if (lastBreak > cursor + Math.floor(chunkSize * 0.5)) {
        end = lastBreak;
      }
    }
    const piece = clean.slice(cursor, end).trim();
    if (piece) {
      chunks.push({
        page_or_slide: index,
        label: `${labelPrefix} ${index}`,
        text: piece,
      });
      index += 1;
    }
    cursor = end;
  }

  return chunks;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function extractTextFromSlideXml(xml: string): string {
  const parts: string[] = [];
  const paragraphMatches = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) ?? [];
  for (const p of paragraphMatches) {
    const textRuns = [...p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) =>
      decodeXmlEntities(m[1] ?? '')
    );
    const line = textRuns.join('').trim();
    if (line) parts.push(line);
  }
  if (parts.length === 0) {
    const fallbackRuns = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) =>
      decodeXmlEntities(m[1] ?? '').trim()
    );
    return fallbackRuns.filter(Boolean).join(' ');
  }
  return parts.join('\n');
}

function extractNumericSuffix(path: string): number {
  const match = path.match(/(\d+)\.xml$/i);
  return match ? Number(match[1]) : 0;
}

export async function parsePdfFile(buffer: ArrayBuffer): Promise<ParsedDocumentResult> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const chunks: DocumentChunk[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const strings: string[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string') {
        strings.push(item.str);
      }
    }
    const text = strings.join(' ').replace(/\s+/g, ' ').trim();
    if (text) {
      chunks.push({
        page_or_slide: pageNum,
        label: `Trang ${pageNum}`,
        text,
      });
    }
  }

  const extractedText = chunks.map((c) => `[${c.label}]\n${c.text}`).join('\n\n');
  return { extractedText, chunks };
}

export async function parseDocxFile(buffer: ArrayBuffer): Promise<ParsedDocumentResult> {
  const [rawRes, htmlRes] = await Promise.all([
    mammoth.extractRawText({ arrayBuffer: buffer }),
    mammoth.convertToHtml({ arrayBuffer: buffer }),
  ]);

  const rawText = (rawRes.value ?? '').trim();
  const chunks = chunkPlainText(rawText, 'Phần');
  return {
    extractedText: rawText,
    chunks,
    htmlPreview: htmlRes.value ?? undefined,
  };
}

export async function parsePptxFile(buffer: ArrayBuffer): Promise<ParsedDocumentResult> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => extractNumericSuffix(a) - extractNumericSuffix(b));

  const chunks: DocumentChunk[] = [];

  for (let i = 0; i < slidePaths.length; i += 1) {
    const slidePath = slidePaths[i];
    const slideNum = extractNumericSuffix(slidePath) || i + 1;
    const slideXml = await zip.files[slidePath].async('text');
    const slideText = extractTextFromSlideXml(slideXml);

    const notePath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    let notesText = '';
    if (zip.files[notePath]) {
      const noteXml = await zip.files[notePath].async('text');
      notesText = extractTextFromSlideXml(noteXml);
    }

    const combined = [slideText, notesText ? `Ghi chú diễn giả: ${notesText}` : '']
      .filter(Boolean)
      .join('\n')
      .trim();

    if (combined) {
      chunks.push({
        page_or_slide: slideNum,
        label: `Slide ${slideNum}`,
        text: combined,
      });
    }
  }

  const extractedText = chunks.map((c) => `[${c.label}]\n${c.text}`).join('\n\n');
  return { extractedText, chunks };
}

export function parseXlsxBuffer(buffer: ArrayBuffer): ParsedDocumentResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const chunks: DocumentChunk[] = [];

  workbook.SheetNames.forEach((sheetName, idx) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
    if (csv) {
      chunks.push({
        page_or_slide: idx + 1,
        label: `Bảng tính ${sheetName}`,
        text: csv,
      });
    }
  });

  const extractedText = chunks.map((c) => `[${c.label}]\n${c.text}`).join('\n\n');
  return { extractedText, chunks };
}

export function parsePlainTextContent(text: string): ParsedDocumentResult {
  const clean = text.trim();
  const chunks = chunkPlainText(clean, 'Trang');
  return {
    extractedText: clean,
    chunks,
  };
}

export async function parseStudyDocumentFile(file: File): Promise<ParsedDocumentResult> {
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx > 0 ? file.name.slice(dotIdx + 1).toLowerCase() : '';

  if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') {
    const label = 'Hình ảnh';
    const text = `Tài liệu hình ảnh: ${file.name}`;
    return {
      extractedText: text,
      chunks: [{ page_or_slide: 1, label, text }],
    };
  }

  if (ext === 'txt' || ext === 'md') {
    const content = await file.text();
    return parsePlainTextContent(content);
  }

  const buffer = await file.arrayBuffer();

  switch (ext) {
    case 'pdf':
      return parsePdfFile(buffer);
    case 'docx':
      return parseDocxFile(buffer);
    case 'pptx':
      return parsePptxFile(buffer);
    case 'xlsx':
      return parseXlsxBuffer(buffer);
    default:
      return {
        extractedText: '',
        chunks: [],
      };
  }
}
