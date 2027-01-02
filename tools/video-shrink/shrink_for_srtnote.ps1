param(
    [string]$Preset = "",
    [string]$ListFile = "",
    [double]$MaxSizeMB = 98,
    [switch]$NoPause,
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$InputPaths
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$VideoExts = @(".mp4", ".mkv", ".mov", ".webm", ".m4v", ".avi", ".ts")

function Write-Header {
    Write-Host "==========================================================" -ForegroundColor Cyan
    Write-Host "  SRTNote 影片壓縮工具（Windows 版）" -ForegroundColor Cyan
    Write-Host "  專為簡報文字辨識、AI 重點整理與 Whisper 語音轉錄最佳化" -ForegroundColor DarkCyan
    Write-Host "==========================================================" -ForegroundColor Cyan
    Write-Host ""
}

function Find-Ffmpeg {
    $cmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) { return $cmd.Source }
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\ffmpeg.exe"),
        "C:\ffmpeg\bin\ffmpeg.exe",
        "C:\Program Files\ffmpeg\bin\ffmpeg.exe"
    )
    foreach ($p in $candidates) {
        if ($p -and (Test-Path -LiteralPath $p)) { return $p }
    }
    return $null
}

function Find-Ffprobe([string]$FfmpegPath) {
    $cmd = Get-Command ffprobe -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) { return $cmd.Source }
    if ($FfmpegPath) {
        $dir = Split-Path -Path $FfmpegPath -Parent
        $sibling = Join-Path $dir "ffprobe.exe"
        if (Test-Path -LiteralPath $sibling) { return $sibling }
    }
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\ffprobe.exe"),
        "C:\ffmpeg\bin\ffprobe.exe",
        "C:\Program Files\ffmpeg\bin\ffprobe.exe"
    )
    foreach ($p in $candidates) {
        if ($p -and (Test-Path -LiteralPath $p)) { return $p }
    }
    return $null
}

function Get-VideoDurationSec([string]$FfprobePath, [string]$VideoPath) {
    if (-not $FfprobePath -or -not (Test-Path -LiteralPath $VideoPath)) { return 0.0 }
    try {
        $out = & $FfprobePath -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 $VideoPath 2>$null
        if ($LASTEXITCODE -eq 0 -and $out) {
            $firstLine = ($out | Select-Object -First 1).ToString().Trim()
            $val = 0.0
            if ([double]::TryParse($firstLine, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$val)) {
                return [math]::Max(0.0, $val)
            }
        }
    } catch {}
    return 0.0
}

function Format-Duration([double]$Seconds) {
    if ($Seconds -le 0) { return "未知片長" }
    $ts = [TimeSpan]::FromSeconds([math]::Round($Seconds))
    return ("{0:00}:{1:00}:{2:00}" -f [int]$ts.TotalHours, $ts.Minutes, $ts.Seconds)
}

function Format-Bytes([long]$Bytes) {
    if ($Bytes -ge 1GB) { return ("{0:N2} GB" -f ($Bytes / 1GB)) }
    if ($Bytes -ge 1MB) { return ("{0:N1} MB" -f ($Bytes / 1MB)) }
    if ($Bytes -ge 1KB) { return ("{0:N0} KB" -f ($Bytes / 1KB)) }
    return ("{0} B" -f $Bytes)
}

function Get-PresetConfig([string]$Code) {
    switch ($Code) {
        "1" {
            return @{
                Code         = "1"
                Name         = "高畫質細字版"
                MaxWidth     = 1600
                Fps          = 2
                Crf          = 23
                Tune         = "stillimage"
                AudioRate    = 24000
                AudioBitrate = "64k"
                AudioKbps    = 64
            }
        }
        "3" {
            return @{
                Code         = "3"
                Name         = "長片省空間版"
                MaxWidth     = 1280
                Fps          = 2
                Crf          = 26
                Tune         = "stillimage"
                AudioRate    = 16000
                AudioBitrate = "32k"
                AudioKbps    = 32
            }
        }
        "4" {
            return @{
                Code         = "4"
                Name         = "動態操作版"
                MaxWidth     = 1280
                Fps          = 10
                Crf          = 25
                Tune         = ""
                AudioRate    = 24000
                AudioBitrate = "48k"
                AudioKbps    = 48
            }
        }
        default {
            return @{
                Code         = "2"
                Name         = "AI 最佳平衡"
                MaxWidth     = 1280
                Fps          = 2
                Crf          = 26
                Tune         = "stillimage"
                AudioRate    = 24000
                AudioBitrate = "48k"
                AudioKbps    = 48
            }
        }
    }
}

