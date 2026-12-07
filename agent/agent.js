const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { execFile, spawn } = require("child_process");
const { promisify } = require("util");
const { print } = require("pdf-to-printer");
const PDFDocument = require("pdfkit");

const execFileAsync = promisify(execFile);

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  try {
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (!m) continue;
      const key = m[1].trim();
      const val = m[2].trim();
      if (key && !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch (err) {
    console.error(`Gagal membaca ${filePath}:`, err?.message || err);
  }
}

// Prioritas: agent/.env (saat dipindah mandiri ke laptop kasir) lalu ../.env.local
loadEnvFile(path.resolve(__dirname, ".env"));
loadEnvFile(path.resolve(__dirname, "..", ".env.local"));

const SERVER = (process.env.PRINT_SERVER || process.env.PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const API_KEY = (process.env.AGENT_API_KEY || "").trim();
const AGENT_ID = (process.env.AGENT_ID || "STAND-01").trim();
const PREFERRED_PRINTER = (process.env.PRINTER_NAME || "").trim();
const ALLOW_VIRTUAL_PRINTER = String(process.env.ALLOW_VIRTUAL_PRINTER || "").toLowerCase() === "true";

if (!API_KEY) {
  console.error("ERROR: AGENT_API_KEY belum dikonfigurasi di environment atau .env.local.");
  process.exit(1);
}

const VIRTUAL_PRINTER_PATTERNS = [
  /microsoft print to pdf/i,
  /microsoft xps/i,
  /onenote/i,
  /^fax$/i,
  /adobe pdf/i,
];

function isVirtualPrinter(name) {
  const n = String(name || "").trim();
  if (!n) return true;
  return VIRTUAL_PRINTER_PATTERNS.some((re) => re.test(n));
}

let lastPrinterCapabilityKey = "";
let lastSkipReason = "";
let lastAlertNotifyAt = 0;
let lastAlertSignature = "";
let processingJob = false;
let syncingStatus = false;
let cachedPrinterInfo = null;
let cachedPrinterInfoAt = 0;
const PRINTER_CACHE_MS = 15000;

const POWERSHELL = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
const LIBREOFFICE_PATHS = [
  "C:\\Program Files\\LibreOffice\\program\\soffice.com",
  "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.com",
];

function findLibreOffice() {
  for (const p of LIBREOFFICE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const jobsDir = path.join(__dirname, "jobs");
fs.mkdirSync(jobsDir, { recursive: true });

// Pastikan hanya 1 proses agent.js yang berjalan di folder ini (anti-duplikat saat background mode)
const pidFile = path.join(__dirname, "agent.pid");
function acquireSingleInstanceLock() {
  try {
    if (fs.existsSync(pidFile)) {
      const oldPid = Number(fs.readFileSync(pidFile, "utf8").trim());
      if (oldPid && oldPid !== process.pid) {
        try {
          process.kill(oldPid, 0);
          console.log(`Print Agent sudah berjalan di background (PID ${oldPid}). Menutup duplikat.`);
          process.exit(0);
        } catch {
          // PID lama sudah mati, aman lanjut
        }
      }
    }
    fs.writeFileSync(pidFile, String(process.pid), "utf8");
    const cleanupPid = () => {
      try {
        if (fs.existsSync(pidFile) && Number(fs.readFileSync(pidFile, "utf8").trim()) === process.pid) {
          fs.unlinkSync(pidFile);
        }
      } catch {}
    };
    process.on("exit", cleanupPid);
    process.on("SIGINT", () => { cleanupPid(); process.exit(0); });
    process.on("SIGTERM", () => { cleanupPid(); process.exit(0); });
  } catch {}
}
acquireSingleInstanceLock();

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "x-api-key": API_KEY,
      "x-agent-id": AGENT_ID,
      ...(options.headers || {}),
    },
  });

  const text = await response.text();

  if (!response.ok) {
    throw new Error("HTTP " + response.status + ": " + text);
  }

  return text ? JSON.parse(text) : {};
}

