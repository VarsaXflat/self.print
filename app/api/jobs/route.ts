import { getSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { detectPageCount } from "./page-counter";
import {
  ALL_MEDIA_KEYS,
  ALL_PAPER_KEYS,
  DEFAULT_PAYMENT_CONFIG,
  getAgentRegistry,
  normalizePaymentConfig,
} from "@/lib/agent-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

const SAFE_STORAGE_PATH = /^jobs\/[a-z0-9-]+\/[a-z0-9-]+\.[a-z0-9]+$/i;
const SAFE_JOB_ID = /^[a-z0-9-]+$/i;

const allowedMimeTypes = new Set([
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
]);

const allowedExtensions = new Set([
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
]);

const countableExtensions = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
]);

const ALLOWED_MEDIA = new Set([
  "hvs",
  "matte",
  "premium_glossy",
  "photo_glossy",
  "other",
]);

const ALLOWED_SIZES = new Set(["A4", "F4", "custom"]);

function sanitizeJobForConsumer(job: any, isOwner: boolean) {
  const base = {
    id: job.id,
    sender_name: job.sender_name,
    original_name: job.original_name,
    status: job.status,
    status_detail: job.status_detail,
    copies: job.copies,
    detected_pages: job.detected_pages,
    selected_pages: job.selected_pages,
    total_sheets: job.total_sheets,
    created_at: job.created_at,
    updated_at: job.updated_at,
  };

  if (!isOwner) {
    return base;
  }

  return {
    ...base,
    chat_token: job.chat_token,
    media: job.media,
    size: job.size,
    color: job.color,
    orientation: job.orientation,
    pages: job.pages,
    laminating: job.laminating,
    price_per_sheet: job.price_per_sheet,
    laminating_price_per_sheet: job.laminating_price_per_sheet,
    total_price: job.total_price,
    history_expires_at: job.history_expires_at,
    manual_processing: job.manual_processing,
    paper_alert_pending: job.paper_alert_pending,
    paper_verified: job.paper_verified,
  };
}

const defaultSettings = {
  maintenance: false,
  defaultPaper: "A4",
  defaultMedia: "hvs",
  prices: {
    hvs: 500,
    matte: 1000,
    other: 1000,
    color: 1000,
  },
  announcement: "",
  printer: {
    name: "",
    paperSizes: [],
  },
};

async function settings() {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return defaultSettings;
  }

  return {
    maintenance: Boolean(data.maintenance),
    defaultPaper: String(data.default_paper || "A4"),
    defaultMedia: String(data.default_media || "hvs"),
    prices: {
      ...defaultSettings.prices,
      ...(data.prices || {}),
    },
    announcement: String(data.announcement || ""),
    printer: {
      ...defaultSettings.printer,
      ...(data.printer || {}),
    },
  };
}

function countSelectedPages(
  value: string
): number | null {
  if (
    !value ||
    value.toLowerCase() === "all"
  ) {
    return null;
  }

  let count = 0;

  for (const part of value.split(",")) {
    const p = part.trim();

    if (!p) continue;

    if (/^\d+$/.test(p)) {
      count += 1;
      continue;
    }

    const range = p.match(
      /^(\d+)\s*-\s*(\d+)$/
    );

    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);

      if (
        start >= 1 &&
        end >= start
      ) {
        count += end - start + 1;
      }
    }
  }

  return count > 0 ? count : null;
}