function Select-AutoPresetByDuration([double]$DurationSec) {
    if ($DurationSec -le 0) { return "2" }
    if ($DurationSec -lt 3600) { return "1" }
    if ($DurationSec -le 9000) { return "2" }
    return "3"
}

function Wait-IfNeeded {
    if (-not $NoPause) {
        Write-Host ""
        Read-Host "按 Enter 鍵關閉視窗" | Out-Null
    }
}

Write-Header

$ffmpegExe = Find-Ffmpeg
if (-not $ffmpegExe) {
    Write-Host "[錯誤] 找不到 ffmpeg。" -ForegroundColor Red
    Write-Host "請在 PowerShell 執行以下命令安裝後再試：" -ForegroundColor Yellow
    Write-Host "  winget install Gyan.FFmpeg" -ForegroundColor White
    Wait-IfNeeded
    exit 1
}
$ffprobeExe = Find-Ffprobe $ffmpegExe

# 讀取由 .bat 傳入的 UTF-8 清單檔（避免特殊字元 &、(、)、空白造成參數解析問題）
$RawItems = New-Object System.Collections.Generic.List[string]
if ($ListFile -and (Test-Path -LiteralPath $ListFile)) {
    foreach ($ln in (Get-Content -LiteralPath $ListFile -Encoding UTF8)) {
        $t = $ln.Trim().Trim('"')
        if ($t) { $RawItems.Add($t) }
    }
    try { Remove-Item -LiteralPath $ListFile -Force -ErrorAction SilentlyContinue } catch {}
}
if ($InputPaths) {
    foreach ($p in $InputPaths) {
        if ($p -and $p.Trim()) { $RawItems.Add($p.Trim().Trim('"')) }
    }
}

# 若未拖拉任何檔案進來（直接雙擊 .bat），提供原生視窗選擇
if ($RawItems.Count -eq 0) {
    Add-Type -AssemblyName System.Windows.Forms
    Write-Host "請選擇要壓縮的來源："
    Write-Host "  [1] 選擇影片檔案（可多選）"
    Write-Host "  [2] 選擇整個資料夾（自動掃描子資料夾）"
    $srcChoice = (Read-Host "輸入選項 [預設 1]").Trim()
    if ($srcChoice -eq "2") {
        $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
        $dlg.Description = "選擇要壓縮的影片資料夾（輸出會放在同層的 _compressed 資料夾）"
        $dlg.ShowNewFolderButton = $false
        if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.SelectedPath) {
            $RawItems.Add($dlg.SelectedPath)
        }
    } else {
        $dlg = New-Object System.Windows.Forms.OpenFileDialog
        $dlg.Title = "選擇要壓縮的影片（可多選）"
        $dlg.Multiselect = $true
        $dlg.Filter = "影片檔|*.mp4;*.mkv;*.mov;*.webm;*.m4v;*.avi;*.ts|所有檔案|*.*"
        if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
            foreach ($fn in $dlg.FileNames) { $RawItems.Add($fn) }
        }
    }
}

if ($RawItems.Count -eq 0) {
    Write-Host "未選擇任何檔案或資料夾，已取消。" -ForegroundColor Yellow
    Wait-IfNeeded
    exit 0
}

# 選擇模式（自動 / 手動）
$RunMode = "auto"
$ManualPresetCode = "2"

