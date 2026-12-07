import { NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import JSZip from "jszip";
import { adminOk } from "../_util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function getServerOrigin(req: Request): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  if (host) {
    const scheme = host.includes("localhost") || host.startsWith("127.0.0.1") ? "http" : proto;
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
echo  1. Cek & instal Node.js LTS (otomatis via winget)
echo  2. Instal paket Print Agent (npm install)
echo  3. Opsional: instal LibreOffice (untuk cetak Word/Excel/PPT)
echo  4. Opsional: buat shortcut Desktop & Auto-Start Windows
echo  5. Langsung menjalankan Print Agent
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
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
) else (
    for /f "delims=" %%v in ('node -v') do echo [1/4] Node.js sudah terpasang: %%v
)

echo.
echo [2/4] Menginstal dependensi Print Agent...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] Gagal menjalankan npm install. Pastikan koneksi internet aktif.
    pause
    exit /b 1
)

echo.
if exist "C:\\Program Files\\LibreOffice\\program\\soffice.com" (
    echo [3/4] LibreOffice sudah terpasang (mendukung cetak Word/Excel/PPTX).
) else (
    set /p INSTALL_LO="[3/4] Pasang LibreOffice agar bisa cetak Word/Excel/PPTX otomatis? (Y/N): "
    if /i "!INSTALL_LO!"=="Y" (
        echo Menginstal LibreOffice via winget...
        winget install -e --id TheDocumentFoundation.LibreOffice --accept-package-agreements --accept-source-agreements
    ) else (
        echo Melewati LibreOffice (PDF, JPG, PNG, TXT tetap berfungsi penuh).
    )
)

echo.
set /p MAKE_AUTO="[4/4] Buat shortcut di Desktop & jalankan otomatis saat Windows nyala? (Y/N): "
if /i "!MAKE_AUTO!"=="Y" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $d = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $d 'SELF PRINTV Agent.lnk')); $s.TargetPath = (Join-Path '%~dp0' '2-JALANKAN-AGENT.bat'); $s.WorkingDirectory = '%~dp0'; $s.Save(); $st = [Environment]::GetFolderPath('Startup'); $s2 = $ws.CreateShortcut((Join-Path $st 'SELF PRINTV Agent.lnk')); $s2.TargetPath = (Join-Path '%~dp0' '2-JALANKAN-AGENT.bat'); $s2.WorkingDirectory = '%~dp0'; $s2.Save();"
    echo Shortcut Desktop & Startup Windows berhasil dibuat!
)

echo.
echo ========================================================
echo   SETUP SELESAI! Menjalankan Print Agent sekarang...
echo ========================================================
echo.
call "%~dp02-JALANKAN-AGENT.bat"
`;

const RUN_BAT = `@echo off
cd /d "%~dp0"
title SELF PRINTV - Windows Print Agent
echo ========================================================
echo          SELF PRINTV - WINDOWS PRINT AGENT
echo ========================================================
echo.
if not exist node_modules (
    echo Dependensi belum terpasang, menjalankan npm install...
    call npm install
)
node agent.js
pause
`;

const README_TXT = `SELF PRINTV - PAKET SETUP OTOMATIS LAPTOP PRINTER
==================================================

Langkah pemasangan di laptop yang terhubung ke printer (mis. EPSON L3210):
1. Ekstrak seluruh isi file ZIP ini ke satu folder, misalnya: C:\\SELF-PRINTV-AGENT
2. Pastikan printer EPSON L3210 sudah menyala, driver terinstal, dan kabel USB terpasang.
3. Klik dua kali file: 1-INSTALL-OTOMATIS.bat
4. Setelah setup selesai, Print Agent akan otomatis berjalan & terhubung ke server.
   - File .env di folder ini sudah otomatis berisi alamat server & API key Anda.
   - Anda bisa mengaktifkan / menjeda Print Agent kapan saja dari Dashboard Admin.
`;

export async function GET(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const agentApiKey = (process.env.AGENT_API_KEY || "").trim();
    if (!agentApiKey) {
      return NextResponse.json(
        { error: "AGENT_API_KEY belum dikonfigurasi di server." },
        { status: 500 }
      );
    }

    const agentDir = path.join(process.cwd(), "agent");
    const agentJs = fs.readFileSync(path.join(agentDir, "agent.js"), "utf8");
    const packageJson = fs.readFileSync(path.join(agentDir, "package.json"), "utf8");
    const lockPath = path.join(agentDir, "package-lock.json");
    const packageLock = fs.existsSync(lockPath) ? fs.readFileSync(lockPath, "utf8") : null;

    const serverOrigin = getServerOrigin(req);
    const envContent = [
      `PRINT_SERVER=${serverOrigin}`,
      `AGENT_API_KEY=${agentApiKey}`,
      `AGENT_ID=STAND-01`,
      `PRINTER_NAME=`,
      ``,
    ].join("\r\n");

    const zip = new JSZip();
    const folder = zip.folder("SELF-PRINTV-AGENT");
    if (!folder) {
      throw new Error("Gagal membuat arsip ZIP.");
    }

    folder.file("1-INSTALL-OTOMATIS.bat", INSTALL_BAT.replace(/\r?\n/g, "\r\n"));
    folder.file("2-JALANKAN-AGENT.bat", RUN_BAT.replace(/\r?\n/g, "\r\n"));
    folder.file("agent.js", agentJs);
    folder.file("package.json", packageJson);
    if (packageLock) {
      folder.file("package-lock.json", packageLock);
    }
    folder.file(".env", envContent);
    folder.file("CARA-PAKAI.txt", README_TXT.replace(/\r?\n/g, "\r\n"));

    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="SELF-PRINTV-AGENT-SETUP.zip"',
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error) {
    console.error("ADMIN AGENT BUNDLE ERROR:", error);
    return NextResponse.json(
      { error: "Gagal membuat paket installer Print Agent." },
      { status: 500 }
    );
  }
}
