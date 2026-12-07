import path from "path";
import fs from "fs";
import JSZip from "jszip";

export function getServerOrigin(req: Request): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  if (host) {
    const scheme =
      host.includes("localhost") || host.startsWith("127.0.0.1") ? "http" : proto;
    return `${scheme}://${host}`.replace(/\/+$/, "");
  }
  return (process.env.PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

const INSTALL_BAT = `@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title SELF PRINTV - Installer Otomatis Laptop Printer

echo ========================================================
echo      SELF PRINTV - SETUP OTOMATIS LAPTOP PRINTER
echo ========================================================
echo.
echo Script ini akan menyiapkan seluruh kebutuhan Print Agent:
echo  1. Cek ^& instal Node.js LTS - otomatis via winget
echo  2. Instal paket Print Agent - npm install
echo  3. Opsional: instal LibreOffice untuk cetak Word/Excel/PPT
echo  4. Opsional: buat shortcut Desktop ^& Auto-Start Windows
echo  5. Langsung menjalankan Print Agent
echo.

where node >nul 2>nul
if %errorlevel% equ 0 goto NODE_OK

echo [1/4] Node.js belum terpasang. Menginstal Node.js LTS via winget...
where winget >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] winget tidak tersedia di Windows ini.
    echo Silakan instal Node.js LTS secara manual di: https://nodejs.org
    echo Lalu jalankan ulang file 1-INSTALL-OTOMATIS.bat ini.
    pause
    exit /b 1
)
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
set "PATH=%ProgramFiles%\\nodejs;%PATH%"
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo.
    echo Node.js selesai diinstal! Tutup jendela ini lalu jalankan ulang 1-INSTALL-OTOMATIS.bat.
    pause
    exit /b 0
)

:NODE_OK
for /f "delims=" %%v in ('node -v') do echo [1/4] Node.js sudah terpasang: %%v

echo.
echo [2/4] Menginstal dependensi Print Agent...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] Gagal menjalankan npm install. Pastikan koneksi internet aktif.
    pause
    exit /b 1
)

echo.
if exist "C:\\Program Files\\LibreOffice\\program\\soffice.com" goto LO_OK
set "INSTALL_LO=N"
set /p INSTALL_LO="[3/4] Pasang LibreOffice agar bisa cetak Word/Excel/PPTX otomatis? [Y/N]: "
if /i "%INSTALL_LO%"=="Y" goto DO_INSTALL_LO
echo Melewati LibreOffice - PDF, JPG, PNG, TXT tetap berfungsi penuh.
goto STEP4

:DO_INSTALL_LO
echo Menginstal LibreOffice via winget...
winget install -e --id TheDocumentFoundation.LibreOffice --accept-package-agreements --accept-source-agreements
goto STEP4

:LO_OK
echo [3/4] LibreOffice sudah terpasang - mendukung cetak Word/Excel/PPTX.

:STEP4
echo.
echo [4/4] Mengatur Auto-Start Background Windows agar Print Agent menyala otomatis tanpa jendela CMD...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $d = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $d 'SELF PRINTV Agent.lnk')); $s.TargetPath = (Join-Path '%~dp0' '2-JALANKAN-AGENT.bat'); $s.WorkingDirectory = '%~dp0'; $s.Save(); $st = [Environment]::GetFolderPath('Startup'); $s2 = $ws.CreateShortcut((Join-Path $st 'SELF PRINTV Agent.lnk')); $s2.TargetPath = 'wscript.exe'; $s2.Arguments = '\"' + (Join-Path '%~dp0' 'start-agent-silent.vbs') + '\"'; $s2.WorkingDirectory = '%~dp0'; $s2.Save();"
echo Auto-Start Background Windows ^& Shortcut Desktop berhasil dibuat!

:START_AGENT
echo.
echo ========================================================
echo   SETUP SELESAI!
echo   Menjalankan Print Agent di BACKGROUND (tanpa CMD)...
echo   Kontrol ON/OFF sekarang sepenuhnya dari Dashboard Web!
echo ========================================================
echo.
wscript.exe "%~dp0start-agent-silent.vbs"
timeout /t 3 >nul
exit /b 0
`;

const RUN_BAT = `@echo off
cd /d "%~dp0"
if not exist node_modules (
    echo Dependensi belum terpasang, menjalankan npm install...
    call npm install
)
wscript.exe "%~dp0start-agent-silent.vbs"
echo Print Agent sudah aktif berjalan di BACKGROUND (tanpa jendela CMD).
echo Kontrol ON/OFF cetak langsung dari Dashboard Stand / Server Utama.
timeout /t 3 >nul
exit /b 0
`;

const STOP_BAT = `@echo off
cd /d "%~dp0"
if not exist agent.pid goto FALLBACK_KILL
set /p AGENT_PID=<agent.pid
if not "%AGENT_PID%"=="" taskkill /PID %AGENT_PID% /F >nul 2>nul
del /f /q agent.pid >nul 2>nul
:FALLBACK_KILL
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*agent.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
echo Print Agent background berhasil dimatikan.
echo Status di web akan berubah menjadi OFFLINE dalam +/- 35 detik.
timeout /t 3 >nul
`;

export async function buildAgentZipBuffer(params: {
  serverOrigin: string;
  agentId: string;
  agentName: string;
  apiKey: string;
}): Promise<{ buffer: Buffer; filename: string }> {
  const agentDir = path.join(process.cwd(), "agent");
  const agentJs = fs.readFileSync(path.join(agentDir, "agent.js"), "utf8");
  const packageJson = fs.readFileSync(path.join(agentDir, "package.json"), "utf8");
  const lockPath = path.join(agentDir, "package-lock.json");
  const packageLock = fs.existsSync(lockPath)
    ? fs.readFileSync(lockPath, "utf8")
    : null;

  const envContent = [
    `PRINT_SERVER=${params.serverOrigin}`,
    `AGENT_API_KEY=${params.apiKey}`,
    `AGENT_ID=${params.agentId}`,
    `PRINTER_NAME=`,
    ``,
  ].join("\r\n");

  const readmeTxt = [
    `SELF PRINTV - PAKET SETUP OTOMATIS LAPTOP PRINTER`,
    `==================================================`,
    `Agent ID   : ${params.agentId}`,
    `Nama Agent : ${params.agentName}`,
    `Server     : ${params.serverOrigin}`,
    ``,
    `Langkah pemasangan:`,
    `1. Ekstrak seluruh isi file ZIP ini ke satu folder, mis. C:\\SELF-PRINTV-${params.agentId}`,
    `2. Pastikan printer fisik (mis. EPSON L3210) menyala, driver terinstal, & kabel USB terhubung.`,
    `3. Klik dua kali file: 1-INSTALL-OTOMATIS.bat`,
    `4. File .env sudah otomatis berisi ID & API Key unik khusus laptop ini.`,
    `   Jika agent ini dihapus/dijeda dari Server Utama, laptop ini otomatis berhenti mencetak.`,
    ``,
  ].join("\r\n");

  const safeFolder = `SELF-PRINTV-${params.agentId.replace(/[^A-Za-z0-9_-]/g, "")}`;
  const zip = new JSZip();
  const folder = zip.folder(safeFolder);
  if (!folder) throw new Error("Gagal membuat arsip ZIP.");

  folder.file("1-INSTALL-OTOMATIS.bat", INSTALL_BAT.replace(/\r?\n/g, "\r\n"));
  folder.file("2-JALANKAN-AGENT.bat", RUN_BAT.replace(/\r?\n/g, "\r\n"));
  folder.file("3-MATIKAN-AGENT.bat", STOP_BAT.replace(/\r?\n/g, "\r\n"));
  folder.file(
    "start-agent-silent.vbs",
    'Set WshShell = CreateObject("WScript.Shell")\r\nWshShell.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)\r\nWshShell.Run "cmd /c node agent.js >> agent.log 2>&1", 0, False\r\n'
  );
  folder.file("agent.js", agentJs);
  folder.file("package.json", packageJson);
  if (packageLock) {
    folder.file("package-lock.json", packageLock);
  }
  folder.file(".env", envContent);
  folder.file("CARA-PAKAI.txt", readmeTxt);

  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  return {
    buffer,
    filename: `${safeFolder}-SETUP.zip`,
  };
}