if ($Preset) {
    $normPreset = $Preset.Trim().ToLowerInvariant()
    if ($normPreset -eq "auto" -or $normPreset -eq "a") {
        $RunMode = "auto"
    } elseif ($normPreset -in @("1", "2", "3", "4")) {
        $RunMode = "manual"
        $ManualPresetCode = $normPreset
    } else {
        Write-Host ("[警告] 無法識別的 Preset '{0}'，改用自動模式。" -f $Preset) -ForegroundColor Yellow
        $RunMode = "auto"
    }
} else {
    Write-Host ""
    Write-Host "請選擇壓縮方式（皆保留原檔，不覆蓋）："
    Write-Host "  [A] 自動模式（推薦・依片長自動分配畫質＋超過 $MaxSizeMB MB 才自動降載）"
    Write-Host "        ・ < 60 分鐘    ：高畫質細字版（1600px / 2 fps / CRF 23 / 24kHz 64k）"
    Write-Host "        ・ 60–150 分鐘  ：AI 最佳平衡 （1280px / 2 fps / CRF 26 / 24kHz 48k）"
    Write-Host "        ・ > 150 分鐘   ：長片省空間版（1280px / 2 fps / CRF 26 / 16kHz 32k）"
    Write-Host "  [M] 手動模式（自行選擇畫質預設與檔案大小上限）"
    $modeAns = (Read-Host "請輸入 A / M [直接按 Enter 選 A]").Trim().ToUpperInvariant()

    if ($modeAns -eq "M") {
        $RunMode = "manual"
        Write-Host ""
        Write-Host "請選擇手動壓縮預設："
        Write-Host "  [1] 高畫質細字版（短片／程式碼／密集表格）  1600px / 2 fps / CRF 23 / 24kHz 64k"
        Write-Host "  [2] AI 最佳平衡 （一般講座預設）            1280px / 2 fps / CRF 26 / 24kHz 48k"
        Write-Host "  [3] 長片省空間版（2.5 小時以上會議錄影）    1280px / 2 fps / CRF 26 / 16kHz 32k"
        Write-Host "  [4] 動態操作版  （滑鼠／介面動畫示範）      1280px / 10 fps / CRF 25 / 24kHz 48k"
        $pAns = (Read-Host "請輸入 1 / 2 / 3 / 4 [直接按 Enter 選 2]").Trim()
        if ($pAns -notin @("1", "2", "3", "4")) { $pAns = "2" }
        $ManualPresetCode = $pAns

        Write-Host ""
        Write-Host "請選擇檔案大小上限（超過時才自動階梯降載）："
        Write-Host "  [1] 98 MB 上限（預設）"
        Write-Host "  [2] 不限大小（完全保留所選畫質）"
        Write-Host "  [3] 自訂上限（輸入 MB 數值）"
        $cAns = (Read-Host "請輸入 1 / 2 / 3 [直接按 Enter 選 1]").Trim()
        if ($cAns -eq "2") {
            $MaxSizeMB = 0
        } elseif ($cAns -eq "3") {
            $customStr = (Read-Host "請輸入上限 MB 數值（例如 95）").Trim()
            $customVal = 0.0
            if ([double]::TryParse($customStr, [ref]$customVal) -and $customVal -gt 0) {
                $MaxSizeMB = $customVal
            } else {
                Write-Host "輸入無效，改用預設 98 MB 上限。" -ForegroundColor Yellow
                $MaxSizeMB = 98
            }
        } else {
            $MaxSizeMB = 98
        }
    } else {
        $RunMode = "auto"
    }
}