async function powershell(command) {
  const result = await execFileAsync(
    POWERSHELL,
    ["-NoProfile", "-NonInteractive", "-Command", command],
    {
      windowsHide: true,
      maxBuffer: 1024 * 1024 * 10,
      timeout: 15000,
    }
  );
  return result.stdout.trim();
}

function asArray(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  return [value];
}

async function getPrinterInfo(forceRefresh = false) {
  if (
    !forceRefresh &&
    cachedPrinterInfo &&
    Date.now() - cachedPrinterInfoAt < PRINTER_CACHE_MS
  ) {
    return cachedPrinterInfo;
  }

  const output = await powershell(
    "Get-CimInstance Win32_Printer " +
      "| Select-Object Name,Default,PrinterStatus,PrinterState,WorkOffline,DetectedErrorState,PrinterPaperNames " +
      "| ConvertTo-Json -Compress -Depth 5"
  );

  if (!output) {
    return {
      name: "",
      paperSizes: [],
      status: null,
      isVirtual: true,
      ready: false,
      reason: "Tidak ada printer terdeteksi di Windows.",
    };
  }

  let printers;
  try {
    printers = asArray(JSON.parse(output)).filter(Boolean);
  } catch {
    printers = [];
  }

  let chosen = null;

  // 1. Jika PRINTER_NAME ditentukan, cari exact match lalu substring match (case-insensitive)
  if (PREFERRED_PRINTER) {
    const prefLower = PREFERRED_PRINTER.toLowerCase();
    chosen =
      printers.find((p) => String(p.Name || "").toLowerCase() === prefLower) ||
      printers.find((p) => String(p.Name || "").toLowerCase().includes(prefLower)) ||
      null;
  }

  // 2. Prioritaskan printer fisik yang terkoneksi (bukan virtual PDF/OneNote)
  const physicalPrinters = printers.filter((p) => !isVirtualPrinter(p.Name));
  if (!chosen && physicalPrinters.length > 0) {
    chosen =
      physicalPrinters.find(
        (p) => p.Default === true || String(p.Default).toLowerCase() === "true"
      ) ||
      physicalPrinters.find((p) => !p.WorkOffline) ||
      physicalPrinters[0];
  }

  // 3. Fallback ke virtual hanya jika ALLOW_VIRTUAL_PRINTER=true
  if (!chosen && ALLOW_VIRTUAL_PRINTER) {
    chosen =
      printers.find(
        (p) => p.Default === true || String(p.Default).toLowerCase() === "true"
      ) ||
      printers[0] ||
      null;
  }

  if (!chosen) {
    return {
      name: "",
      paperSizes: [],
      status: null,
      isVirtual: true,
      ready: false,
      reason: PREFERRED_PRINTER
        ? `Printer "${PREFERRED_PRINTER}" tidak ditemukan di Windows.`
        : "Tidak ada printer fisik yang terhubung (hanya printer virtual seperti Microsoft Print to PDF).",
    };
  }

  const name = String(chosen.Name || "");
  const virtual = isVirtualPrinter(name);
  const workOffline = Boolean(chosen.WorkOffline);
  const printerStatus = chosen.PrinterStatus ?? null;
  const errorState = chosen.DetectedErrorState ?? 0;

  let ready = true;
  let reason = "";

  if (virtual && !ALLOW_VIRTUAL_PRINTER) {
    ready = false;
    reason = `Printer "${name}" adalah printer virtual.`;
  } else if (workOffline || printerStatus === 7) {
    ready = false;
    reason = `Printer "${name}" sedang offline.`;
  } else if (errorState && errorState !== 0 && errorState !== 2) {
    // 0 = Unknown, 2 = No Error pada WMI Win32_Printer.DetectedErrorState
    ready = false;
    reason = `Printer "${name}" melaporkan error state (${errorState}).`;
  }

  const info = {
    name,
    paperSizes: asArray(chosen.PrinterPaperNames).filter(Boolean).map(String),
    status: {
      PrinterStatus: printerStatus,
      PrinterState: chosen.PrinterState ?? null,
      WorkOffline: workOffline,
      ErrorState: errorState,
    },
    isVirtual: virtual,
    ready,
    reason,
  };
  cachedPrinterInfo = info;
  cachedPrinterInfoAt = Date.now();
  return info;
}

