const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { print } = require("pdf-to-printer");
const PDFDocument = require("pdfkit");

const execFileAsync = promisify(execFile);

const SERVER =
  process.env.PRINT_SERVER ||
  "http://localhost:3000";

const API_KEY =
  process.env.AGENT_API_KEY ||
  "TEST-123";

const AGENT_ID =
  process.env.AGENT_ID ||
  "STAND-01";

const PRINTER =
  process.env.PRINTER_NAME ||
  "Microsoft Print to PDF";
let lastPrinterCapabilityKey = "";

const POWERSHELL =
  "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";

const jobsDir =
  path.join(__dirname, "jobs");

fs.mkdirSync(
  jobsDir,
  { recursive: true }
);

async function api(url, options = {}) {
  const response = await fetch(
    url,
    {
      ...options,
headers: {
  "x-api-key": API_KEY,
  "x-agent-id": AGENT_ID,
        ...(options.headers || {})
      }
    }
  );

  const text =
    await response.text();

  if (!response.ok) {
    throw new Error(
      "HTTP " +
      response.status +
      ": " +
      text
    );
  }

  return text
    ? JSON.parse(text)
    : {};
}

async function powershell(command) {
  const result =
    await execFileAsync(
      POWERSHELL,
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        command
      ],
      {
        windowsHide: true,
        maxBuffer: 1024 * 1024 * 10
      }
    );

  return result.stdout.trim();
}

function asArray(value) {
  if (value == null) {
    return [];
  }

  if (Array.isArray(value)) {
    return value;
  }

  return [value];
}

async function getPrinterInfo() {
  const output =
    await powershell(
      "Get-CimInstance Win32_Printer " +
      "| Select-Object Name,Default,PrinterStatus,PrinterState,WorkOffline,DetectedErrorState,PrinterPaperNames " +
      "| ConvertTo-Json -Compress -Depth 5"
    );

  if (!output) {
    return {
      name: PRINTER,
      paperSizes: [],
      status: null
    };
  }

  let printers;

  try {
    printers = JSON.parse(output);
  } catch {
    printers = [];
  }

  printers = asArray(printers);

  let chosen = null;

  if (PRINTER) {
    chosen =
      printers.find(
        p =>
          p &&
          String(p.Name || "") === PRINTER
      ) || null;
  }

  if (!chosen) {
    chosen =
      printers.find(
        p =>
          p &&
          (
            p.Default === true ||
            String(p.Default).toLowerCase() === "true"
          )
      ) || null;
  }

  if (!chosen) {
    chosen =
      printers[0] || null;
  }

  return {
    name:
      chosen?.Name ||
      PRINTER ||
      "",

    paperSizes:
      asArray(
        chosen?.PrinterPaperNames
      )
      .filter(Boolean)
      .map(String),

    status: chosen
      ? {
          PrinterStatus:
            chosen.PrinterStatus ?? null,

          PrinterState:
            chosen.PrinterState ?? null,

          WorkOffline:
            chosen.WorkOffline ?? null,

          ErrorState:
            chosen.DetectedErrorState ?? null
        }
      : null
  };
}

async function syncPrinter() {
  try {
    const printer =
      await getPrinterInfo();

    await api(
      SERVER +
      "/api/agent/printer",
      {
        method: "POST",
        headers: {
          "Content-Type":
            "application/json"
        },
        body: JSON.stringify(
          printer
        )
      }
    );

    const stablePaperSizes = [...new Set((printer.paperSizes || []).map(String))].sort();
    const capabilityKey = JSON.stringify({
      name: printer.name || "",
      paperSizes: stablePaperSizes
    });

    if (capabilityKey !== lastPrinterCapabilityKey) {
      lastPrinterCapabilityKey = capabilityKey;
      console.log("Printer:", printer.name || "(tidak ditemukan)");
      console.log(
        "Kertas driver:",
        stablePaperSizes.length
          ? stablePaperSizes.join(", ")
          : "(tidak tersedia)"
      );
    }

  } catch (error) {
    processingJob = false;
    console.error(
      "Printer capability error:",
      error?.message || error
    );
  }
}

async function printerStatus() {
  try {
    const printer = await getPrinterInfo();

    if (!printer.name) {
      return;
    }

    await api(
      SERVER + "/api/agent/printer",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(printer)
      }
    );
  } catch (error) {
    console.error(
      "Printer status error:",
      error?.message || error
    );
  }
}


async function imageToPdf(imageFile,pdfFile,size,orientation="portrait") {
  const sizes = {
    A4: [595.28, 841.89],
    F4: [612, 936]
  };
  let page = sizes[String(size || "A4")] || sizes.A4;
  if (orientation === "landscape") page = [page[1], page[0]];
  await new Promise((resolve,reject) => {
    const doc = new PDFDocument({ size: page, margin: 0 });
    const out = fs.createWriteStream(pdfFile);
    out.on("finish", resolve);
    out.on("error", reject);
    doc.on("error", reject);
    doc.pipe(out);
    doc.image(imageFile, 0, 0, {
      fit: [page[0], page[1]],
      align: "center",
      valign: "center"
    });
    doc.end();
  });
}

