# SRTNote 影片壓縮工具（Windows 版）

專為簡報文字辨識、AI 重點整理與 Whisper 語音轉錄最佳化的 Windows 批次壓縮工具。保留簡報畫面銳利度與清晰人聲，同時大幅縮小講座／會議錄影體積。

## 環境需求

- Windows 10 / 11（內建 PowerShell 5.1）
- `ffmpeg` 與 `ffprobe`：

```powershell
winget install Gyan.FFmpeg
```

## 使用方式

### 1. 拖曳壓縮（推薦）

直接將單一影片、多部影片或整個資料夾拖曳到 `shrink_video.bat` 上，依提示選擇壓縮模式即可。支援 `.mp4`、`.mkv`、`.mov`、`.webm`、`.m4v`、`.avi`、`.ts`。

### 2. 雙擊開啟

直接雙擊 `shrink_video.bat`，會跳出視窗讓你選擇多個影片檔案或整個資料夾（自動掃描子資料夾）。

### 3. 命令列參數

也可以直接呼叫 `shrink_for_srtnote.ps1`：

```powershell
# 自動模式（預設上限 98 MB）
powershell -NoProfile -ExecutionPolicy Bypass -File .\shrink_for_srtnote.ps1 -Preset auto .\lecture.mp4

# 手動指定預設 2 與 95 MB 上限，執行後不暫停
powershell -NoProfile -ExecutionPolicy Bypass -File .\shrink_for_srtnote.ps1 -Preset 2 -MaxSizeMB 95 -NoPause .\lecture.mp4
```

| 參數 | 說明 |
| :--- | :--- |
| `-Preset` | `auto`（依片長自動分配）或手動 `1` / `2` / `3` / `4` |
| `-MaxSizeMB` | 檔案大小上限（預設 `98` MB；設為 `0` 代表不限大小） |
| `-NoPause` | 執行結束後不等待按鍵 |

## 壓縮模式與預設規格

### 自動模式（`[A]`）

依每支影片的片長自動挑選最合適的畫質設定，並在輸出超過上限時才啟動補壓：

| 片長 | 套用預設 | 規格 |
| :--- | :--- | :--- |
| `< 60` 分鐘 | 高畫質細字版（`1`） | `1600px` / `2 fps` / `CRF 23` / `24kHz 64k` 單聲道 |
| `60–150` 分鐘 | AI 最佳平衡（`2`） | `1280px` / `2 fps` / `CRF 26` / `24kHz 48k` 單聲道 |
| `> 150` 分鐘 | 長片省空間版（`3`） | `1280px` / `2 fps` / `CRF 26` / `16kHz 32k` 單聲道 |

### 手動模式（`[M]`）

| 編號 | 名稱 | 適用情境 | 規格 |
| :--- | :--- | :--- | :--- |
| `1` | 高畫質細字版 | 短片、程式碼、密集表格 | `1600px` / `2 fps` / `CRF 23` / `24kHz 64k` |
| `2` | AI 最佳平衡 | 一般講座錄影 | `1280px` / `2 fps` / `CRF 26` / `24kHz 48k` |
| `3` | 長片省空間版 | 2.5 小時以上會議錄影 | `1280px` / `2 fps` / `CRF 26` / `16kHz 32k` |
| `4` | 動態操作版 | 滑鼠操作、介面動畫示範 | `1280px` / `10 fps` / `CRF 25` / `24kHz 48k` |

### 超過上限時的自動補壓階梯

當輸出檔案超過 `-MaxSizeMB`（預設 `98 MB`）時，工具會依序執行下列補壓步驟，並於達標時立刻停止（優先不動畫質，只降音訊）：

1. 影像直接複製（`-c:v copy`），音訊降至 `32k` / `16kHz` 單聲道（僅在原音訊高於 `32k` 時執行）。
2. 影像直接複製（`-c:v copy`），音訊降至 `24k` / `16kHz` 單聲道（僅在原音訊高於 `24k` 時執行）。
3. 影像重壓為 `1080px` / `1 fps` / `CRF 28`，音訊 `24k` / `16kHz` 單聲道。

## 輸出位置

所有操作皆保留原始檔案不覆蓋；若目標檔已存在且大於 `1 KB` 會自動略過：

- **拖曳或選取影片檔**：輸出至同目錄下的 `_compressed_for_ai/`。
- **拖曳或選取資料夾**：輸出至同層的 `<資料夾名稱>_compressed/`，並保留原本的子資料夾結構。
