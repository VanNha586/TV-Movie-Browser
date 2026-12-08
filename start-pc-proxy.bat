@echo off
title TV Movie Browser - Local PC Proxy Service (127.0.0.1:8123)
echo Starting TV Movie Browser Local Proxy Service on http://127.0.0.1:8123 ...
if exist "%USERPROFILE%\.tizen-extension-platform\server\runtime\node.exe" (
    "%USERPROFILE%\.tizen-extension-platform\server\runtime\node.exe" "%~dp0service\proxy-service.js"
) else (
    node "%~dp0service\proxy-service.js"
)
pause