async function nativePrint(file, job, printerName) {
  const ext = path.extname(file).toLowerCase();
  let printFile = file;
  let temporaryPdf = null;

  console.log("=== NATIVE PRINT START ===");
  console.log("SOURCE:", file);
  console.log("SOURCE EXISTS:", fs.existsSync(file));
  console.log("PRINTER:", printerName || PRINTER || "EPSON L3210 Series");
  console.log("SIZE:", job.size);
  console.log("COPIES:", job.copies);

  if (ext === ".png" || ext === ".jpg" || ext === ".jpeg") {
    temporaryPdf = path.join(jobsDir, String(job.id) + "-print.pdf");
    console.log("CONVERTING IMAGE TO:", temporaryPdf);
    await imageToPdf(file, temporaryPdf, job.size, job.orientation);
    printFile = temporaryPdf;
    console.log("PDF EXISTS:", fs.existsSync(printFile));
    console.log("PDF SIZE:", fs.existsSync(printFile) ? fs.statSync(printFile).size : 0);
  }

  const targetPrinter = printerName || PRINTER || "EPSON L3210 Series";
  console.log("PRINT FILE:", printFile);
  console.log("PRINT TARGET:", targetPrinter);
  console.log("CALLING PDF-TO-PRINTER...");

  try {
    await print(printFile, {
      printer: targetPrinter,
      copies: Number(job.copies) || 1,
      pages: job.pages && job.pages !== "all" ? job.pages : undefined,
      monochrome: job.color === "bw",
      silent: false
    });
    console.log("PDF-TO-PRINTER RETURNED OK");
  } catch (error) {
    console.error("PDF-TO-PRINTER ERROR:", error?.message || error);
    throw error;
  }

  if (temporaryPdf) try { fs.unlinkSync(temporaryPdf); console.log("TEMP PDF DELETED:", temporaryPdf); } catch (e) { console.error("TEMP PDF CLEANUP ERROR:", e?.message || e); }
  console.log("=== NATIVE PRINT END ===");
}
let processingJob = false;

async function processJob() {
  if (processingJob) return;
  processingJob = true;
  let active = null;

  try {
    const result =
      await api(
        SERVER +
        "/api/agent/jobs/next"
      );

    if (!result.job) {
      processingJob = false;
      return;
    }

    const job =
      result.job;

    active = job;

    console.log(
      "JOB",
      job.id,
      job.original_name,
      job.copies,
      job.size,
      job.pages
    );

    const ext =
      path
        .extname(
          job.original_name || ""
        )
        .toLowerCase() ||
      ".bin";

    const local =
      path.join(
        jobsDir,
        String(job.id) +
        ext
      );

    const download =
      await fetch(
        new URL(
          job.file_url,
          SERVER
        ),
        {
headers: {
  "x-api-key":
    API_KEY,
  "x-agent-id":
    AGENT_ID
}        }
      );

    if (!download.ok) {
      throw new Error(
        "Download gagal " +
        download.status
      );
    }

    fs.writeFileSync(
      local,
      Buffer.from(
        await download.arrayBuffer()
      )
    );

    await api(
      SERVER +
      "/api/agent/jobs/" +
      job.id +
      "/printing",
      {
        method: "POST",
        body: "{}"
      }
    );

    if (ext === ".pdf") {
      await print(local, {
        printer: PRINTER || undefined,
        copies: Number(job.copies) || 1,
        pages: job.pages && job.pages !== "all" ? job.pages : undefined,
 monochrome: job.color === "bw",
 orientation: job.orientation === "landscape" ? "landscape" : "portrait",
 silent: true
 });
    } else {
      console.log(
        "Native print:",
        ext
      );

      if (
        job.pages &&
        job.pages !== "all"
      ) {
        console.log(
          "Page range format non-PDF:",
          job.pages
        );
      }

      await nativePrint(
        local,
        job,
        (await getPrinterInfo()).name
      );
    }

    await api(
      SERVER +
      "/api/agent/jobs/" +
      job.id +
      "/complete",
      {
        method: "POST",
        body: "{}"
      }
    );

    try {
      fs.unlinkSync(local);
    } catch {}
  } catch (error) {
    console.error(
      "PRINT AGENT ERROR",
      error
    );

    if (active) {
      try {
        await api(
          SERVER +
          "/api/agent/jobs/" +
          active.id +
          "/failed",
          {
            method: "POST",
            body: "{}"
          }
        );
      } catch {}
    }
  }
}

async function main() {
  console.log(
    "PRINT AGENT V2 - WINDOWS PRINTER"
  );

  await syncPrinter();

  setInterval(
    syncPrinter,
    30000
  );

  setInterval(
    printerStatus,
    5000
  );

  setInterval(
    processJob,
    3000
  );

  await processJob();
}

main();


