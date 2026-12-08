import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../../../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function mimeFromExt(ext: string, fallback?: string): string {
  const e = String(ext || "").toLowerCase();
  const map: Record<string, string> = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".txt": "text/plain; charset=utf-8",
    ".doc": "application/msword",
    ".docx":
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx":
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx":
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  };
  return map[e] || fallback || "application/octet-stream";
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = await operatorOrAdminOk(req);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabase();

    const { data: job, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (error) throw error;

    if (!job) {
      return NextResponse.json(
        { error: "Job tidak ditemukan." },
        { status: 404 }
      );
    }

    if (
      auth.role === "stand" &&
      auth.agentId &&
      job.agent_id &&
      String(job.agent_id) !== auth.agentId
    ) {
      return NextResponse.json(
        { error: "Job ini milik stand lain." },
        { status: 403 }
      );
    }

    const storagePath =
      job.storage_path ||
      (job.filename ? `jobs/${job.id}/${job.filename}` : null);

    if (!storagePath) {
      return NextResponse.json(
        { error: "File tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: file, error: downloadError } = await supabase.storage
      .from("print-files")
      .download(storagePath);

    if (downloadError || !file) {
      console.error("SUPABASE ADMIN FILE DOWNLOAD ERROR:", downloadError);
      return NextResponse.json(
        { error: "File tidak ditemukan." },
        { status: 404 }
      );
    }

    const url = new URL(req.url);
    const isInline = url.searchParams.get("inline") === "1";
    const safeName = String(
      job.original_name || job.filename || `${job.id}.bin`
    ).replace(/["\r\n]/g, "");
    const ext =
      job.ext ||
      (safeName.includes(".") ? "." + safeName.split(".").pop() : "");
    const contentType = mimeFromExt(ext, file.type);

    return new NextResponse(await file.arrayBuffer(), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${isInline ? "inline" : "attachment"}; filename="${safeName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("SUPABASE ADMIN FILE ERROR:", error);

    return NextResponse.json(
      { error: "Gagal mengambil file." },
      { status: 500 }
    );
  }
}
