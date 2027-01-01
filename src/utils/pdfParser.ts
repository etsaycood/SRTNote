import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { SlideItem } from '../types';
import { parseTimeToSeconds } from './timeFormatter';

// Set up PDF.js worker
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
}

export type PDFProgressCallback = (current: number, total: number, message: string) => void;

export interface ParsedPdfPageMeta {
  detectedSeconds: number | null;
  detectedKind: 'video_badge' | 'bracket' | null;
  extractedTitle?: string;
  contentSlideIndex?: number;
  contentSlideTotal?: number;
  isOverviewPage?: boolean;
}

export interface PdfSlideWithMeta extends SlideItem {
  _meta?: ParsedPdfPageMeta;
}

const OVERVIEW_HEADER_RE =
  /議程總覽|本日議程|課程議程|核心總結|全場總結|重點總覽|章節總覽|總結與|目錄|大綱|agenda|executive\s*summary/i;

/**
 * 修正 PDF 文字層中常見的康熙部首字與多餘空白
 * （例如 Windows 列印輸出常見的 ⼤ -> 大、⾴ -> 頁、⿁ -> 鬼）
 */
function normalizePdfText(raw: string): string {
  return raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
}

function extractShortHeaderTitle(rawItems: string[]): string | undefined {
  const firstChunk = normalizePdfText(rawItems.slice(0, 12).join(''))
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2');
  if (firstChunk && firstChunk.length >= 2) {
    const shortHead = firstChunk.split(/[。；]/)[0].trim().slice(0, 36);
    return shortHead || undefined;
  }
  return undefined;
}

function countDistinctTimestamps(text: string): number {
  const matches = text.match(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g) || [];
  return new Set(matches).size;
}

/**
 * 純文字解析單頁 PDF 中繼資料（可獨立單元測試）：
 * 1. 優先精準匹配 DeskTool 內容投影片頁首：「02/31 標題 影片 01:33」
 * 2. 排除議程／目錄／核心總結與多時間戳總覽頁，避免內文後段時間點覆蓋整條時間軸
 * 3. 其餘頁面僅在單一時間戳時採用「影片 MM:SS」或「[MM:SS]」
 */
