import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { Language } from '../utils/i18n';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang?: Language;
}

interface ShortcutRow {
  keys: string[];
  labelZh: string;
  labelEn: string;
}

const SHORTCUTS: ShortcutRow[] = [
  { keys: ['Space', 'K'], labelZh: '播放 / 暫停影音', labelEn: 'Play / Pause media' },
  { keys: ['J', '←'], labelZh: '倒退 5 秒', labelEn: 'Seek backward 5 seconds' },
  { keys: ['L', '→'], labelZh: '快轉 5 秒', labelEn: 'Seek forward 5 seconds' },
  { keys: ['['], labelZh: '切換至上一頁簡報', labelEn: 'Previous slide' },
  { keys: [']'], labelZh: '切換至下一頁簡報', labelEn: 'Next slide' },
  { keys: ['/'], labelZh: '聚焦逐字稿搜尋欄', labelEn: 'Focus transcript search' },
  { keys: ['?'], labelZh: '開啟 / 關閉快捷鍵說明', labelEn: 'Toggle shortcuts guide' },
  { keys: ['Esc'], labelZh: '關閉目前的對話框或選單', labelEn: 'Close active dialog or menu' }
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  isOpen,
  onClose,
  lang = 'zh'
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'en' ? 'Keyboard Shortcuts' : '鍵盤快捷鍵'}
        className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Keyboard className="w-4 h-4 text-blue-400" />
            <span>{lang === 'en' ? 'Keyboard Shortcuts' : '鍵盤快捷鍵'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close' : '關閉'}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 divide-y divide-slate-800/80">
          {SHORTCUTS.map((row) => (
            <div
              key={row.labelEn}
              className="flex items-center justify-between gap-4 py-2.5 text-xs"
            >
              <span className="text-slate-300">
                {lang === 'en' ? row.labelEn : row.labelZh}
              </span>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {row.keys.map((key, idx) => (
                  <React.Fragment key={key}>
                    {idx > 0 && <span className="text-slate-500 text-[10px]">/</span>}
                    <kbd className="min-w-[1.6rem] px-1.5 py-0.5 text-center font-mono text-[11px] font-medium bg-slate-800 border border-slate-700 rounded text-slate-200">
                      {key}
                    </kbd>
                  </React.Fragment>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 text-[11px] text-slate-400">
          {lang === 'en'
            ? 'Shortcuts are paused while typing in an input or editor.'
            : '在輸入框或文字編輯區內打字時，全域快捷鍵會自動暫停。'}
        </div>
      </div>
    </div>
  );
};
