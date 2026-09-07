@echo off
cd /d "%~dp0"

echo ========================================
echo       WEB PRINT TEST V2
echo ========================================
echo.

if not exist node_modules (
    echo Installing dependencies...
    npm install
)

echo.
echo Starting Web Print Server...
echo.
npm run dev

pause