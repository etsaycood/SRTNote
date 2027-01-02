@echo off
chcp 65001 >nul
setlocal DisableDelayedExpansion
set "SCRIPT_DIR=%~dp0"
set "SRT_PS1=%SCRIPT_DIR%shrink_for_srtnote.ps1"

set "SRT_LISTFILE="
if "%~1"=="" goto :run_ps

set "SRT_LISTFILE=%TEMP%\srtnote_shrink_%RANDOM%_%RANDOM%.txt"
type nul > "%SRT_LISTFILE%"

:collect
if "%~1"=="" goto :run_ps
>> "%SRT_LISTFILE%" echo "%~1"
shift
goto :collect

:run_ps
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; if (-not (Test-Path -LiteralPath $env:SRT_PS1)) { Write-Host ('[Error] Script not found: ' + $env:SRT_PS1) -ForegroundColor Red; exit 1 }; $code=[IO.File]::ReadAllText($env:SRT_PS1,[Text.Encoding]::UTF8); if ($env:SRT_LISTFILE) { & ([ScriptBlock]::Create($code)) -ListFile $env:SRT_LISTFILE } else { & ([ScriptBlock]::Create($code)) }"
set "ERR=%ERRORLEVEL%"
if not "%ERR%"=="0" (
    echo.
    echo [Error] Execution failed with code %ERR%.
    pause
)
exit /b %ERR%
