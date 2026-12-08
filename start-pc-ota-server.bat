@echo off
title TV Movie Browser - May chu Cap nhat OTA qua Mang LAN (Cong 8124)
if exist "%USERPROFILE%\.tizen-extension-platform\server\runtime\node.exe" (
    "%USERPROFILE%\.tizen-extension-platform\server\runtime\node.exe" "%~dp0tools\ota-tool.js" serve
) else (
    node "%~dp0tools\ota-tool.js" serve
)
pause
