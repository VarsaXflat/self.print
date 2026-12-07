import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../../../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(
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

    const {
      data: job,
      error: jobError,
    } = await supabase
      .from("jobs")
      .select(
        "id,status,paper_alert_pending,paper_verified"
      )
      .eq("id", params.id)
      .maybeSingle();

    if (jobError) {
      throw jobError;
    }

    if (!job) {
      return NextResponse.json(
        {
          error:
            "Job tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    if (
      !job.paper_alert_pending ||
      job.paper_verified
    ) {
      return NextResponse.json(
        {
          error:
            "Job ini tidak sedang menunggu verifikasi kertas.",
        },
        { status: 409 }
      );
    }

    const updatedAt =
      new Date().toISOString();

    const {
      data,
      error,
    } = await supabase
      .from("jobs")
      .update({
        paper_verified: true,
        paper_alert_pending: false,
        status_detail:
          "Kertas diverifikasi admin",
        updated_at: updatedAt,
      })
      .eq("id", params.id)
      .eq("paper_alert_pending", true)
      .eq("paper_verified", false)
      .select("*")
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return NextResponse.json(
        {
          error:
            "Job berubah atau sudah diverifikasi.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error(
      "SUPABASE VERIFY ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal memverifikasi kertas.",
      },
      { status: 500 }
    );
  }
}