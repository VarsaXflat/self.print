import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const ALLOWED_EXTENSIONS = new Set([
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

const ALLOWED_MIME_TYPES = new Set([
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

export async function POST(req: Request) {
  try {
    const supabase = getSupabase();

    const { data: settingsRow, error: settingsError } = await supabase
      .from("settings")
      .select("maintenance")
      .eq("id", 1)
      .maybeSingle();

    if (settingsError) {
      throw settingsError;
    }

    if (settingsRow?.maintenance) {
      return NextResponse.json(
        { error: "Layanan sedang maintenance." },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const fileName = String(body.file_name || "").trim();
    const fileSize = Number(body.file_size || 0);
    const fileType = String(body.file_type || "").trim();
    const deviceToken = String(body.consumer_device_token || "").trim();

    if (!deviceToken) {
      return NextResponse.json(
        { error: "Identitas perangkat tidak ditemukan. Silakan muat ulang halaman." },
        { status: 400 }
      );
    }

    if (!fileName) {
      return NextResponse.json(
        { error: "Nama file tidak valid." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(fileSize) || fileSize <= 0) {
      return NextResponse.json(
        { error: "File kosong." },
        { status: 400 }
      );
    }

    if (fileSize > 50 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran maksimum 50 MB." },
        { status: 400 }
      );
    }

    const rawExt = (fileName.split(".").pop() || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const ext = rawExt ? `.${rawExt}` : "";

    const mimeAllowed =
      !fileType ||
      fileType === "application/octet-stream" ||
      ALLOWED_MIME_TYPES.has(fileType);

    if (!ALLOWED_EXTENSIONS.has(ext) || !mimeAllowed) {
      return NextResponse.json(
        { error: "Format file belum didukung." },
        { status: 400 }
      );
    }

    const jobId = `${Date.now()}-${randomBytes(3).toString("hex")}`;
    const filename = `${jobId}${ext}`;
    const storagePath = `jobs/${jobId}/${filename}`;

    const { data, error } = await supabase.storage
      .from("print-files")
      .createSignedUploadUrl(storagePath);

    if (error || !data?.signedUrl) {
      console.error("SIGNED UPLOAD URL ERROR:", error);
      return NextResponse.json(
        { error: "Gagal menyiapkan jalur unggah file." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      job_id: jobId,
      filename,
      ext,
      storage_path: storagePath,
      signed_url: data.signedUrl,
      token: data.token,
    });
  } catch (error) {
    console.error("UPLOAD URL ERROR:", error);
    return NextResponse.json(
      { error: "Gagal menyiapkan unggah file." },
      { status: 500 }
    );
  }
}