export function parsePdfPageMetaFromText(rawItems: string[]): ParsedPdfPageMeta {
  const cleanedItems = rawItems
    .map((it) => String(it || ''))
    .filter((s) => s.length > 0);
  if (cleanedItems.length === 0) {
    return { detectedSeconds: null, detectedKind: null };
  }

  const joinedWithSpace = normalizePdfText(cleanedItems.join(' '));
  const joinedTight = normalizePdfText(cleanedItems.join(''));
  const probeText = joinedWithSpace;

  // 1. 優先匹配 DeskTool 內容投影片頁首：「02/31 Henry Hu 標題 影片 01:33」
  const headerBadgeMatch =
    probeText.match(/(\d{1,3})\s*\/\s*(\d{1,3})\s+(.+?)\s+影片\s*(\d{1,2}:\d{2}(?::\d{2})?)/) ||
    joinedTight.match(/(\d{1,3})\/(\d{1,3})(.+?)影片(\d{1,2}:\d{2}(?::\d{2})?)/);
  if (headerBadgeMatch) {
    const idx = parseInt(headerBadgeMatch[1], 10);
    const total = parseInt(headerBadgeMatch[2], 10);
    if (idx >= 1 && total >= 1 && idx <= total) {
      const sec = parseTimeToSeconds(headerBadgeMatch[4]);
      const cleanTitle = normalizePdfText(headerBadgeMatch[3]).replace(/\s+(?=[A-Za-z0-9])/g, ' ');
      const compactTitle = cleanTitle.replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2');
      return {
        detectedSeconds: sec,
        detectedKind: 'video_badge',
        extractedTitle: `${idx}/${total} ${compactTitle}`.slice(0, 56).trim(),
        contentSlideIndex: idx,
        contentSlideTotal: total,
        isOverviewPage: false
      };
    }
  }

  // 2. 排除議程／目錄／核心總結與多時間戳總覽頁（必須在一般時間戳比對前執行）
  const headerProbe = joinedTight.slice(0, 80);
  const rangeCount =
    probeText.match(/\d{1,2}:\d{2}(?::\d{2})?\s*[–—\-~～]\s*\d{1,2}:\d{2}(?::\d{2})?/g)?.length ?? 0;
  const distinctTsCount = countDistinctTimestamps(probeText);
  const isOverviewPage =
    OVERVIEW_HEADER_RE.test(headerProbe) ||
    rangeCount >= 2 ||
    distinctTsCount >= 2;

  if (isOverviewPage) {
    return {
      detectedSeconds: null,
      detectedKind: null,
      extractedTitle: extractShortHeaderTitle(cleanedItems),
      isOverviewPage: true
    };
  }

  // 3. 一般「影片 MM:SS」徽章（僅單一時間戳且非總覽頁）
  const videoBadgeMatch =
    probeText.match(/影片\s*(\d{1,2}:\d{2}(?::\d{2})?)/) ||
    joinedTight.match(/影片(\d{1,2}:\d{2}(?::\d{2})?)/);
  if (videoBadgeMatch) {
    return {
      detectedSeconds: parseTimeToSeconds(videoBadgeMatch[1]),
      detectedKind: 'video_badge',
      extractedTitle: extractShortHeaderTitle(cleanedItems),
      isOverviewPage: false
    };
  }

  // 4. 一般「[MM:SS]」方括號時間戳（僅單一時間戳且非總覽頁）
  const bracketMatch = probeText.match(/\[\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*\]/);
  if (bracketMatch) {
    return {
      detectedSeconds: parseTimeToSeconds(bracketMatch[1]),
      detectedKind: 'bracket',
      extractedTitle: extractShortHeaderTitle(cleanedItems),
      isOverviewPage: false
    };
  }

  // 5. 無時間戳頁面仍嘗試擷取簡短標題
  return {
    detectedSeconds: null,
    detectedKind: null,
    extractedTitle: extractShortHeaderTitle(cleanedItems),
    isOverviewPage: false
  };
}

/**
 * 從 PDF 單頁文字層擷取內嵌的影片時間戳與乾淨標題。
 */
async function extractPdfPageMeta(page: any): Promise<ParsedPdfPageMeta> {
  try {
    const tc = await page.getTextContent();
    const rawItems = (tc.items || []).map((it: any) => String(it.str || ''));
    return parsePdfPageMetaFromText(rawItems);
  } catch (e) {
    console.warn('PDF text extraction skipped for page:', e);
  }
  return { detectedSeconds: null, detectedKind: null };
}

/**
 * 以最長非遞減子序列（LNDS）濾除跳突的離群時間戳，
 * 避免前頁誤抓到後段章節時間（如核心總結提及 [55:06]）把後續全部頁面卡死。
 * 同長度時優先保留起始時間較小（較貼近影片開頭）的子序列。
 */
export function filterMonotonicOutliers(
  points: { idx: number; sec: number }[]
): Map<number, number> {
  const result = new Map<number, number>();
  const n = points.length;
  if (n === 0) return result;
  if (n === 1) {
    result.set(points[0].idx, points[0].sec);
    return result;
  }

  const dpLen = new Array<number>(n).fill(1);
  const dpStartSec = points.map((p) => p.sec);
  const prev = new Array<number>(n).fill(-1);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (points[j].sec <= points[i].sec) {
        const candLen = dpLen[j] + 1;
        const candStart = dpStartSec[j];
        if (
          candLen > dpLen[i] ||
          (candLen === dpLen[i] && candStart < dpStartSec[i])
        ) {
          dpLen[i] = candLen;
          dpStartSec[i] = candStart;
          prev[i] = j;
        }
      }
    }
  }

  let bestIdx = 0;
  for (let i = 1; i < n; i++) {
    if (
      dpLen[i] > dpLen[bestIdx] ||
      (dpLen[i] === dpLen[bestIdx] && dpStartSec[i] < dpStartSec[bestIdx])
    ) {
      bestIdx = i;
    }
  }

  let cur = bestIdx;
  while (cur !== -1) {
    result.set(points[cur].idx, points[cur].sec);
    cur = prev[cur];
  }
  return result;
}

