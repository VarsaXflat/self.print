@echo off
cd /d "%~dp0"

set PRINT_SERVER=http://localhost:3000
set AGENT_API_KEY=TEST-123
set PRINTER_NAME=

echo ========================================
echo        PRINT AGENT TEST
echo ========================================
echo Server  : %PRINT_SERVER%
echo Printer : %PRINTER_NAME%
echo.

node agent.js

pause