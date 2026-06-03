@echo off
chcp 65001 >nul
title Running Helper 启动器

echo.
echo   ╔══════════════════════════════════╗
echo   ║    🏃 Running Helper 跑步助手   ║
echo   ╚══════════════════════════════════╝
echo.

set "PATH=C:\Program Files\nodejs;%PATH%"

echo   [1/4] 清理旧进程...
taskkill /F /IM node.exe >nul 2>&1
timeout /t 1 /nobreak >nul

echo   [2/4] 启动后端...
start "RunningHelper-后端" cmd /c "cd /d D:\lzp\myrunning-todo && node server\index.js"

echo   [3/4] 启动前端...
start "RunningHelper-前端" cmd /c "cd /d D:\lzp\myrunning-todo\client && npx vite --host 0.0.0.0"

timeout /t 3 /nobreak >nul

echo   [4/4] 启动公网隧道...
start "RunningHelper-公网" cmd /c "cd /d D:\lzp\myrunning-todo && npx localtunnel --port 5173"

timeout /t 2 /nobreak >nul

start "" http://localhost:5173

echo.
echo   ✅ 服务已启动！
echo   📍 本地: http://localhost:5173
echo   🌐 公网: 查看"RunningHelper-公网"窗口中的链接
echo.
echo   关闭本窗口不会影响程序运行。
echo   要停止全部服务，关闭所有"RunningHelper-*"窗口。
echo.
pause