# 建立待處理任務清單（InputPath -> OutputPath）
$Jobs = New-Object System.Collections.Generic.List[object]
foreach ($item in $RawItems) {
    if (-not (Test-Path -LiteralPath $item)) {
        Write-Host "[略過] 找不到路徑：$item" -ForegroundColor Yellow
        continue
    }
    $fi = Get-Item -LiteralPath $item
    if ($fi.PSIsContainer) {
        $rootDir = $fi.FullName.TrimEnd('\', '/')
        $parentDir = Split-Path -Path $rootDir -Parent
        $outRoot = Join-Path $parentDir ($fi.Name + "_compressed")
        $files = Get-ChildItem -LiteralPath $rootDir -Recurse -File | Where-Object {
            $VideoExts -contains $_.Extension.ToLowerInvariant()
        } | Sort-Object FullName
        foreach ($f in $files) {
            # 略過已經在輸出目錄的檔案（避免重複套娃）
            if ($f.FullName.StartsWith($outRoot, [System.StringComparison]::OrdinalIgnoreCase)) { continue }
            if ($f.FullName -match "[\\/]_compressed_for_ai[\\/]") { continue }
            $rel = $f.FullName.Substring($rootDir.Length).TrimStart('\', '/')
            $relStem = [System.IO.Path]::Combine(
                ([System.IO.Path]::GetDirectoryName($rel)),
                ([System.IO.Path]::GetFileNameWithoutExtension($rel) + ".mp4")
            )
            $outPath = Join-Path $outRoot $relStem
            $Jobs.Add([PSCustomObject]@{
                InputPath  = $f.FullName
                OutputPath = $outPath
                Size       = $f.Length
            })
        }
    } else {
        if ($VideoExts -notcontains $fi.Extension.ToLowerInvariant()) {
            Write-Host "[略過] 不支援的副檔名：$($fi.Name)" -ForegroundColor Yellow
            continue
        }
        $outRoot = Join-Path $fi.DirectoryName "_compressed_for_ai"
        $outPath = Join-Path $outRoot ([System.IO.Path]::GetFileNameWithoutExtension($fi.Name) + ".mp4")
        $Jobs.Add([PSCustomObject]@{
            InputPath  = $fi.FullName
            OutputPath = $outPath
            Size       = $fi.Length
        })
    }
}

if ($Jobs.Count -eq 0) {
    Write-Host "沒有找到需要壓縮的影片檔案。" -ForegroundColor Yellow
    Wait-IfNeeded
    exit 0
}

Write-Host ""
if ($RunMode -eq "auto") {
    Write-Host "模式：自動模式（依每支影片片長自動選擇最佳畫質預設）" -ForegroundColor Green
} else {
    $mp = Get-PresetConfig $ManualPresetCode
    Write-Host ("模式：手動模式 — {0}  |  寬度上限 {1}px  |  {2} fps  |  CRF {3}  |  音訊 {4}Hz {5} 單聲道" -f $mp.Name, $mp.MaxWidth, $mp.Fps, $mp.Crf, $mp.AudioRate, $mp.AudioBitrate) -ForegroundColor Green
}
if ($MaxSizeMB -gt 0) {
    Write-Host ("自動上限：超過 {0} MB 時才自動階梯降載（優先不動畫質、僅降音訊）" -f $MaxSizeMB) -ForegroundColor Green
} else {
    Write-Host "自動上限：不限大小（完全保留所選畫質）" -ForegroundColor Green
}
Write-Host ("待處理影片：{0} 支" -f $Jobs.Count) -ForegroundColor Green
Write-Host ""

[long]$maxBytes = if ($MaxSizeMB -gt 0) { [long][math]::Round($MaxSizeMB * 1MB) } else { 0 }
[long]$TotalInBytes = 0
[long]$TotalOutBytes = 0
$DoneCount = 0
$SkipCount = 0
$FailCount = 0

for ($i = 0; $i -lt $Jobs.Count; $i++) {
    $job = $Jobs[$i]
    $inPath = $job.InputPath
    $outPath = $job.OutputPath
    $name = [System.IO.Path]::GetFileName($inPath)
    $outDir = Split-Path -Path $outPath -Parent
    if (-not (Test-Path -LiteralPath $outDir)) {
        New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    }

    if ((Test-Path -LiteralPath $outPath) -and ((Get-Item -LiteralPath $outPath).Length -gt 1024)) {
        $existingLen = (Get-Item -LiteralPath $outPath).Length
        Write-Host ("[{0}/{1}] [已存在略過] {2}  ({3} -> {4})" -f ($i + 1), $Jobs.Count, $name, (Format-Bytes $job.Size), (Format-Bytes $existingLen)) -ForegroundColor DarkGray
        $TotalInBytes += $job.Size
        $TotalOutBytes += $existingLen
        $SkipCount++
        continue
    }

    # 決定此影片使用的壓縮參數
    $durSec = Get-VideoDurationSec $ffprobeExe $inPath
    if ($RunMode -eq "auto") {
        $chosenCode = Select-AutoPresetByDuration $durSec
    } else {
        $chosenCode = $ManualPresetCode
    }
    $cfg = Get-PresetConfig $chosenCode
    $vf = "fps=$($cfg.Fps),scale='min($($cfg.MaxWidth),iw)':-2:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2"

    $tmpPath = [System.IO.Path]::Combine($outDir, ([System.IO.Path]::GetFileNameWithoutExtension($outPath) + ".tmp.mp4"))
    if (Test-Path -LiteralPath $tmpPath) {
        Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
    }

    $durLbl = Format-Duration $durSec
    if ($RunMode -eq "auto") {
        Write-Host ("[{0}/{1}] 正在壓縮：{2} ({3} | 片長 {4})" -f ($i + 1), $Jobs.Count, $name, (Format-Bytes $job.Size), $durLbl) -ForegroundColor White
        Write-Host ("    自動選用：{0}（{1}px / {2} fps / CRF {3} / {4}Hz {5} 單聲道）" -f $cfg.Name, $cfg.MaxWidth, $cfg.Fps, $cfg.Crf, $cfg.AudioRate, $cfg.AudioBitrate) -ForegroundColor Cyan
    } else {
        Write-Host ("[{0}/{1}] 正在壓縮：{2} ({3} | 片長 {4} | {5}) ..." -f ($i + 1), $Jobs.Count, $name, (Format-Bytes $job.Size), $durLbl, $cfg.Name) -ForegroundColor White
    }

    $ffArgs = @(
        "-hide_banner", "-loglevel", "error", "-stats", "-y",
        "-i", $inPath,
        "-map", "0:v:0",
        "-map", "0:a:0?",
        "-vf", $vf,
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "$($cfg.Crf)"
    )
    if ($cfg.Tune) {
        $ffArgs += @("-tune", $cfg.Tune)
    }
    $ffArgs += @(
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-ac", "1",
        "-ar", "$($cfg.AudioRate)",
        "-b:a", $cfg.AudioBitrate,
        "-movflags", "+faststart",
        $tmpPath
    )

    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    & $ffmpegExe @ffArgs
    $exitCode = $LASTEXITCODE
    $sw.Stop()

    if ($exitCode -eq 0 -and (Test-Path -LiteralPath $tmpPath) -and ((Get-Item -LiteralPath $tmpPath).Length -gt 0)) {
        Move-Item -LiteralPath $tmpPath -Destination $outPath -Force
        $outSize = (Get-Item -LiteralPath $outPath).Length

        if ($maxBytes -gt 0 -and $outSize -gt $maxBytes) {
            $capStages = @()
            if ($cfg.AudioKbps -gt 32) {
                $capStages += @{
                    Label = "補壓（影像不動，音訊 32k / 16kHz 單聲道）"
                    Input = $outPath
                    Args  = @("-map", "0:v:0", "-map", "0:a:0?", "-c:v", "copy", "-c:a", "aac", "-ac", "1", "-ar", "16000", "-b:a", "32k", "-movflags", "+faststart")
                }
            }
            if ($cfg.AudioKbps -gt 24) {
                $capStages += @{
                    Label = "補壓（影像不動，音訊 24k / 16kHz 單聲道）"
                    Input = $outPath
                    Args  = @("-map", "0:v:0", "-map", "0:a:0?", "-c:v", "copy", "-c:a", "aac", "-ac", "1", "-ar", "16000", "-b:a", "24k", "-movflags", "+faststart")
                }
            }
            $capStages += @{
                Label = "補壓（影像 1080px / 1 fps / CRF 28 + 音訊 24k / 16kHz）"
                Input = $inPath
                Args  = @("-map", "0:v:0", "-map", "0:a:0?", "-vf", "fps=1,scale='min(1080,iw)':-2:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-tune", "stillimage", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ac", "1", "-ar", "16000", "-b:a", "24k", "-movflags", "+faststart")
            }

            $stepNo = 0
            foreach ($stage in $capStages) {
                if ($outSize -le $maxBytes) { break }
                $stepNo++
                Write-Host ("    目前 {0} 超過 {1} MB，啟動第 {2} 階{3}..." -f (Format-Bytes $outSize), $MaxSizeMB, $stepNo, $stage.Label) -ForegroundColor Yellow
                $capTmp = [System.IO.Path]::Combine($outDir, ([System.IO.Path]::GetFileNameWithoutExtension($outPath) + ".cap.tmp.mp4"))
                if (Test-Path -LiteralPath $capTmp) {
                    Remove-Item -LiteralPath $capTmp -Force -ErrorAction SilentlyContinue
                }
                $capArgs = @("-hide_banner", "-loglevel", "error", "-stats", "-y", "-i", $stage.Input) + $stage.Args + @($capTmp)
                $swCap = [System.Diagnostics.Stopwatch]::StartNew()
                & $ffmpegExe @capArgs
                $capExit = $LASTEXITCODE
                $swCap.Stop()
                if ($capExit -eq 0 -and (Test-Path -LiteralPath $capTmp) -and ((Get-Item -LiteralPath $capTmp).Length -gt 0)) {
                    $newSize = (Get-Item -LiteralPath $capTmp).Length
                    if ($newSize -lt $outSize) {
                        Move-Item -LiteralPath $capTmp -Destination $outPath -Force
                        Write-Host ("    補壓完成 ({0:N1}s)：{1} -> {2}" -f $swCap.Elapsed.TotalSeconds, (Format-Bytes $outSize), (Format-Bytes $newSize)) -ForegroundColor Yellow
                        $outSize = $newSize
                    } else {
                        Remove-Item -LiteralPath $capTmp -Force -ErrorAction SilentlyContinue
                        Write-Host ("    此階未再縮小，保留目前版本 ({0})" -f (Format-Bytes $outSize)) -ForegroundColor DarkGray
                    }
                } else {
                    if (Test-Path -LiteralPath $capTmp) {
                        Remove-Item -LiteralPath $capTmp -Force -ErrorAction SilentlyContinue
                    }
                    Write-Host ("    [警告] 補壓失敗 (代碼 {0})，保留目前版本 ({1})" -f $capExit, (Format-Bytes $outSize)) -ForegroundColor DarkYellow
                }
            }
            if ($outSize -gt $maxBytes) {
                Write-Host ("    [提醒] 已執行全部補壓階梯，最終檔案為 {0}（仍略超過 {1} MB）" -f (Format-Bytes $outSize), $MaxSizeMB) -ForegroundColor DarkYellow
            }
        }

        $savedPct = if ($job.Size -gt 0) { (1.0 - ($outSize / [double]$job.Size)) * 100.0 } else { 0.0 }
        Write-Host ("    完成 ({0:N1}s)：{1} -> {2}（省下 {3:N1}%）" -f $sw.Elapsed.TotalSeconds, (Format-Bytes $job.Size), (Format-Bytes $outSize), $savedPct) -ForegroundColor Green
        Write-Host ("    輸出：{0}" -f $outPath) -ForegroundColor DarkGray
        $TotalInBytes += $job.Size
        $TotalOutBytes += $outSize
        $DoneCount++
    } else {
        if (Test-Path -LiteralPath $tmpPath) {
            Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
        }
        Write-Host ("    [失敗] ffmpeg 結束代碼 {0}：{1}" -f $exitCode, $name) -ForegroundColor Red
        $FailCount++
    }
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
$totalSavedPct = if ($TotalInBytes -gt 0) { (1.0 - ($TotalOutBytes / [double]$TotalInBytes)) * 100.0 } else { 0.0 }
Write-Host ("處理完成：成功 {0} 支 / 略過 {1} 支 / 失敗 {2} 支" -f $DoneCount, $SkipCount, $FailCount) -ForegroundColor Cyan
if ($TotalInBytes -gt 0) {
    Write-Host ("總容量變化：{0} -> {1}（共省下 {2:N1}%）" -f (Format-Bytes $TotalInBytes), (Format-Bytes $TotalOutBytes), $totalSavedPct) -ForegroundColor Green
}
Write-Host "==========================================================" -ForegroundColor Cyan

Wait-IfNeeded
if ($FailCount -gt 0) { exit 1 }
exit 0
