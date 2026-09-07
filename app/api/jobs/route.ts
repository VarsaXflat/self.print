import { NextResponse } from "next/server";
import { mkdir, readdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { detectPageCount } from "./page-counter";

const DATA = path.join(process.cwd(), "data");
const JOBS = path.join(DATA, "jobs");
const SETTINGS = path.join(DATA, "settings.json");

const allowed = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
];

async function settings() {
  try {
    return JSON.parse(await readFile(SETTINGS, "utf8"));
  } catch {
    const value = {
      maintenance: false,
      defaultPaper: "A4",
      defaultMedia: "hvs",
      prices: { hvs: 500, matte: 1000, other: 1000 },
      announcement: "",
      printer: { name: "", paperSizes: [] },
    };
    await mkdir(DATA, { recursive: true });
    await writeFile(SETTINGS, JSON.stringify(value, null, 2));
    return value;
  }
}

export async function GET() {
  const s = await settings();

  const files = await readdir(JOBS).catch(() => []);
  const jobs = [];

  for (const name of files.filter((x) => x.endsWith(".json"))) {
    try {
      jobs.push(
        JSON.parse(
          await readFile(path.join(JOBS, name), "utf8")
        )
      );
    } catch {}
  }

  jobs.sort((a, b) =>
    String(a.created_at).localeCompare(String(b.created_at))
  );

  return NextResponse.json(
    {
      jobs,
      maintenance: Boolean(s.maintenance),
      defaultPaper: s.defaultPaper || "A4",
      defaultMedia: s.defaultMedia || "hvs",
      prices: {
        hvs: Number(s.prices?.hvs ?? 500),
        matte: Number(s.prices?.matte ?? 1000),
        other: Number(s.prices?.other ?? 1000),
      },
      announcement: s.announcement || "",
      printer: {
        name: s.printer?.name || "",
        paperSizes: Array.isArray(s.printer?.paperSizes)
          ? s.printer.paperSizes
          : [],
      },
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    }
  );
}
export async function POST(req: Request) {
  const s = await settings();
  if (s.maintenance) {
    return NextResponse.json({ error: "Layanan sedang maintenance." }, { status: 503 });
  }

  const form = await req.formData();
  const file = form.get("file");
  const senderName = String(form.get("sender_name") || '').trim();
  const senderPhone = String(form.get("sender_phone") || '').trim();
  if (!senderName) {
    return NextResponse.json({ error: "Nama pengirim wajib diisi." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File wajib dipilih." }, { status: 400 });
  }
  if (!allowed.includes(file.type)) {
    return NextResponse.json({ error: "Format file belum didukung." }, { status: 400 });
  }
  if (file.size > 50 * 1024 * 1024) {
    return NextResponse.json({ error: "Ukuran maksimum 50 MB." }, { status: 400 });
  }

  const id = Date.now().toString();
  await mkdir(JOBS, { recursive: true });
  const ext = path.extname(file.name).toLowerCase();
  const filename = `${id}${ext}`;
  const fileBuffer = Buffer.from(await file.arrayBuffer());
  const detectedPages = Math.max(1, Number(form.get("detected_pages") || 0));
  if (!detectedPages) {
    return NextResponse.json({ error: "Jumlah halaman belum dihitung saat upload." }, { status: 400 });
  }
  await writeFile(path.join(JOBS, filename), fileBuffer);

  const copies = Math.max(1, Number(form.get("copies") || 1));
  const color = String(form.get("color") || "bw");
  const media = String(form.get("media") || s.defaultMedia || "hvs");
  const size = String(form.get("size") || s.defaultPaper || "A4");
  const orientation = String(form.get('orientation') || 'portrait').toLowerCase() === 'landscape' ? 'landscape' : 'portrait';
  const pages = String(form.get("pages") || "all").trim() || "all";
    const laminating = String(form.get('laminating') || 'false') === 'true';
const nativeSettings = String(form.get("native_settings") || "true") === "true";
  const note = String(form.get("note") || "").trim();
  const customSize = size === "custom";
  if (customSize && !note) {
    return NextResponse.json({ error: "Ukuran Custom wajib dijelaskan pada Note / Catatan." }, { status: 400 });
  }

  // Hitung jumlah halaman yang dipilih bila page range tersedia.
  // Contoh: 1-3,5,8-10 => 7 halaman.
  function countSelectedPages(value: string): number | null {
    if (!value || value.toLowerCase() === "all") return null;

    let count = 0;

    for (const part of value.split(",")) {
      const p = part.trim();
      if (!p) continue;

      if (/^\d+$/.test(p)) {
        count += 1;
        continue;
      }

      const range = p.match(/^(\\d+)\\s*-\\s*(\\d+)$/);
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

  const requestedPages = countSelectedPages(pages);
  const selectedPages = requestedPages === null
    ? detectedPages
    : Math.min(requestedPages, detectedPages);

  const pricePerSheet = Math.max(
    0,
    Number(
      media === "hvs"
        ? (color === "color" ? s.prices?.color : s.prices?.hvs)
        : s.prices?.other
    ) || 0
  );

  // Untuk page range yang diketahui:
  // lembar = halaman terpilih x jumlah copy.
  // "all" belum dipaksakan menjadi 1 lembar karena jumlah halaman
  // dokumen harus diketahui dari file/agent.
  const sheetsPerCopy = selectedPages;
  const totalSheets = sheetsPerCopy * copies;

    const laminatingPricePerSheet = laminating ? 5000 : 0;
  const total = (pricePerSheet + laminatingPricePerSheet) * totalSheets;

  const job = {
    id,
    sender_name: senderName,
    sender_phone: senderPhone,
    original_name: file.name,
    filename,
    ext,
    copies,
    color,
    media,
    laminating,
    laminating_price_per_sheet: laminatingPricePerSheet,
    size,
 orientation,
    custom_size: customSize,
    manual_processing: customSize,
    pages,
    detected_pages: detectedPages,
    selected_pages: selectedPages,
    sheets_per_copy: sheetsPerCopy,
    total_sheets: totalSheets,
    native_settings: nativeSettings,
    note,
    price_per_sheet: pricePerSheet,
    total_price: total,
    status: "queued",
    status_detail: customSize ? "Menunggu proses manual oleh admin" : "Menunggu antrean",
    paper_alert_pending: media !== 'hvs' || laminating,
    paper_verified: media === 'hvs' && !laminating,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await writeFile(path.join(JOBS, `${id}.json`), JSON.stringify(job, null, 2));
  return NextResponse.json({ ...job, maintenance: false });
}