export async function GET(req: Request) {
  try {
    const s = await settings();

    const url = new URL(req.url);
    const deviceToken =
      url.searchParams.get("device_token") || "";

    const supabase = getSupabase();

    const { data: jobs, error } = await supabase
      .from("jobs")
      .select("*")
      .order("created_at", {
        ascending: true,
      });

    if (error) {
      throw error;
    }

    const now = Date.now();

    const visibleJobs = (jobs || [])
      .filter((job: any) => {
        const status = String(job.status || "");

        const active = ["queued", "claimed", "printing"].includes(status);

        // Queue aktif tetap terlihat umum (tanpa data privat).
        if (active) {
          return true;
        }

        // History hanya milik device ini.
        if (
          !deviceToken ||
          String(job.consumer_device_token || "") !== deviceToken
        ) {
          return false;
        }

        // History tanpa expiry tidak ditampilkan.
        if (!job.history_expires_at) {
          return false;
        }

        const expiresAt = new Date(job.history_expires_at).getTime();

        return Number.isFinite(expiresAt) && expiresAt > now;
      })
      .map((job: any) => {
        const isOwner =
          Boolean(deviceToken) &&
          String(job.consumer_device_token || "") === deviceToken;
        return sanitizeJobForConsumer(job, isOwner);
      });

    const reg = getAgentRegistry(s.printer || {});
    const { data: activeAgents } = await supabase
      .from("agents")
      .select("id, name, printer_name, last_seen")
      .order("created_at", { ascending: true });

    const ONLINE_WINDOW_MS = 35 * 1000;
    const globalEnabled = s.printer?.agentEnabled !== false;

    const stands = (activeAgents || [])
      .filter((a: any) => {
        const e = reg[a.id];
        return !e || e.enabled !== false;
      })
      .map((a: any) => {
        const e = reg[a.id];
        const p = normalizePaymentConfig(e?.payment);
        const lastSeenMs = a.last_seen ? new Date(a.last_seen).getTime() : 0;
        const online = Boolean(lastSeenMs) && now - lastSeenMs <= ONLINE_WINDOW_MS;
        const standOpen = e ? e.stand_open !== false : true;
        const standActive = e ? e.stand_active !== false : true;
        const supportedMedia =
          Array.isArray(e?.supported_media) && e.supported_media.length > 0
            ? e.supported_media
            : [...ALL_MEDIA_KEYS];
        const supportedPapers =
          Array.isArray(e?.supported_papers) && e.supported_papers.length > 0
            ? e.supported_papers
            : [...ALL_PAPER_KEYS];

        return {
          id: String(a.id),
          name: String(a.name || a.id),
          printer_name: String(a.printer_name || ""),
          online,
          standOpen,
          accepting: online && globalEnabled && standOpen && standActive,
          standActive,
          defaultPaper: String(e?.default_paper || s.defaultPaper || "A4"),
          defaultMedia: String(e?.default_media || s.defaultMedia || "hvs"),
          supportedMedia,
          supportedPapers,
          payment: {
            cod: p.cod,
            bank: p.bank,
            qris: {
              ...p.qris,
              imageUrl: p.qris.storagePath
                ? `/api/qris/${encodeURIComponent(String(a.id))}`
                : "",
            },
          },
        };
      });

    const preferredStand =
      stands.find((st) => st.accepting) ||
      stands.find((st) => st.standActive) ||
      stands[0] ||
      null;

    const activePayment = preferredStand
      ? {
          standId: preferredStand.id,
          standName: preferredStand.name,
          ...preferredStand.payment,
        }
      : {
          standId: "",
          standName: "",
          cod: DEFAULT_PAYMENT_CONFIG.cod,
          bank: DEFAULT_PAYMENT_CONFIG.bank,
          qris: { ...DEFAULT_PAYMENT_CONFIG.qris, imageUrl: "" },
        };

    return NextResponse.json(
      {
        jobs: visibleJobs,
        maintenance: s.maintenance,
        defaultPaper: s.defaultPaper,
        defaultMedia: s.defaultMedia,
        prices: {
          hvs: Number(
            s.prices?.hvs ?? 500
          ),
          matte: Number(
            s.prices?.matte ?? 1000
          ),
          other: Number(
            s.prices?.other ?? 1000
          ),
          color: Number(
            s.prices?.color ?? 1000
          ),
        },
        announcement: s.announcement,
        stands,
        payment: activePayment,
        printer: {
          name:
            s.printer?.name || "",
          paperSizes:
            Array.isArray(
              s.printer?.paperSizes
            )
              ? s.printer.paperSizes
              : [],
        },
      },
      {
        headers: {
          "Cache-Control":
            "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (error) {
    console.error(
      "GET JOBS ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal mengambil data antrean.",
      },
      { status: 500 }
    );
  }
}
export async function POST(req: Request) {
  try {
    const s = await settings();

    if (s.maintenance) {
      return NextResponse.json(
        {
          error:
            "Layanan sedang maintenance.",
        },
        { status: 503 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");

    let consumerDeviceToken = "";
    let senderName = "";
    let senderPhone = "";
    let rawCopies = 1;
    let rawColor = "bw";
    let rawMedia = s.defaultMedia || "hvs";
    let rawSize = s.defaultPaper || "A4";
    let rawOrientation = "portrait";
    let pages = "all";
    let laminating = false;
    let nativeSettings = true;
    let note = "";
    let paymentMethod = "";
    let targetAgentId = "";

    let id = "";
    let ext = "";
    let filename = "";
    let originalName = "";
    let storagePath = "";
    let fileBuffer: Buffer | null = null;
    let uploadedByClient = false;

    const supabase = getSupabase();

    if (isJson) {
      const body = await req.json().catch(() => ({}));
      consumerDeviceToken = String(body.consumer_device_token || "").trim();
      senderName = String(body.sender_name || "").trim();
      senderPhone = String(body.sender_phone || "").trim();
      rawCopies = Number(body.copies || 1);
      rawColor = String(body.color || "bw").toLowerCase();
      rawMedia = String(body.media || s.defaultMedia || "hvs").toLowerCase();
      rawSize = String(body.size || s.defaultPaper || "A4");
      rawOrientation = String(body.orientation || "portrait").toLowerCase();
      pages = String(body.pages || "all").trim() || "all";
      laminating = Boolean(body.laminating === true || String(body.laminating) === "true");
      nativeSettings = body.native_settings === undefined ? true : Boolean(body.native_settings === true || String(body.native_settings) === "true");
      note = String(body.note || "").trim();
      paymentMethod = String(body.payment_method || "").trim().toLowerCase();
      targetAgentId = String(body.target_agent_id || "").trim().toUpperCase();

      id = String(body.job_id || "").trim();
      storagePath = String(body.storage_path || "").trim();
      originalName = String(body.original_name || "").trim();
      filename = String(body.filename || "").trim();
      ext = String(body.ext || "").toLowerCase().trim();
      uploadedByClient = true;

      if (!senderName) {
        return NextResponse.json({ error: "Nama pengirim wajib diisi." }, { status: 400 });
      }
      if (!consumerDeviceToken) {
        return NextResponse.json(
          { error: "Identitas perangkat tidak ditemukan. Silakan muat ulang halaman." },
          { status: 400 }
        );
      }
      if (!SAFE_JOB_ID.test(id) || !SAFE_STORAGE_PATH.test(storagePath) || !allowedExtensions.has(ext)) {
        return NextResponse.json({ error: "Data file unggahan tidak valid." }, { status: 400 });
      }
      if (!filename) {
        filename = `${id}${ext}`;
      }
      if (!originalName) {
        originalName = filename;
      }

      const { data: downloaded, error: dlError } = await supabase.storage
        .from("print-files")
        .download(storagePath);

      if (dlError || !downloaded) {
        return NextResponse.json(
          { error: "File unggahan tidak ditemukan di penyimpanan." },
          { status: 400 }
        );
      }

      fileBuffer = Buffer.from(await downloaded.arrayBuffer());
      if (fileBuffer.length <= 0 || fileBuffer.length > 50 * 1024 * 1024) {
        await supabase.storage.from("print-files").remove([storagePath]);
        return NextResponse.json({ error: "Ukuran file tidak valid (maksimum 50 MB)." }, { status: 400 });
      }
    } else {
      const form = await req.formData();

      consumerDeviceToken = String(form.get("consumer_device_token") || "").trim();
      const file = form.get("file");
      senderName = String(form.get("sender_name") || "").trim();
      senderPhone = String(form.get("sender_phone") || "").trim();
      rawCopies = Number(form.get("copies") || 1);
      rawColor = String(form.get("color") || "bw").toLowerCase();
      rawMedia = String(form.get("media") || s.defaultMedia || "hvs").toLowerCase();
      rawSize = String(form.get("size") || s.defaultPaper || "A4");
      rawOrientation = String(form.get("orientation") || "portrait").toLowerCase();
      pages = String(form.get("pages") || "all").trim() || "all";
      laminating = String(form.get("laminating") || "false") === "true";
      nativeSettings = String(form.get("native_settings") || "true") === "true";
      note = String(form.get("note") || "").trim();
      paymentMethod = String(form.get("payment_method") || "").trim().toLowerCase();
      targetAgentId = String(form.get("target_agent_id") || "").trim().toUpperCase();

      if (!senderName) {
        return NextResponse.json({ error: "Nama pengirim wajib diisi." }, { status: 400 });
      }
      if (!consumerDeviceToken) {
        return NextResponse.json(
          { error: "Identitas perangkat tidak ditemukan. Silakan muat ulang halaman." },
          { status: 400 }
        );
      }
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "File wajib dipilih." }, { status: 400 });
      }
      if (file.size <= 0) {
        return NextResponse.json({ error: "File kosong." }, { status: 400 });
      }
      if (file.size > 50 * 1024 * 1024) {
        return NextResponse.json({ error: "Ukuran maksimum 50 MB." }, { status: 400 });
      }

      const rawExt = (file.name.split(".").pop() || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      ext = rawExt ? `.${rawExt}` : "";

      const mimeAllowed =
        !file.type ||
        file.type === "application/octet-stream" ||
        allowedMimeTypes.has(file.type);
      if (!allowedExtensions.has(ext) || !mimeAllowed) {
        return NextResponse.json({ error: "Format file belum didukung." }, { status: 400 });
      }

      id = `${Date.now()}-${randomBytes(3).toString("hex")}`;
      filename = `${id}${ext}`;
      originalName = file.name;
      storagePath = `jobs/${id}/${filename}`;
      fileBuffer = Buffer.from(await file.arrayBuffer());

      const { error: storageError } = await supabase.storage
        .from("print-files")
        .upload(storagePath, fileBuffer, {
          contentType: file.type || "application/octet-stream",
          upsert: false,
        });

      if (storageError) {
        console.error("SUPABASE STORAGE UPLOAD FAILED:", storageError);
        return NextResponse.json({ error: "File gagal disimpan ke server." }, { status: 500 });
      }
    }

    let detectedPages = 1;
    if (countableExtensions.has(ext)) {
      try {
        detectedPages = Math.max(1, await detectPageCount(fileBuffer!, ext));
      } catch (err) {
        console.error("SERVER PAGE COUNT ERROR:", err);
        await supabase.storage.from("print-files").remove([storagePath]);
        return NextResponse.json(
          {
            error:
              "Jumlah halaman dokumen gagal dibaca. Pastikan file tidak rusak atau terenkripsi.",
          },
          { status: 400 }
        );
      }
    }

    if (!Number.isInteger(rawCopies) || rawCopies < 1 || rawCopies > 500) {
      if (uploadedByClient || storagePath) {
        await supabase.storage.from("print-files").remove([storagePath]);
      }
      return NextResponse.json(
        { error: "Jumlah salinan harus antara 1 sampai 500." },
        { status: 400 }
      );
    }
    const copies = rawCopies;
    const color = rawColor === "color" ? "color" : "bw";
    const media = ALLOWED_MEDIA.has(rawMedia) ? rawMedia : "hvs";
    const size = ALLOWED_SIZES.has(rawSize) ? rawSize : "A4";
    const orientation = rawOrientation === "landscape" ? "landscape" : "portrait";
    const customSize = size === "custom";

    if (customSize && !note) {
      await supabase.storage.from("print-files").remove([storagePath]);
      return NextResponse.json(
        { error: "Ukuran Custom wajib dijelaskan pada Note / Catatan." },
        { status: 400 }
      );
    }

    if (targetAgentId) {
      const reg = getAgentRegistry(s.printer || {});
      if (reg[targetAgentId]?.stand_open === false) {
        if (storagePath) {
          await supabase.storage.from("print-files").remove([storagePath]);
        }
        return NextResponse.json(
          { error: "Stand tujuan sedang TUTUP. Silakan pilih stand lain atau coba lagi nanti." },
          { status: 503 }
        );
      }
    }

    const requestedPages = countSelectedPages(pages);

    const selectedPages =
      requestedPages === null
        ? detectedPages
        : Math.min(requestedPages, detectedPages);

    const pricePerSheet = Math.max(
      0,
      Number(
        media === "hvs"
          ? color === "color"
            ? s.prices?.color ?? 1000
            : s.prices?.hvs ?? 500
          : media === "matte"
          ? s.prices?.matte ?? s.prices?.other ?? 1000
          : s.prices?.other ?? 1000
      ) || 0
    );

    const sheetsPerCopy = selectedPages;
    const totalSheets = sheetsPerCopy * copies;
    const laminatingPricePerSheet = laminating ? 5000 : 0;
    const total = (pricePerSheet + laminatingPricePerSheet) * totalSheets;
    const chatToken = randomBytes(32).toString("hex");
    const now = new Date().toISOString();
    const historyExpiresAt = null;

    const paymentLabel =
      paymentMethod === "qris"
        ? "QRIS"
        : paymentMethod === "bank"
        ? "Transfer Bank"
        : paymentMethod === "cod"
        ? "COD (Bayar di Tempat)"
        : "";
    const finalNote = paymentLabel
      ? note
        ? `[Bayar: ${paymentLabel}] ${note}`
        : `[Bayar: ${paymentLabel}]`
      : note;

    const job = {
      id,
      sender_name: senderName,
      sender_phone: senderPhone,
      chat_token: chatToken,
      consumer_device_token: consumerDeviceToken,
      original_name: originalName,
      filename,
      ext,
      storage_path: storagePath,
      copies,
      color,
      media,
      laminating,
      laminating_price_per_sheet:
        laminatingPricePerSheet,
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
      note: finalNote,
      price_per_sheet: pricePerSheet,
      total_price: total,
      status: "queued",
      status_detail: customSize
        ? "Menunggu proses manual oleh admin"
        : "Menunggu antrean",
      paper_alert_pending:
        media !== "hvs" || laminating,
      paper_verified:
        media === "hvs" && !laminating,

      history_expires_at:
        historyExpiresAt,

      admin_hidden: false,
      agent_id: targetAgentId || null,

      created_at: now,
      updated_at: now,
    };

    const {
      data,
      error: jobError,
    } = await supabase
      .from("jobs")
      .insert(job)
      .select("*")
      .single();

    if (jobError) {
      console.error(
        "SUPABASE SAVE JOB FAILED:",
        jobError
      );

      await supabase.storage
        .from("print-files")
        .remove([storagePath]);

      return NextResponse.json(
        {
          error:
            "Data job gagal disimpan.",
        },
        { status: 500 }
      );
    }

    // Opsional: kirim notifikasi Telegram ke HP operator jika TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID diatur
    if (job.paper_alert_pending || job.manual_processing) {
      const tgToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
      const tgChatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
      if (tgToken && tgChatId) {
        const tgText = [
          "⚠️ *SELF PRINTV — PERLU VERIFIKASI KERTAS / MANUAL*",
          `Pengirim: ${senderName}${senderPhone ? ` (${senderPhone})` : ""}`,
          `File: ${originalName}`,
          `Media: ${media} · Ukuran: ${size}${laminating ? " · Laminating" : ""}`,
          customSize ? `Catatan Custom: ${note}` : "",
          "Silakan buka Dashboard Admin/Stand untuk verifikasi.",
        ]
          .filter(Boolean)
          .join("\n");
        fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: tgChatId,
            text: tgText,
            parse_mode: "Markdown",
          }),
        }).catch(() => {});
      }
    }

    return NextResponse.json({
      ...data,
      maintenance: false,
    });
  } catch (error) {
    console.error(
      "POST JOB ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal membuat job.",
        detail:
          error instanceof Error
            ? error.message
            : String(error),
      },
      { status: 500 }
    );
  }
}