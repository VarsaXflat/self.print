const fs = require("fs");

const file = "agent.js";

const code = String.raw`const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { print } = require("pdf-to-printer");

const execFileAsync = promisify(execFile);

const SERVER =
  process.env.PRINT_SERVER ||
  "http://localhost:3000";

const API_KEY =
  process.env.AGENT_API_KEY ||
  "TEST-123";

const PRINTER =
  process.env.PRINTER_NAME ||
  "";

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

    console.log(
      "Printer:",
      printer.name || "(tidak ditemukan)"
    );

    console.log(
      "Kertas driver:",
      printer.paperSizes.length
        ? printer.paperSizes.join(", ")
        : "(tidak tersedia)"
    );
  } catch (error) {
    console.error(
      "Printer capability error:",
      error?.message || error
    );
  }
}

async function printerStatus() {
  try {
    const printer =
      await getPrinterInfo();

    if (!printer.name) {
      return;
    }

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
  } catch (error) {
    console.error(
      "Printer status error:",
      error?.message || error
    );
  }
}

async function nativePrint(file) {
  await execFileAsync(
    POWERSHELL,
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Start-Process -LiteralPath " +
      "'" +
      file.replace(/'/g, "''") +
      "'" +
      " -Verb Print"
    ],
    {
      windowsHide: true,
      maxBuffer: 1024 * 1024
    }
  );
}

async function processJob() {
  let active = null;

  try {
    const result =
      await api(
        SERVER +
        "/api/agent/jobs/next"
      );

    if (!result.job) {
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
              API_KEY
          }
        }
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
      await print(
        local,
        {
          printer:
            PRINTER ||
            undefined,

          copies:
            Number(job.copies) || 1,

          pages:
            job.pages &&
            job.pages !== "all"
              ? job.pages
              : undefined,

          monochrome:
            job.color === "bw",

          silent: true
        }
      );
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
        local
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
`;

fs.writeFileSync(
  file,
  code,
  "utf8"
);

console.log(
  "AGENT WINDOWS PRINTER REBUILT"
);