/**
 * 依據各頁解析出的 meta 分配單調遞增且不被離群值綁架的時間戳。
 */
export function assignPdfPageTimestamps(
  pages: { pageNum: number; meta: ParsedPdfPageMeta }[],
  totalDuration = 0
): { timestamps: number[]; usePreciseTimestamps: boolean } {
  const numPages = pages.length;
  if (numPages === 0) {
    return { timestamps: [], usePreciseTimestamps: false };
  }

  const videoBadgeCount = pages.filter((p) => p.meta.detectedKind === 'video_badge').length;
  const bracketCount = pages.filter((p) => p.meta.detectedKind === 'bracket').length;
  const useVideoBadges = videoBadgeCount >= 2;
  const useBrackets = !useVideoBadges && bracketCount >= Math.max(2, Math.ceil(numPages * 0.5));
  const usePreciseTimestamps = useVideoBadges || useBrackets;
  const activeKind = useVideoBadges ? 'video_badge' : 'bracket';

  const targetDuration = totalDuration > 0 ? totalDuration : numPages * 20;
  const step = numPages > 1 ? targetDuration / numPages : 0;

  if (!usePreciseTimestamps) {
    return {
      timestamps: pages.map((p) => Math.round((p.pageNum - 1) * step)),
      usePreciseTimestamps: false
    };
  }

  const candidatePoints: { idx: number; sec: number }[] = [];
  pages.forEach((p, idx) => {
    if (
      p.meta.detectedKind === activeKind &&
      p.meta.detectedSeconds !== null &&
      Number.isFinite(p.meta.detectedSeconds) &&
      p.meta.detectedSeconds >= 0
    ) {
      candidatePoints.push({ idx, sec: Math.round(p.meta.detectedSeconds) });
    }
  });

  const inliers = filterMonotonicOutliers(candidatePoints);
  if (inliers.size === 0) {
    return {
      timestamps: pages.map((p) => Math.round((p.pageNum - 1) * step)),
      usePreciseTimestamps: false
    };
  }

  const sortedInlierIdxs = Array.from(inliers.keys()).sort((a, b) => a - b);
  const firstIdx = sortedInlierIdxs[0];
  const lastIdx = sortedInlierIdxs[sortedInlierIdxs.length - 1];
  const lastTs = inliers.get(lastIdx)!;

  let runningTs = 0;
  const timestamps = pages.map((_, idx) => {
    if (idx < firstIdx) {
      return 0;
    }
    if (idx <= lastIdx) {
      const inlierTs = inliers.get(idx);
      if (inlierTs !== undefined) {
        runningTs = Math.max(runningTs, inlierTs);
      }
      return runningTs;
    }
    // 尾頁（如結尾總結／金句）：排在最後一張內容頁之後，並尊重影片全長上限
    const offset = idx - lastIdx;
    const remain = numPages - 1 - idx;
    const tailCandidate =
      totalDuration > lastTs + 2
        ? Math.min(Math.floor(totalDuration) - remain, lastTs + offset)
        : lastTs + offset;
    runningTs = Math.max(lastTs + 1, runningTs + 1, tailCandidate);
    if (totalDuration > 0) {
      runningTs = Math.min(Math.floor(totalDuration), runningTs);
    }
    return runningTs;
  });

  return { timestamps, usePreciseTimestamps: true };
}

