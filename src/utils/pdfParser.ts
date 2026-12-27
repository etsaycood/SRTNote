import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { SlideItem } from '../types';
import { parseTimeToSeconds } from './timeFormatter';

// Set up PDF.js worker
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

export type PDFProgressCallback = (current: number, total: number, message: string) => void;

interface PdfPageMeta {
  detectedSeconds: number | null;
  detectedKind: 'video_badge' | 'bracket' | null;
  extractedTitle?: string;
}

/**
 * 修正 PDF 文字層中常見的康熙部首字與多餘空白
 * （例如 Windows 列印輸出常見的 ⼤ -> 大、⾴ -> 頁、⿁ -> 鬼）
 */
function normalizePdfText(raw: string): string {
  return raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
}

/**
 * 從 PDF 單頁文字層擷取內嵌的影片時間戳與乾淨標題。
 * 優先支援 DeskTool 匯出的「影片 MM:SS」格式，次要支援一般「[MM:SS]」格式。
 */
async function extractPdfPageMeta(page: any): Promise<PdfPageMeta> {
  try {
    const tc = await page.getTextContent();
    const rawItems = (tc.items || [])
      .map((it: any) => String(it.str || ''))
      .filter((s: string) => s.length > 0);
    // 先直接連接後僅於相鄰片段間補空白，避免單字中文化被切碎（如 "大 | 家"）
    const joinedWithSpace = normalizePdfText(rawItems.join(' '));
    const joinedTight = normalizePdfText(rawItems.join(''));
    const probeText = joinedWithSpace;

    // 1. 優先匹配 DeskTool 匯出頁首格式：「影片 01:33」或「影片 01:02:03」
    const videoBadgeMatch =
      probeText.match(/影片\s*(\d{1,2}:\d{2}(?::\d{2})?)/) ||
      joinedTight.match(/影片(\d{1,2}:\d{2}(?::\d{2})?)/);
    if (videoBadgeMatch) {
      const sec = parseTimeToSeconds(videoBadgeMatch[1]);
      // 嘗試擷取乾淨標題：「02/31 Henry Hu 資安經歷與OWASP貢獻 影片 01:33」
      let extractedTitle: string | undefined;
      const titleMatch = probeText.match(/(\d{1,3}\/\d{1,3})\s+(.+?)\s+影片\s*\d{1,2}:\d{2}/);
      if (titleMatch) {
        const cleanTitle = normalizePdfText(titleMatch[2]).replace(/\s+(?=[A-Za-z0-9])/g, ' ');
        // 將中文字之間因 PDF 文字框拆分多出的單一空白收斂
        const compactTitle = cleanTitle.replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2');
        extractedTitle = `${titleMatch[1]} ${compactTitle}`.slice(0, 56).trim();
      }
      return {
        detectedSeconds: sec,
        detectedKind: 'video_badge',
        extractedTitle
      };
    }

    // 2. 排除議程／目錄頁（多組 MM:SS–MM:SS 時間區間）
    const isAgendaLike =
      /議程總覽|目錄|大綱/.test(joinedTight) ||
      (joinedWithSpace.match(/\d{1,2}:\d{2}\s*[–—\-~～]\s*\d{1,2}:\d{2}/g)?.length ?? 0) >= 2;

    if (!isAgendaLike) {
      const bracketMatch = probeText.match(/\[\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*\]/);
      if (bracketMatch) {
        return {
          detectedSeconds: parseTimeToSeconds(bracketMatch[1]),
          detectedKind: 'bracket'
        };
      }
    }

    // 3. 嘗試替無時間戳的封面／議程／總結頁提供簡短標題
    const firstChunk = normalizePdfText(rawItems.slice(0, 12).join(''))
      .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2');
    if (firstChunk && firstChunk.length >= 2) {
      const shortHead = firstChunk.split(/[。；]/)[0].trim().slice(0, 36);
      return {
        detectedSeconds: null,
        detectedKind: null,
        extractedTitle: shortHead || undefined
      };
    }
  } catch (e) {
    console.warn('PDF text extraction skipped for page:', e);
  }
  return { detectedSeconds: null, detectedKind: null };
}

/**
 * Converts a PDF file into an array of SlideItem objects by rendering each page to canvas.
 * Automatically detects embedded video timestamps (e.g., "影片 01:33" or "[01:33]") so slides
 * stay synced with the actual video timeline instead of being evenly divided.
 */
