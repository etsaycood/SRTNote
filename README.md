# SRTNote

純前端、零上傳的影音同步學習與筆記工作台。將本機或 YouTube 影音、投影片簡報、逐字稿、AI 重點摘要與互動心智圖整合在同一套時間軸上，所有資料預設留在瀏覽器本機處理。

[![React](https://img.shields.io/badge/React-19-1f2937?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-1f2937?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-1f2937?style=flat-square&logo=vite)](https://vite.dev/)
[![License](https://img.shields.io/badge/License-AGPL--3.0-1f2937?style=flat-square)](./LICENSE)

線上體驗：[https://etsaycood.github.io/SRTNote/](https://etsaycood.github.io/SRTNote/)

---

## 介面預覽

### 深色模式（研討學習版面）

![SRTNote 深色模式](docs/images/overview_dark.png)

### 淺色模式（研討學習版面）

![SRTNote 淺色模式](docs/images/overview_light.png)

### 經典四宮格（同步簡報與重點整理）

![SRTNote 經典四宮格](docs/images/layout_2x2.png)

---

## 核心功能

- **多面板時間軸同步**：點擊逐字稿、摘要時間膠囊或心智圖節點，即可跳轉至對應的影音秒數並自動切換簡報頁碼。
- **可自訂分頁工作台**：支援拖曳分頁合併、跨窗格重排、比例調整與四組預設版面（研討學習、經典四宮格、心智圖專注、筆記專注），另提供行動裝置精簡檢視。
- **本機資料夾與拖曳匯入**：可直接讀取整個專案資料夾（Chrome / Edge），或將影片、字幕、PDF 簡報、Markdown 筆記與設定檔一次拖進視窗載入。
- **YouTube 與字幕校對**：支援貼上 YouTube 網址、播放清單輪播、逐字稿即時搜尋、行內時間微調與 SRT / VTT 匯入匯出。
- **互動心智圖與 Markdown 筆記**：支援縮放、平移、階層展開、關鍵字高亮與 KaTeX 數學公式排版。
- **地端 AI 連線**：可串接 LM Studio、Ollama 或任何 OpenAI 相容端點，支援提示範本切換、自訂時間區間分析與串流輸出。
- **深淺色主題與雙語介面**：提供深色 / 淺色主題與繁體中文 / English 切換，並支援透過雲端分享連結（`?s=`）傳遞純文字筆記設定。

---

## 快速開始

### 1. 直接線上使用

開啟 [https://etsaycood.github.io/SRTNote/](https://etsaycood.github.io/SRTNote/) 即可瀏覽內建範例，或透過以下任一方式載入自己的內容：

- 點擊右上角 **開啟 / 匯入** → **讀取特定資料夾**（推薦，Chrome / Edge 可直接回寫 `sync_config.json`）。
- 直接將影音、字幕、PDF 簡報或 Markdown 檔案拖放至視窗內。
- 透過 **開啟 / 匯入** → **貼上 YouTube 網址** 載入線上影片。

### 2. 本機開發

需求：Node.js 20+ 與 npm。

```bash
git clone https://github.com/etsaycood/SRTNote.git
cd SRTNote
npm install
npm run dev
```

開發伺服器預設啟動於 `http://localhost:3000/`。建置生產版本：

```bash
npx tsc --noEmit
npm run build
```

---

## 建議的專案資料夾結構

讀取整個資料夾時，SRTNote 會自動依副檔名配對下列檔案：

```text
my-talk/
├── video.mp4            # 影片或音訊（.mp4, .webm, .mov, .mp3, .wav, .m4a）
├── transcript.srt       # 時間軸字幕（.srt, .vtt）
├── slides.pdf           # PDF 簡報，或改放多張圖片（.png, .jpg, .webp）
├── summary.md           # 重點整理（Markdown）
├── mindmap.md           # 心智圖語法（.mmd 或含 mindmap 區塊的 .md）
└── sync_config.json     # 專案狀態與簡報時間軸設定（儲存後自動產生）
```

> 若資料夾同時包含 `sync_config.json` 與 PDF 簡報，系統會優先保留 `sync_config.json` 中記錄的簡報時間軸，不會被 PDF 內容中的文字時間戳覆蓋。

---

## 鍵盤快捷鍵

在輸入框或文字編輯區內打字時，全域快捷鍵會自動暫停。

| 快捷鍵 | 功能 |
| :--- | :--- |
| `Space` / `K` | 播放 / 暫停影音 |
| `J` / `←` | 倒退 5 秒 |
| `L` / `→` | 快轉 5 秒 |
| `[` | 上一頁簡報 |
| `]` | 下一頁簡報 |
| `/` | 聚焦逐字稿搜尋欄 |
| `?` | 開啟 / 關閉快捷鍵說明視窗 |
| `Esc` | 關閉目前的對話框或選單 |

---

## 地端 AI 設定（LM Studio / Ollama）

1. 開啟右上角 **設定** → **AI 連線設定**。
2. 填入 OpenAI 相容 API Base URL，例如：
   - LM Studio：`http://localhost:1234/v1`
   - Ollama：`http://localhost:11434/v1`
3. 確認本機伺服器已啟用 **CORS**（跨來源請求），否則瀏覽器會攔截連線：
   - LM Studio：在 Local Server 設定開啟 `Enable CORS`。
   - Ollama：設定環境變數 `OLLAMA_ORIGINS=*` 後重啟服務。
4. 點擊 **測試連線 & 偵測模型**，選擇模型並儲存即可在「重點整理」面板執行摘要生成。

---

## 瀏覽器相容性與隱私

- **隱私原則**：影音檔案、字幕、簡報與筆記預設完全在瀏覽器本機處理，不會自動上傳至任何伺服器。只有在您主動點擊「分享」產生連結時，才會上傳純文字設定 JSON（不含本機影片或圖片）。
- **資料夾直讀與回寫**：依賴 File System Access API，完整支援 **Google Chrome** 與 **Microsoft Edge** 桌面版。
- **其他瀏覽器（Firefox / Safari / 行動裝置）**：請使用檔案選取、拖曳匯入與「導出」JSON 設定檔的方式操作。

---

## 附屬工具

- **Windows 影片壓縮工具**：[`tools/video-shrink/`](./tools/video-shrink/) — 針對簡報文字辨識與語音轉錄最佳化的本地批次壓縮腳本（需安裝 `ffmpeg`）。支援拖曳檔案或資料夾、依片長自動分配畫質，以及超過 98 MB 時的階梯補壓。

---

## 技術架構

- React 19 + TypeScript 7 + Vite 8
- Tailwind CSS（語意化 CSS 變數主題）
- Lucide Icons
- `pdfjs-dist`（瀏覽器端 PDF 簡報解析）
- `marked` + `marked-katex-extension` + `katex` + `DOMPurify`（安全 Markdown 與公式渲染）

---

## 授權與貢獻

本專案採用 [AGPL-3.0](./LICENSE) 授權。回報問題或提交 Pull Request 前，請參閱 [CONTRIBUTING.md](./CONTRIBUTING.md) 與 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。
