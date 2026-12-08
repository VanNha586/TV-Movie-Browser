@echo off
title TV Movie Browser - Dong goi va Phat hanh Cap nhat OTA len GitHub
echo ==================================================================
echo   TV MOVIE BROWSER — PHAT HANH BAN CAP NHAT OTA LEN GITHUB
echo ==================================================================
set "NODE_BIN=node"
if exist "%USERPROFILE%\.tizen-extension-platform\server\runtime\node.exe" (
    set "NODE_BIN=%USERPROFILE%\.tizen-extension-platform\server\runtime\node.exe"
)

"%NODE_BIN%" "%~dp0tools\ota-tool.js" manifest --bump %*
if errorlevel 1 (
    echo [LOI] Khong the tao ota/manifest.json
    pause
    exit /b 1
)

echo.
set /p PUSH_CONFIRM="Ban co muon tu dong git commit va git push ban cap nhat nay len GitHub ngay khong? (Y/N): "
if /i "%PUSH_CONFIRM%"=="Y" (
    git add -A
    git commit -m "chore(ota): publish new OTA update release for Samsung Tizen TV"
    git push origin master
    echo.
    echo [HOAN TAT] Da day ban cap nhat len GitHub! Bay gio ban chi can bam "Cap nhat" tren Tivi!
) else (
    echo.
    echo [DA TAO MANIFEST] Da cap nhat ota/manifest.json. Hay git commit va git push khi san sang.
)
pause
