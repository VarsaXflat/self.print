import { NextResponse } from "next/server";
import { detectPageCount } from "../page-counter";
import { getSupabase } from "@/lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SUPPORTED = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
]);

const SAFE_STORAGE_PATH = /^jobs\/[a-z0-9-]+\/[a-z0-9-]+\.[a-z0-9]+$/i;

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const body = await req.json().catch(() => ({}));
      const storagePath = String(body.storage_path || "").trim();
      const extension = String(body.ext || "").toLowerCase().trim();

      if (!SAFE_STORAGE_PATH.test(storagePath)) {
        return NextResponse.json(
          { error: "Path file tidak valid." },
          { status: 400 }
        );
      }

      if (!SUPPORTED.has(extension)) {
        return NextResponse.json({ detected_pages: 1 });
      }

      const supabase = getSupabase();
      const { data, error } = await supabase.storage
        .from("print-files")
        .download(storagePath);

      if (error || !data) {
        return NextResponse.json(
          { error: "File belum ditemukan di penyimpanan." },
          { status: 404 }
        );
      }

      const buffer = Buffer.from(await data.arrayBuffer());
      const detectedPages = await detectPageCount(buffer, extension);
      return NextResponse.json({ detected_pages: Math.max(1, detectedPages) });
    }

    const form = await req.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File tidak ditemukan." }, { status: 400 });
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: "File kosong." }, { status: 400 });
    }

    if (file.size > 50 * 1024 * 1024) {
      return NextResponse.json({ error: "Ukuran file maksimal 50 MB." }, { status: 400 });
    }

    const extension = "." + (file.name.split(".").pop()?.toLowerCase() || "");

    if (!SUPPORTED.has(extension)) {
      return NextResponse.json({ detected_pages: 1 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detectedPages = await detectPageCount(buffer, extension);

    return NextResponse.json({ detected_pages: Math.max(1, detectedPages) });
  } catch (error) {
    console.error("PAGE COUNT ERROR:", error);
    return NextResponse.json(
      { error: "Jumlah halaman tidak dapat dihitung." },
      { status: 500 }
    );
  }
}