function stripMeta(slide: PdfSlideWithMeta): SlideItem {
  const { _meta: _ignored, ...clean } = slide;
  return clean;
}

/**
 * 將渲染後的 PDF 投影片與既有的 sync_config.json slides 合併，
 * 優先保留 sync_config.json 內已校正好的時間軸、標題與筆記。
 */
export function mergePdfSlidesWithConfig(
  pdfSlides: PdfSlideWithMeta[],
  configSlides: SlideItem[],
  effectiveDuration = 0
): SlideItem[] {
  if (!configSlides || configSlides.length === 0) {
    return pdfSlides.map(stripMeta);
  }
  if (pdfSlides.length === 0) {
    return [];
  }

  const hasValidConfigTimestamps =
    configSlides.some((s, idx) => idx > 0 && Number.isFinite(s.timestamp) && s.timestamp > 0) ||
    configSlides.length === 1;

  if (!hasValidConfigTimestamps) {
    return pdfSlides.map(stripMeta);
  }

  // 策略 1：頁數完全 1:1 對應 — 100% 沿用 sync_config.json 的時間軸、標題、筆記與 ID
  if (pdfSlides.length === configSlides.length) {
    return pdfSlides.map((ps, idx) => {
      const cs = configSlides[idx];
      return {
        ...cs,
        id: cs.id || ps.id,
        pageNumber: cs.pageNumber || ps.pageNumber,
        title: cs.title || ps.title,
        timestamp: Number.isFinite(cs.timestamp) ? cs.timestamp : ps.timestamp,
        imageUrl: ps.imageUrl || cs.imageUrl
      };
    });
  }

  // 策略 2：DeskTool PDF（封面 + 議程 + N 頁內容頁 + 總結）透過「02/31」頁碼徽章精準對應 configSlides[k-1]
  const contentMatchedCount = pdfSlides.filter((ps) => {
    const k = ps._meta?.contentSlideIndex;
    return typeof k === 'number' && k >= 1 && k <= configSlides.length;
  }).length;

  if (contentMatchedCount >= 2) {
    const matchByPdfIdx = new Map<number, SlideItem>();
    pdfSlides.forEach((ps, idx) => {
      const k = ps._meta?.contentSlideIndex;
      if (typeof k === 'number' && k >= 1 && k <= configSlides.length) {
        matchByPdfIdx.set(idx, configSlides[k - 1]);
      }
    });
    const matchedIdxs = Array.from(matchByPdfIdx.keys()).sort((a, b) => a - b);
    const firstIdx = matchedIdxs[0];
    const lastIdx = matchedIdxs[matchedIdxs.length - 1];
    const lastMatchedTs = Math.round(matchByPdfIdx.get(lastIdx)!.timestamp);

    let runningTs = 0;
    return pdfSlides.map((ps, idx) => {
      const matched = matchByPdfIdx.get(idx);
      if (matched) {
        const ts = Number.isFinite(matched.timestamp) ? matched.timestamp : ps.timestamp;
        runningTs = Math.max(runningTs, Math.round(ts));
        return {
          ...matched,
          id: matched.id || ps.id,
          pageNumber: ps.pageNumber,
          title: matched.title || ps.title,
          timestamp: ts,
          imageUrl: ps.imageUrl || matched.imageUrl
        };
      }
      if (idx < firstIdx) {
        return { ...stripMeta(ps), timestamp: 0 };
      }
      if (idx <= lastIdx) {
        return { ...stripMeta(ps), timestamp: runningTs };
      }
      const offset = idx - lastIdx;
      const tailTs =
        effectiveDuration > 0
          ? Math.min(Math.floor(effectiveDuration), lastMatchedTs + offset)
          : lastMatchedTs + offset;
      runningTs = Math.max(lastMatchedTs + 1, runningTs + 1, tailTs);
      if (effectiveDuration > 0) {
        runningTs = Math.min(Math.floor(effectiveDuration), runningTs);
      }
      return { ...stripMeta(ps), timestamp: runningTs };
    });
  }

  // 策略 3：依 pageNumber 對應 configSlides（至少匹配 2 頁）
  const configByPage = new Map<number, SlideItem>();
  configSlides.forEach((cs) => {
    if (typeof cs.pageNumber === 'number' && !configByPage.has(cs.pageNumber)) {
      configByPage.set(cs.pageNumber, cs);
    }
  });
  const pageMatchedIdxs = pdfSlides
    .map((ps, idx) => (configByPage.has(ps.pageNumber) ? idx : -1))
    .filter((idx) => idx >= 0);

  if (pageMatchedIdxs.length >= 2) {
    const firstIdx = pageMatchedIdxs[0];
    const lastIdx = pageMatchedIdxs[pageMatchedIdxs.length - 1];
    const lastMatchedTs = Math.round(configByPage.get(pdfSlides[lastIdx].pageNumber)!.timestamp);

    let runningTs = 0;
    return pdfSlides.map((ps, idx) => {
      const matched = configByPage.get(ps.pageNumber);
      if (matched) {
        const ts = Number.isFinite(matched.timestamp) ? matched.timestamp : ps.timestamp;
        runningTs = Math.max(runningTs, Math.round(ts));
        return {
          ...matched,
          id: matched.id || ps.id,
          pageNumber: ps.pageNumber,
          title: matched.title || ps.title,
          timestamp: ts,
          imageUrl: ps.imageUrl || matched.imageUrl
        };
      }
      if (idx < firstIdx) {
        return { ...stripMeta(ps), timestamp: 0 };
      }
      if (idx <= lastIdx) {
        return { ...stripMeta(ps), timestamp: runningTs };
      }
      const offset = idx - lastIdx;
      const tailTs =
        effectiveDuration > 0
          ? Math.min(Math.floor(effectiveDuration), lastMatchedTs + offset)
          : lastMatchedTs + offset;
      runningTs = Math.max(lastMatchedTs + 1, runningTs + 1, tailTs);
      if (effectiveDuration > 0) {
        runningTs = Math.min(Math.floor(effectiveDuration), runningTs);
      }
      return { ...stripMeta(ps), timestamp: runningTs };
    });
  }

  return pdfSlides.map(stripMeta);
}

