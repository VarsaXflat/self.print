const fs = require("fs");

const file = "app/api/jobs/route.ts";
let s = fs.readFileSync(file, "utf8");

const old = `  const pages = String(form.get("pages") || "all").trim() || "all";
  const nativeSettings = String(form.get("native_settings") || "true") === "true";
  const note = String(form.get("note") || "").trim();
  const pricePerSheet = Number(
    media === "hvs"
      ? (color === "color" ? s.prices.color : s.prices.hvs)
      : s.prices.other
  ) || 0;
  const total = pricePerSheet * copies;`;

const neu = `  const pages = String(form.get("pages") || "all").trim() || "all";
  const nativeSettings = String(form.get("native_settings") || "true") === "true";
  const note = String(form.get("note") || "").trim();

  // Hitung jumlah halaman yang dipilih bila page range tersedia.
  // Contoh: 1-3,5,8-10 => 7 halaman.
  function countSelectedPages(value: string): number | null {
    if (!value || value.toLowerCase() === "all") return null;

    let count = 0;

    for (const part of value.split(",")) {
      const p = part.trim();
      if (!p) continue;

      if (/^\\\\d+$/.test(p)) {
        count += 1;
        continue;
      }

      const range = p.match(/^(\\\\d+)\\\\s*-\\\\s*(\\\\d+)$/);
      if (range) {
        const start = Number(range[1]);
        const end = Number(range[2]);

        if (start >= 1 && end >= start) {
          count += end - start + 1;
        }
      }
    }

    return count > 0 ? count : null;
  }

  const selectedPages = countSelectedPages(pages);

  const pricePerSheet = Number(
    media === "hvs"
      ? (color === "color" ? s.prices.color : s.prices.hvs)
      : s.prices.other
  ) || 0;

  // Untuk page range yang diketahui:
  // lembar = halaman terpilih x jumlah copy.
  // "all" belum dipaksakan menjadi 1 lembar karena jumlah halaman
  // dokumen harus diketahui dari file/agent.
  const sheetsPerCopy = selectedPages ?? null;
  const totalSheets = sheetsPerCopy === null
    ? null
    : sheetsPerCopy * copies;

  const total = totalSheets === null
    ? null
    : pricePerSheet * totalSheets;`;

if (!s.includes(old)) {
  throw new Error("JOB_PRICING_BLOCK_NOT_FOUND");
}

s = s.replace(old, neu);

const oldJob = `    pages,
    native_settings: nativeSettings,
    note,
    price_per_sheet: pricePerSheet,
    total_price: total,
    status: "queued",`;

const newJob = `    pages,
    selected_pages: selectedPages,
    sheets_per_copy: sheetsPerCopy,
    total_sheets: totalSheets,
    native_settings: nativeSettings,
    note,
    price_per_sheet: pricePerSheet,
    total_price: total,
    status: "queued",`;

if (!s.includes(oldJob)) {
  throw new Error("JOB_OBJECT_BLOCK_NOT_FOUND");
}

s = s.replace(oldJob, newJob);

fs.writeFileSync(file, s, "utf8");

console.log("JOB PRICING PATCHED");