async function syncPrinter() {
  try {
    const printer = await getPrinterInfo(true);

    await api(SERVER + "/api/agent/printer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: printer.name,
        paperSizes: printer.paperSizes,
        status: printer.status,
      }),
    });

    const stablePaperSizes = [...new Set((printer.paperSizes || []).map(String))].sort();
    const capabilityKey = JSON.stringify({
      name: printer.name || "",
      ready: printer.ready,
      reason: printer.reason || "",
      paperSizes: stablePaperSizes,
    });

    if (capabilityKey !== lastPrinterCapabilityKey) {
      lastPrinterCapabilityKey = capabilityKey;
      console.log("Printer:", printer.name || "(tidak ada printer fisik terhubung)");
      console.log("Status siap cetak:", printer.ready ? "SIAP" : `BELUM SIAP (${printer.reason})`);
      console.log(
        "Kertas driver:",
        stablePaperSizes.length ? stablePaperSizes.join(", ") : "(tidak tersedia)"
      );
    }
  } catch (error) {
    console.error("Printer capability error:", error?.message || error);
  }
}

async function printerStatus() {
  if (syncingStatus) return;
  syncingStatus = true;
  try {
    const printer = await getPrinterInfo(false);
    await api(SERVER + "/api/agent/printer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: printer.name,
        paperSizes: printer.paperSizes,
        status: printer.status,
      }),
    });
  } catch (error) {
    console.error("Printer status error:", error?.message || error);
  } finally {
    syncingStatus = false;
  }
}

function resolvePaperSize(requestedSize, driverPaperSizes) {
  const req = String(requestedSize || "A4").trim();
  const list = Array.isArray(driverPaperSizes) ? driverPaperSizes : [];
  if (!list.length) return req === "F4" ? undefined : req;

  const exact = list.find((s) => s.toLowerCase() === req.toLowerCase());
  if (exact) return exact;

  if (req.toUpperCase() === "F4") {
    const folioMatch = list.find((s) =>
      /f4|folio|215\s*x\s*330|8\.5\s*x\s*13|legal/i.test(s)
    );
    if (folioMatch) return folioMatch;
  }

  if (req.toUpperCase() === "A4") {
    const a4Match = list.find((s) => /\ba4\b/i.test(s));
    if (a4Match) return a4Match;
  }

  return undefined;
}

async function imageToPdf(imageFile, pdfFile, size, orientation = "portrait") {
  const sizes = {
    A4: [595.28, 841.89],
    F4: [612, 936],
  };
  let page = sizes[String(size || "A4")] || sizes.A4;
  if (orientation === "landscape") page = [page[1], page[0]];

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: page, margin: 0 });
    const out = fs.createWriteStream(pdfFile);
    out.on("finish", resolve);
    out.on("error", reject);
    doc.on("error", reject);
    doc.pipe(out);
    doc.image(imageFile, 0, 0, {
      fit: [page[0], page[1]],
      align: "center",
      valign: "center",
    });
    doc.end();
  });
}

async function textToPdf(textFile, pdfFile, size, orientation = "portrait") {
  const sizes = {
    A4: [595.28, 841.89],
    F4: [612, 936],
  };
  let page = sizes[String(size || "A4")] || sizes.A4;
  if (orientation === "landscape") page = [page[1], page[0]];
  const content = fs.readFileSync(textFile, "utf8");

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: page, margin: 40 });
    const out = fs.createWriteStream(pdfFile);
    out.on("finish", resolve);
    out.on("error", reject);
    doc.on("error", reject);
    doc.pipe(out);
    doc.font("Courier").fontSize(10).text(content, {
      width: page[0] - 80,
    });
    doc.end();
  });
}

