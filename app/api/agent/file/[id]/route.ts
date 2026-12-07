import { NextResponse } from "next/server";
import { authorized } from "../../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!authorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const agentId =
    req.headers.get("x-agent-id") ||
    "STAND-01";

  try {
    const supabase = getSupabase();

    const {
      data: agent,
      error: agentError,
    } = await supabase
      .from("agents")
      .select("id")
      .eq("id", agentId)
      .maybeSingle();

    if (agentError) {
      throw agentError;
    }

    if (!agent) {
      return NextResponse.json(
        {
          error: "Agent tidak terdaftar.",
        },
        { status: 403 }
      );
    }

    const {
      data: job,
      error: jobError,
    } = await supabase
      .from("jobs")
      .select(
        "id, agent_id, status, storage_path, filename"
      )
      .eq("id", params.id)
      .maybeSingle();

    if (jobError) {
      throw jobError;
    }

    if (!job) {
      return NextResponse.json(
        { error: "Job tidak ditemukan" },
        { status: 404 }
      );
    }

    if (job.agent_id !== agentId) {
      return NextResponse.json(
        {
          error:
            "File bukan milik agent ini.",
        },
        { status: 403 }
      );
    }

    if (
      job.status !== "claimed" &&
      job.status !== "printing"
    ) {
      return NextResponse.json(
        {
          error:
            "File hanya dapat diambil saat job diproses.",
        },
        { status: 409 }
      );
    }

    if (!job.storage_path) {
      return NextResponse.json(
        { error: "File tidak ditemukan" },
        { status: 404 }
      );
    }

    const {
      data,
      error: downloadError,
    } =
      await supabase.storage
        .from("print-files")
        .download(
          job.storage_path
        );

    if (
      downloadError ||
      !data
    ) {
      console.error(
        "SUPABASE FILE DOWNLOAD FAILED:",
        downloadError?.message ||
          "File tidak ditemukan"
      );

      return NextResponse.json(
        {
          error:
            "File tidak ditemukan",
        },
        { status: 404 }
      );
    }

    return new NextResponse(
      await data.arrayBuffer(),
      {
        headers: {
          "Content-Type":
            "application/octet-stream",
          "Cache-Control":
            "no-store",
          "Content-Disposition":
            `inline; filename="${String(
              job.filename ||
                "print-file"
            ).replace(
              /["\r\n]/g,
              ""
            )}"`,
        },
      }
    );
  } catch (error) {
    console.error(
      "AGENT FILE ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "File tidak ditemukan",
      },
      { status: 404 }
    );
  }
}