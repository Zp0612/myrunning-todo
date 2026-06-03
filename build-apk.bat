@echo off
chcp 65001 >nul
title 跑步助手 APK 构建工具

echo.
echo   ╔══════════════════════════════════════╗
echo   ║  🏃 Running Helper APK 构建工具     ║
echo   ╚══════════════════════════════════════╝
echo.

:: Check Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ 未找到 Node.js，请先安装 https://nodejs.org
    pause & exit /b 1
)
echo ✅ Node.js: %node%

:: Go to client directory
cd /d "%~dp0client"

:: Install dependencies if needed
if not exist "node_modules" (
    echo 📦 安装依赖...
    call npm install
)

:: Build web app
echo 🔨 构建网页应用...
call npm run build
if %errorlevel% neq 0 (
    echo ❌ 构建失败
    pause & exit /b 1
)

:: Sync with Capacitor
echo 🔄 同步 Android 项目...
npx cap sync android

:: Try to build APK
echo.
echo   📱 正在构建 APK...
echo   （首次构建需要下载 Gradle 和依赖，可能需要几分钟）
echo.

cd android
if exist "gradlew.bat" (
    call gradlew.bat assembleDebug
    if %errorlevel% equ 0 (
        echo.
        echo   ╔══════════════════════════════════╗
        echo   ║  ✅ APK 构建成功！               ║
        echo   ║                                ║
        echo   ║  📁 app\build\outputs\apk\debug\║
        echo   ║     app-debug.apk               ║
        echo   ╚══════════════════════════════════╝
        echo.
        :: Copy to public download folder
        if not exist "..\public\download" mkdir "..\public\download"
        copy /Y "app\build\outputs\apk\debug\app-debug.apk" "..\public\download\RunningHelper.apk" >nul 2>&1
        echo   📥 APK已复制到: client\public\download\RunningHelper.apk
    ) else (
        echo ❌ APK构建失败，请检查错误信息
    )
) else (
    echo.
    echo ⚠️  未找到 gradlew.bat
    echo 请确保已安装 Android Studio 并配置 Android SDK
    echo.
    echo 手动构建步骤：
    echo 1. 安装 Android Studio: https://developer.android.com/studio
    echo 2. 打开 client\android 目录
    echo 3. 运行: gradlew.bat assembleDebug
    echo 4. APK 在 app\build\outputs\apk\debug\
)

echo.
pause