async function msOfficeToPdf(officeFile, pdfOutPath) {
  const ext = path.extname(officeFile).toLowerCase();
  const safeIn = officeFile.replace(/'/g, "''");
  const safeOut = pdfOutPath.replace(/'/g, "''");

  let ps = "";
  if (ext === ".doc" || ext === ".docx") {
    ps =
      `$word = New-Object -ComObject Word.Application; ` +
      `$word.Visible = $false; $word.DisplayAlerts = 0; ` +
      `try { $doc = $word.Documents.Open('${safeIn}', $false, $true); ` +
      `$doc.ExportAsFixedFormat('${safeOut}', 17); $doc.Close($false) } ` +
      `finally { $word.Quit() }`;
  } else if (ext === ".xls" || ext === ".xlsx") {
    ps =
      `$excel = New-Object -ComObject Excel.Application; ` +
      `$excel.Visible = $false; $excel.DisplayAlerts = $false; ` +
      `try { $wb = $excel.Workbooks.Open('${safeIn}', $null, $true); ` +
      `$wb.ExportAsFixedFormat(0, '${safeOut}'); $wb.Close($false) } ` +
      `finally { $excel.Quit() }`;
  } else if (ext === ".ppt" || ext === ".pptx") {
    ps =
      `$ppt = New-Object -ComObject PowerPoint.Application; ` +
      `try { $pres = $ppt.Presentations.Open('${safeIn}', $true, $false, $false); ` +
      `$pres.SaveAs('${safeOut}', 32); $pres.Close() } ` +
      `finally { $ppt.Quit() }`;
  } else {
    throw new Error(`Format ${ext} tidak didukung konversi Office.`);
  }

  await execFileAsync(
    POWERSHELL,
    ["-NoProfile", "-NonInteractive", "-Command", ps],
    { windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024 }
  );

  if (!fs.existsSync(pdfOutPath)) {
    throw new Error("Konversi Microsoft Office ke PDF gagal menghasilkan file.");
  }
}

async function officeToPdf(officeFile, jobId) {
  const target = path.join(jobsDir, `${jobId}-converted.pdf`);
  const soffice = findLibreOffice();

  if (soffice) {
    const outDir = path.join(os.tmpdir(), `self-printv-agent-${jobId}`);
    const profileDir = path.join(outDir, "profile");
    fs.mkdirSync(profileDir, { recursive: true });
    const profileUrl = "file:///" + profileDir.replace(/\\/g, "/");

    try {
      await execFileAsync(
        soffice,
        [
          "-env:UserInstallation=" + profileUrl,
          "--headless",
          "--convert-to",
          "pdf",
          "--outdir",
          outDir,
          officeFile,
        ],
        { windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024 }
      );
      const pdfName = path.basename(officeFile, path.extname(officeFile)) + ".pdf";
      const generated = path.join(outDir, pdfName);
      if (!fs.existsSync(generated)) {
        throw new Error("Konversi LibreOffice ke PDF gagal menghasilkan file.");
      }
      fs.copyFileSync(generated, target);
      return target;
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  }

  // Fallback otomatis ke Microsoft Office (Word/Excel/PowerPoint) yang sudah terpasang di Windows
  try {
    console.log("LibreOffice tidak terpasang, mencoba konversi via Microsoft Office...");
    await msOfficeToPdf(officeFile, target);
    return target;
  } catch (err) {
    throw new Error(
      "Gagal konversi Office (.docx/.xlsx/.pptx): pasang LibreOffice atau pastikan Microsoft Office aktif. Detail: " +
        (err?.message || err)
    );
  }
}

async function printDocument(file, job, printerInfo) {
  const ext = path.extname(file).toLowerCase();
  let printFile = file;
  let temporaryPdf = null;

  try {
    if (ext === ".pdf") {
      printFile = file;
    } else if (ext === ".png" || ext === ".jpg" || ext === ".jpeg") {
      temporaryPdf = path.join(jobsDir, `${job.id}-print.pdf`);
      await imageToPdf(file, temporaryPdf, job.size, job.orientation);
      printFile = temporaryPdf;
    } else if (ext === ".txt") {
      temporaryPdf = path.join(jobsDir, `${job.id}-print.pdf`);
      await textToPdf(file, temporaryPdf, job.size, job.orientation);
      printFile = temporaryPdf;
    } else if ([".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx"].includes(ext)) {
      temporaryPdf = await officeToPdf(file, job.id);
      printFile = temporaryPdf;
    } else {
      throw new Error(`Format file "${ext}" belum didukung untuk cetak otomatis di Print Agent.`);
    }

    const paperSize = resolvePaperSize(job.size, printerInfo.paperSizes);
    const printOptions = {
      printer: printerInfo.name,
      copies: Math.max(1, Number(job.copies) || 1),
      pages: job.pages && job.pages !== "all" ? String(job.pages) : undefined,
      monochrome: job.color === "bw",
      orientation: job.orientation === "landscape" ? "landscape" : "portrait",
      paperSize,
      silent: true,
    };

    console.log("PRINT START:", {
      jobId: job.id,
      printer: printerInfo.name,
      file: path.basename(printFile),
      copies: printOptions.copies,
      pages: printOptions.pages || "all",
      monochrome: printOptions.monochrome,
      orientation: printOptions.orientation,
      paperSize: paperSize || "(driver default)",
    });

    await print(printFile, printOptions);
    console.log("PRINT SENT TO SPOOLER OK:", job.id);
  } finally {
    if (temporaryPdf) {
      try {
        fs.unlinkSync(temporaryPdf);
      } catch {}
    }
  }
}

async function notifyWindowsPaperAlert(alerts) {
  if (!Array.isArray(alerts) || alerts.length === 0) {
    lastAlertSignature = "";
    return;
  }

  const sig = alerts.map((a) => a.id).sort().join(",");
  const now = Date.now();
  // Bunyi + popup langsung saat ada alert baru, lalu ulangi tiap 20 detik selama belum diverifikasi
  if (sig === lastAlertSignature && now - lastAlertNotifyAt < 20000) {
    return;
  }

  lastAlertSignature = sig;
  lastAlertNotifyAt = now;

  const first = alerts[0];
  const reason = first.manual_processing
    ? `Ukuran Custom (Proses Manual)`
    : `${first.media}${first.laminating ? " + Laminating" : ""} (${first.size})`;
  const title = `SELF PRINTV: ${alerts.length} Pesanan Perlu Verifikasi!`;
  const body = `${first.sender_name} - ${reason} - ${first.original_name}. Buka Dashboard Admin/Stand untuk verifikasi.`;

  console.log("========================================");
  console.log("[ALARM VERIFIKASI]", title);
  console.log("Detail:", body);
  console.log("========================================");

  const safeTitle = title.replace(/'/g, "''");
  const safeBody = body.replace(/'/g, "''");

  try {
    await powershell(
      `[console]::beep(950,250); Start-Sleep -Milliseconds 120; [console]::beep(1150,250); ` +
        `Add-Type -AssemblyName System.Windows.Forms; ` +
        `$n = New-Object System.Windows.Forms.NotifyIcon; ` +
        `$n.Icon = [System.Drawing.SystemIcons]::Warning; ` +
        `$n.BalloonTipIcon = 'Warning'; ` +
        `$n.BalloonTipTitle = '${safeTitle}'; ` +
        `$n.BalloonTipText = '${safeBody}'; ` +
        `$n.Visible = $true; ` +
        `$n.ShowBalloonTip(8000); ` +
        `Start-Sleep -Seconds 2; $n.Dispose()`
    );
  } catch (err) {
    console.error("Windows alert sound/toast error:", err?.message || err);
  }
}

async function processJob() {
  if (processingJob) return;
  processingJob = true;
  let active = null;
  let localFile = null;

  try {
    const printerInfo = await getPrinterInfo();
    if (!printerInfo.ready) {
      if (printerInfo.reason !== lastSkipReason) {
        lastSkipReason = printerInfo.reason;
        console.warn("Menunggu printer siap:", printerInfo.reason);
      }
      return;
    }
    lastSkipReason = "";

    const result = await api(SERVER + "/api/agent/jobs/next");
    if (Array.isArray(result.pendingAlerts)) {
      notifyWindowsPaperAlert(result.pendingAlerts).catch(() => {});
    }
    if (result.paused) {
      if (lastSkipReason !== "PAUSED_BY_ADMIN") {
        lastSkipReason = "PAUSED_BY_ADMIN";
        console.log("Print Agent sedang DIJEDA dari Dashboard Admin.");
      }
      return;
    }
    if (!result.job) {
      return;
    }

    const job = result.job;
    active = job;

    console.log(
      "CLAIMED JOB:",
      job.id,
      job.original_name,
      `copies=${job.copies}`,
      `size=${job.size}`,
      `pages=${job.pages}`
    );

    const ext = path.extname(job.original_name || "").toLowerCase() || ".bin";
    localFile = path.join(jobsDir, `${job.id}${ext}`);

    const download = await fetch(new URL(job.file_url, SERVER), {
      headers: {
        "x-api-key": API_KEY,
        "x-agent-id": AGENT_ID,
      },
    });

    if (!download.ok) {
      throw new Error("Download gagal HTTP " + download.status);
    }

    fs.writeFileSync(localFile, Buffer.from(await download.arrayBuffer()));

    await api(SERVER + "/api/agent/jobs/" + encodeURIComponent(job.id) + "/printing", {
      method: "POST",
      body: "{}",
    });

    await printDocument(localFile, job, printerInfo);

    await api(SERVER + "/api/agent/jobs/" + encodeURIComponent(job.id) + "/complete", {
      method: "POST",
      body: "{}",
    });
  } catch (error) {
    console.error("PRINT AGENT ERROR:", error?.message || error);

    if (active) {
      try {
        await api(SERVER + "/api/agent/jobs/" + encodeURIComponent(active.id) + "/failed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            detail: String(error?.message || error || "Gagal dicetak").slice(0, 240),
          }),
        });
      } catch (reportErr) {
        console.error("GAGAL LAPOR STATUS FAILED:", reportErr?.message || reportErr);
      }
    }
  } finally {
    if (localFile) {
      try {
        fs.unlinkSync(localFile);
      } catch {}
    }
    processingJob = false;
  }
}

async function checkSelfUpdate() {
  try {
    const localContent = fs.readFileSync(__filename, "utf8");
    const localHash = crypto.createHash("sha256").update(localContent, "utf8").digest("hex");
    const meta = await api(SERVER + "/api/agent/script?meta=1");
    if (!meta?.sha256 || meta.sha256 === localHash) {
      return false;
    }
    console.log("Menemukan versi Print Agent baru dari server, mengunduh update...");
    const full = await api(SERVER + "/api/agent/script");
    if (!full?.content || typeof full.content !== "string") return false;
    const downloadedHash = crypto.createHash("sha256").update(full.content, "utf8").digest("hex");
    if (downloadedHash !== full.sha256) return false;
    fs.writeFileSync(__filename, full.content, "utf8");
    console.log("Update Print Agent selesai! Memuat ulang otomatis...");
    try {
      if (fs.existsSync(pidFile)) fs.unlinkSync(pidFile);
    } catch {}
    const child = spawn(process.execPath, [__filename], {
      cwd: __dirname,
      stdio: "ignore",
      windowsHide: true,
      detached: true,
    });
    child.unref();
    process.exit(0);
  } catch {
    return false;
  }
}

async function main() {
  console.log("========================================");
  console.log("  SELF PRINTV - WINDOWS PRINT AGENT");
  console.log("========================================");
  console.log("Server   :", SERVER);
  console.log("Agent ID :", AGENT_ID);
  console.log("Target   :", PREFERRED_PRINTER || "(otomatis printer fisik terkoneksi)");
  console.log("Office   :", findLibreOffice() ? "LibreOffice" : "Microsoft Office COM fallback");

  await checkSelfUpdate();

  await syncPrinter();

  setInterval(syncPrinter, 30000);
  setInterval(printerStatus, 5000);
  setInterval(processJob, 3000);
  setInterval(() => {
    if (!processingJob) {
      checkSelfUpdate().catch(() => {});
    }
  }, 5 * 60 * 1000);

  await processJob();
}

main();
