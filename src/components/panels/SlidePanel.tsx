import React, { useState } from 'react';
import { SlideItem } from '../../types';
import { formatTime } from '../../utils/timeFormatter';
import {
  Presentation,
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
  X,
  Upload,
  CalendarCheck,
  Edit3,
  GripVertical,
  Loader2,
  FileText,
  Link2,
  Unlink
} from 'lucide-react';
import { Language, t } from '../../utils/i18n';

interface SlidePanelProps {
  slides: SlideItem[];
  currentSlideIndex: number;
  currentTime: number;
  onSelectSlide: (index: number) => void;
  onSyncCurrentTime: () => void;
  onOpenTimelineModal: () => void;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  onClose?: () => void;
  onUploadSlides: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isConvertingPdf?: boolean;
  pdfProgress?: string;
  onDropFiles?: (files: FileList) => void;
  isSlideSyncEnabled?: boolean;
  onToggleSlideSync?: () => void;
  currentMediaId?: string;
  lang?: Language;
}

export const SlidePanel: React.FC<SlidePanelProps> = ({
  slides,
  currentSlideIndex,
  currentTime,
  onSelectSlide,
  onSyncCurrentTime,
  onOpenTimelineModal,
  isMaximized,
  onToggleMaximize,
  onClose,
  onUploadSlides,
  isConvertingPdf = false,
  pdfProgress = '',
  onDropFiles,
  isSlideSyncEnabled = true,
  onToggleSlideSync,
  currentMediaId,
  lang = 'zh'
}) => {
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const currentSlide = slides[currentSlideIndex] || slides[0];
  const hasSlides = slides && slides.length > 0;

  const handlePrev = () => {
    if (currentSlideIndex > 0) {
      onSelectSlide(currentSlideIndex - 1);
    }
  };

  const handleNext = () => {
    if (currentSlideIndex < slides.length - 1) {
      onSelectSlide(currentSlideIndex + 1);
    }
  };

  return (
    <div className="relative w-full h-full bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {/* Fixed slim sub-header (never overlaps slides) */}
      <div className="panel-subheader">
        <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
          <div className="flex items-center gap-1.5 legacy-title-badge">
            <span title="拖曳以調換位置" className="cursor-grab active:cursor-grabbing flex items-center">
              <GripVertical className="w-3.5 h-3.5 text-slate-500 hover:text-slate-300" />
            </span>
            <Presentation className="w-3.5 h-3.5 text-blue-400" />
            <span className="text-xs font-semibold text-slate-200">
              {t('panel_slides', lang)}
            </span>
          </div>

          {hasSlides && (
            <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
              {currentSlideIndex + 1} / {slides.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {hasSlides && (
            <>
              <button
                onClick={handlePrev}
                disabled={currentSlideIndex === 0}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 transition-colors"
                title={lang === 'en' ? 'Previous slide' : '上一頁'}
                aria-label={lang === 'en' ? 'Previous slide' : '上一頁'}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleNext}
                disabled={currentSlideIndex === slides.length - 1}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 transition-colors"
                title={lang === 'en' ? 'Next slide' : '下一頁'}
                aria-label={lang === 'en' ? 'Next slide' : '下一頁'}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {hasSlides && onToggleSlideSync && (
            <button
              type="button"
              onClick={onToggleSlideSync}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                isSlideSyncEnabled
                  ? 'text-emerald-400 hover:bg-emerald-500/15'
                  : 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
              }`}
              title={isSlideSyncEnabled ? '簡報隨影音時間自動同步中，點擊可暫停同步' : '簡報已暫停同步，點擊恢復隨影音時間自動翻頁'}
            >
              {isSlideSyncEnabled ? <Link2 className="w-3 h-3" /> : <Unlink className="w-3 h-3" />}
              <span className="hidden sm:inline">{isSlideSyncEnabled ? (lang === 'en' ? 'Synced' : '同步中') : (lang === 'en' ? 'Paused' : '已暫停')}</span>
            </button>
          )}

          {hasSlides && (
            <button
              onClick={onSyncCurrentTime}
              className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono text-blue-400 hover:bg-blue-500/15 transition-colors"
              title="將當前播放秒數設定為此頁簡報的起始時間點"
            >
              <CalendarCheck className="w-3 h-3" />
              <span>{formatTime(currentTime)}</span>
            </button>
          )}

          <button
            onClick={onOpenTimelineModal}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title={t('timeline', lang)}
          >
            <Edit3 className="w-3 h-3" />
            <span className="hidden sm:inline">{t('timeline', lang)}</span>
          </button>

          <label className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors" title={t('uploadSlides', lang)}
            aria-label={t('uploadSlides', lang)}>
            <Upload className="w-3.5 h-3.5" />
            <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={onUploadSlides} className="hidden" />
          </label>

          <div className="flex items-center gap-0.5 pl-1 border-l border-slate-800 legacy-window-ctrl">
            <button
              onClick={onToggleMaximize}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title={isMaximized ? t('restoreWindow', lang) : t('maximizeWindow', lang)}
              aria-label={isMaximized ? t('restoreWindow', lang) : t('maximizeWindow', lang)}
            >
              {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
                title={t('closePanel', lang)}
                aria-label={t('closePanel', lang)}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Slide Viewer */}
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            e.stopPropagation();
            setIsDragOverFile(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            e.stopPropagation();
            setIsDragOverFile(false);
          }
        }}
        onDrop={(e) => {
          if (e.dataTransfer.types.includes('Files') && e.dataTransfer.files.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            setIsDragOverFile(false);
            onDropFiles?.(e.dataTransfer.files);
          }
        }}
        className="relative flex-1 min-h-0 w-full flex items-center justify-center bg-slate-950 p-4 overflow-hidden select-none"
      >
        {/* Drag-over overlay */}
        {isDragOverFile && (
          <div className="absolute inset-0 z-40 bg-blue-600/30 backdrop-blur-sm border-2 border-dashed border-blue-400 rounded-2xl flex flex-col items-center justify-center pointer-events-none animate-fade-in">
            <Upload className="w-10 h-10 text-blue-300 animate-bounce mb-2" />
            <span className="text-white font-bold text-sm">放開滑鼠以載入 PDF 簡報或圖片投影片</span>
          </div>
        )}

        {isConvertingPdf ? (
          /* PDF Parsing / Conversion in progress */
          <div className="flex flex-col items-center justify-center p-8 text-center animate-fade-in">
            <div className="w-16 h-16 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center mb-4 text-blue-400">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <h4 className="font-bold text-white text-sm mb-1">正在解析 PDF 簡報</h4>
            <p className="text-xs text-blue-300 font-mono mb-3">{pdfProgress || '正在逐頁轉為高解析投影片...'}</p>
            <div className="w-52 h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 animate-pulse w-full"></div>
            </div>
          </div>
        ) : hasSlides && currentSlide ? (
          <div className="relative w-full h-full max-w-4xl flex flex-col items-center justify-center">
            {currentSlide.imageUrl ? (
              <img
                src={currentSlide.imageUrl}
                alt={currentSlide.title || `Slide ${currentSlide.pageNumber}`}
                className="max-h-full max-w-full object-contain rounded-xl shadow-2xl border border-slate-800"
              />
            ) : (
              /* Fallback slide layout */
              <div className="w-full h-full max-h-[380px] bg-slate-900 border border-slate-700/80 rounded-2xl p-8 flex flex-col justify-between shadow-2xl">
                <div>
                  <span className="text-xs uppercase font-bold text-blue-400 bg-blue-950/60 px-2.5 py-1 rounded-full border border-blue-800/40">
                    Slide {currentSlide.pageNumber}
                  </span>
                  <h3 className="text-2xl font-bold text-white mt-4">{currentSlide.title}</h3>
                  <p className="text-sm text-slate-400 mt-2">{currentSlide.notes || '暫無額外備註'}</p>
                </div>
                <div className="flex justify-between items-center text-xs text-slate-500 border-t border-slate-800 pt-3">
                  <span>設定觸發時間：{formatTime(currentSlide.timestamp)}</span>
                  <span>SRTNote Studio</span>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Empty slides state */
          <div className="flex flex-col items-center justify-center text-slate-400 p-8 text-center max-w-sm">
            <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mb-4 text-blue-400">
              <Presentation className="w-8 h-8" />
            </div>
            <h4 className="font-semibold text-slate-200 mb-1">
              {currentMediaId ? `尚未為影片 (${currentMediaId}) 上傳簡報` : '未載入簡報'}
            </h4>
            <p className="text-xs text-slate-400 mb-4">
              支援上傳 <strong>PDF 簡報檔案</strong> 或投影片圖片，系統將在播放到指定時間自動翻頁同步。
            </p>
            <label className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-lg shadow-blue-600/20 transition-all">
              <Upload className="w-3.5 h-3.5" /> 選擇 PDF 簡報或圖片
              <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={onUploadSlides} className="hidden" />
            </label>
          </div>
        )}

      </div>
    </div>
  );
};
