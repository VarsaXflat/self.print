import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../../../_util";
import { getSupabase } from "@/lib/supabase-server";

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!(await operatorOrAdminOk(req)).ok) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const supabase = getSupabase();

    const { data: job, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!job) {
      return NextResponse.json(
        { error: "Job tidak ditemukan." },
        { status: 404 }
      );
    }

    const storagePath =
      job.storage_path ||
      (job.filename
        ? `jobs/${job.id}/${job.filename}`
        : null);

    if (!storagePath) {
      return NextResponse.json(
        { error: "File tidak ditemukan." },
        { status: 404 }
      );
    }

    const {
      data: file,
      error: downloadError,
    } = await supabase.storage
      .from("print-files")
      .download(storagePath);

    if (downloadError || !file) {
      console.error(
        "SUPABASE ADMIN FILE DOWNLOAD ERROR:",
        downloadError
      );

      return NextResponse.json(
        { error: "File tidak ditemukan." },
        { status: 404 }
      );
    }

    return new NextResponse(file, {
      status: 200,
      headers: {
        "Content-Type":
          file.type ||
          "application/octet-stream",
        "Content-Disposition":
          `attachment; filename="${job.filename || job.original_name || `${job.id}.bin`}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(
      "SUPABASE ADMIN FILE ERROR:",
      error
    );

    return NextResponse.json(
      { error: "Gagal mengambil file." },
      { status: 500 }
    );
  }
}