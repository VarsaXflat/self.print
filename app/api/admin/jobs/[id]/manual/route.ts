import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../../../_util";
import { getSupabase } from "@/lib/supabase-server";

const labels: Record<string, string> = {
  claimed: "Sedang diproses manual oleh admin",
  printing: "Sedang dicetak manual oleh admin",
  complete: "Selesai",
  failed: "Gagal diproses",
};

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  claimed: ["queued"],
  printing: ["claimed"],
  complete: ["claimed", "printing"],
  failed: ["claimed", "printing"],
};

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
    const body = await req.json();
    const action = String(body.action || "");

    if (!labels[action]) {
      return NextResponse.json(
        {
          error:
            "Status manual tidak valid.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    const {
      data: job,
      error: getError,
    } = await supabase
      .from("jobs")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (getError) {
      throw getError;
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

    if (!job.manual_processing) {
      return NextResponse.json(
        {
          error:
            "Job ini bukan proses manual.",
        },
        { status: 400 }
      );
    }

    const allowedFrom =
      ALLOWED_TRANSITIONS[action] || [];

    if (
      !allowedFrom.includes(job.status)
    ) {
      return NextResponse.json(
        {
          error:
            `Transisi status tidak valid: ` +
            `${job.status} -> ${action}`,
        },
        { status: 409 }
      );
    }

    const status =
      action === "complete"
        ? "completed"
        : action;

    const now =
      new Date();

    const updateData: Record<string, any> = {
      status,
      status_detail:
        labels[action],
      updated_at:
        now.toISOString(),
    };

    if (
      status === "completed" ||
      status === "failed"
    ) {
      updateData.history_expires_at =
        new Date(
          now.getTime() +
            48 * 60 * 60 * 1000
        ).toISOString();
    }

    const {
      data: updated,
      error: updateError,
    } = await supabase
      .from("jobs")
      .update(updateData)
      .eq("id", params.id)
      .eq("status", job.status)
      .eq("manual_processing", true)
      .select("*")
      .maybeSingle();

    if (updateError) {
      throw updateError;
    }

    if (!updated) {
      return NextResponse.json(
        {
          error:
            "Job berubah atau sudah diproses.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error(
      "SUPABASE MANUAL ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal memperbarui proses manual.",
      },
      { status: 500 }
    );
  }
}