/**
 * Converts a PDF file into an array of SlideItem objects by rendering each page to canvas.
 * When existingConfigSlides is provided (e.g. from sync_config.json), its timestamps are preserved
 * as the authoritative timeline while binding the rendered PDF page images.
 */
export async function convertPdfToSlides(
  file: File | ArrayBuffer,
  fileName = '簡報',
  totalDuration = 0,
  onProgress?: PDFProgressCallback,
  existingConfigSlides?: SlideItem[]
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
      meta: ParsedPdfPageMeta;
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

    const { timestamps, usePreciseTimestamps } = assignPdfPageTimestamps(renderedPages, totalDuration);

    const pdfSlidesWithMeta: PdfSlideWithMeta[] = renderedPages.map((p, idx) => {
      const title =
        usePreciseTimestamps && p.meta.extractedTitle
          ? p.meta.extractedTitle
          : `${baseName} - 第 ${p.pageNum} 頁`;

      return {
        id: `slide_${Date.now()}_${p.pageNum}`,
        pageNumber: p.pageNum,
        title,
        timestamp: timestamps[idx],
        imageUrl: p.imageUrl,
        _meta: p.meta
      };
    });

    if (existingConfigSlides && existingConfigSlides.length > 0) {
      return mergePdfSlidesWithConfig(pdfSlidesWithMeta, existingConfigSlides, totalDuration);
    }

    return pdfSlidesWithMeta.map(stripMeta);
  } catch (err: any) {
    console.error('PDF Conversion Error:', err);
    throw new Error(`PDF 解析失敗：${err.message || '檔案格式可能損毀或受密碼保護'}`);
  }
}
