@echo off
cd /d "%~dp0"

echo ========================================
echo     SELF PRINTV - WINDOWS PRINT AGENT
echo ========================================
echo.

if not exist node_modules (
    echo Menginstal dependensi Print Agent...
    call npm install
    echo.
)

if not exist .env (
    if not exist ..\.env.local (
        echo [PERINGATAN] File .env belum ditemukan di folder agent!
        echo Salin .env.example menjadi .env lalu isi PRINT_SERVER dan AGENT_API_KEY.
        pause
        exit /b 1
    )
)

node agent.js

pause