export async function convertPdfToSlides(
  file: File | ArrayBuffer,
  fileName = '簡報',
  totalDuration = 0,
  onProgress?: PDFProgressCallback
): Promise<SlideItem[]> {
  try {
    const arrayBuffer = file instanceof File ? await file.arrayBuffer() : file;
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;

    const baseName = fileName.replace(/\.[^/.]+$/, '');
    const renderedPages: {
      pageNum: number;
      imageUrl: string;
      meta: PdfPageMeta;
    }[] = [];

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      onProgress?.(pageNum, numPages, `正在轉換 PDF 投影片第 ${pageNum} / ${numPages} 頁...`);

      const page = await pdfDoc.getPage(pageNum);
      const meta = await extractPdfPageMeta(page);

      // Render at sharp HD resolution (target around 1600px width)
      const baseViewport = page.getViewport({ scale: 1.0 });
      const targetScale = Math.min(2.5, Math.max(1.0, 1600 / (baseViewport.width || 800)));
      const viewport = page.getViewport({ scale: targetScale });

      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      // Render page content
      await page.render({
        canvas,
        viewport
      }).promise;

      // Convert to efficient Blob URL instead of giant Base64 Data URL to save memory & JSON size
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
      );
      const imageUrl = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/jpeg', 0.88);

      renderedPages.push({ pageNum, imageUrl, meta });
    }

    const videoBadgeCount = renderedPages.filter((p) => p.meta.detectedKind === 'video_badge').length;
    const bracketCount = renderedPages.filter((p) => p.meta.detectedKind === 'bracket').length;
    const useVideoBadges = videoBadgeCount >= 2;
    const useBrackets = !useVideoBadges && bracketCount >= Math.max(2, Math.ceil(numPages * 0.5));
    const usePreciseTimestamps = useVideoBadges || useBrackets;
    const activeKind = useVideoBadges ? 'video_badge' : 'bracket';

    const targetDuration = totalDuration > 0 ? totalDuration : numPages * 20;
    const step = numPages > 1 ? targetDuration / numPages : 0;

    let firstIdx = -1;
    let lastIdx = -1;
    let lastTs = 0;

    if (usePreciseTimestamps) {
      renderedPages.forEach((p, idx) => {
        if (p.meta.detectedKind === activeKind && p.meta.detectedSeconds !== null) {
          if (firstIdx === -1) firstIdx = idx;
          lastIdx = idx;
          lastTs = Math.round(p.meta.detectedSeconds);
        }
      });
    }

    let runningTs = 0;
    const slides: SlideItem[] = renderedPages.map((p, idx) => {
      let timestamp: number;
      if (usePreciseTimestamps && firstIdx !== -1) {
        if (idx < firstIdx) {
          // 封面、議程等前置頁：固定於 00:00，讓播放起點對齊第 1 張內容頁
          timestamp = 0;
        } else if (idx <= lastIdx) {
          if (p.meta.detectedKind === activeKind && p.meta.detectedSeconds !== null) {
            runningTs = Math.max(runningTs, Math.round(p.meta.detectedSeconds));
          }
          timestamp = runningTs;
        } else {
          // 總結、結尾金句頁：排在最後一張內容頁之後，避免提前蓋掉最後一頁
          const remain = numPages - 1 - idx;
          const tailCandidate =
            totalDuration > lastTs + 2 ? Math.floor(totalDuration) - remain : lastTs + 1 + (idx - lastIdx - 1);
          runningTs = Math.max(lastTs + 1, runningTs + 1, tailCandidate);
          timestamp = runningTs;
        }
      } else {
        timestamp = Math.round((p.pageNum - 1) * step);
      }

      const title =
        usePreciseTimestamps && p.meta.extractedTitle
          ? p.meta.extractedTitle
          : `${baseName} - 第 ${p.pageNum} 頁`;

      return {
        id: `slide_${Date.now()}_${p.pageNum}`,
        pageNumber: p.pageNum,
        title,
        timestamp,
        imageUrl: p.imageUrl
      };
    });

    return slides;
  } catch (err: any) {
    console.error('PDF Conversion Error:', err);
    throw new Error(`PDF 解析失敗：${err.message || '檔案格式可能損毀或受密碼保護'}`);
  }
}
