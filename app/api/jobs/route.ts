import { getSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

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

    const visibleJobs = (jobs || []).filter(
      (job: any) => {
        const status =
          String(job.status || "");

        const active =
          [
            "queued",
            "claimed",
            "printing",
          ].includes(status);

        // Queue aktif tetap terlihat umum.
        if (active) {
          return true;
        }

        // History hanya milik device ini.
        if (
          !deviceToken ||
          String(
            job.consumer_device_token || ""
          ) !== deviceToken
        ) {
          return false;
        }

        // History tanpa expiry tidak ditampilkan.
        if (!job.history_expires_at) {
          return false;
        }

        const expiresAt =
          new Date(
            job.history_expires_at
          ).getTime();

        return (
          Number.isFinite(expiresAt) &&
          expiresAt > now
        );
      }
    );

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

const form = await req.formData();

const consumerDeviceToken = String(
  form.get("consumer_device_token") || ""
).trim();

const file = form.get("file");

    const senderName = String(
      form.get("sender_name") || ""
    ).trim();

    const senderPhone = String(
      form.get("sender_phone") || ""
    ).trim();

    if (!senderName) {
      return NextResponse.json(
        {
          error:
            "Nama pengirim wajib diisi.",
        },
        { status: 400 }
      );
    }
if (!consumerDeviceToken) {
  return NextResponse.json(
    {
      error:
        "Identitas perangkat tidak ditemukan. Silakan muat ulang halaman.",
    },
    { status: 400 }
  );
}
    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error:
            "File wajib dipilih.",
        },
        { status: 400 }
      );
    }

    if (!allowed.includes(file.type)) {
      return NextResponse.json(
        {
          error:
            "Format file belum didukung.",
        },
        { status: 400 }
      );
    }

    if (file.size > 50 * 1024 * 1024) {
      return NextResponse.json(
        {
          error:
            "Ukuran maksimum 50 MB.",
        },
        { status: 400 }
      );
    }

    const id = Date.now().toString();

    const ext =
      "." +
      (
        file.name.split(".").pop() || ""
      ).toLowerCase();

    const filename = `${id}${ext}`;

    const fileBuffer = Buffer.from(
      await file.arrayBuffer()
    );

    const detectedPages = Math.max(
      1,
      Number(
        form.get("detected_pages") || 0
      )
    );

    if (!detectedPages) {
      return NextResponse.json(
        {
          error:
            "Jumlah halaman belum dihitung saat upload.",
        },
        { status: 400 }
      );
    }

    const copies = Math.max(
      1,
      Number(form.get("copies") || 1)
    );

    const color = String(
      form.get("color") || "bw"
    );

    const media = String(
      form.get("media") ||
        s.defaultMedia ||
        "hvs"
    );

    const size = String(
      form.get("size") ||
        s.defaultPaper ||
        "A4"
    );

    const orientation =
      String(
        form.get("orientation") ||
          "portrait"
      ).toLowerCase() === "landscape"
        ? "landscape"
        : "portrait";

    const pages =
      String(
        form.get("pages") || "all"
      ).trim() || "all";

    const laminating =
      String(
        form.get("laminating") || "false"
      ) === "true";

    const nativeSettings =
      String(
        form.get("native_settings") || "true"
      ) === "true";

    const note = String(
      form.get("note") || ""
    ).trim();

    const customSize = size === "custom";

    if (customSize && !note) {
      return NextResponse.json(
        {
          error:
            "Ukuran Custom wajib dijelaskan pada Note / Catatan.",
        },
        { status: 400 }
      );
    }

    const requestedPages =
      countSelectedPages(pages);

    const selectedPages =
      requestedPages === null
        ? detectedPages
        : Math.min(
            requestedPages,
            detectedPages
          );

    const pricePerSheet = Math.max(
      0,
      Number(
        media === "hvs"
          ? color === "color"
            ? s.prices?.color ?? 1000
            : s.prices?.hvs ?? 500
          : s.prices?.other ?? 1000
      ) || 0
    );

    const sheetsPerCopy = selectedPages;

    const totalSheets =
      sheetsPerCopy * copies;

    const laminatingPricePerSheet =
      laminating ? 5000 : 0;

    const total =
      (
        pricePerSheet +
        laminatingPricePerSheet
      ) * totalSheets;

    const chatToken =
      randomBytes(32).toString("hex");

    const storagePath =
      `jobs/${id}/${filename}`;

    const supabase = getSupabase();

    const {
      error: storageError,
    } = await supabase.storage
      .from("print-files")
      .upload(
        storagePath,
        fileBuffer,
        {
          contentType:
            file.type ||
            "application/octet-stream",
          upsert: false,
        }
      );

    if (storageError) {
      console.error(
        "SUPABASE STORAGE UPLOAD FAILED:",
        storageError
      );

      return NextResponse.json(
        {
          error:
            "File gagal disimpan ke server.",
        },
        { status: 500 }
      );
    }

    const now =
      new Date().toISOString();

const historyExpiresAt = null;

    const job = {
      id,
      sender_name: senderName,
      sender_phone: senderPhone,
      chat_token: chatToken,
      consumer_device_token:
  consumerDeviceToken,
      original_name: file.name,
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
      note,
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