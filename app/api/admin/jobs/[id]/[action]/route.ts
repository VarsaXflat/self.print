import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const CANCELLABLE_STATUSES = new Set([
  "queued",
  "claimed",
]);

export async function POST(
  req: Request,
  {
    params,
  }: {
    params: {
      id: string;
      action: string;
    };
  }
) {
  const pin =
    req.headers.get("x-admin-pin");

  if (pin !== process.env.ADMIN_PIN) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (params.action !== "cancel") {
    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabase();

    const {
      data: job,
      error: jobError,
    } = await supabase
      .from("jobs")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (jobError) {
      throw jobError;
    }

    if (!job) {
      return NextResponse.json(
        {
          error:
            "Job tidak ditemukan",
        },
        { status: 404 }
      );
    }

    if (
      !CANCELLABLE_STATUSES.has(
        job.status
      )
    ) {
      return NextResponse.json(
        {
          error:
            `Job dengan status "${job.status}" ` +
            `tidak dapat dibatalkan.`,
        },
        { status: 409 }
      );
    }

    const now = new Date();
    const updatedAt =
      now.toISOString();

    const historyExpiresAt =
      new Date(
        now.getTime() +
          48 * 60 * 60 * 1000
      ).toISOString();

    const {
      data,
      error,
    } = await supabase
      .from("jobs")
      .update({
        status: "cancelled",
        status_detail:
          "Dibatalkan admin",
        history_expires_at:
          historyExpiresAt,
        updated_at: updatedAt,
      })
      .eq("id", params.id)
      .eq("status", job.status)
      .select("*")
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return NextResponse.json(
        {
          error:
            "Job berubah atau sudah diproses.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error(
      "SUPABASE CANCEL JOB ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal membatalkan job.",
      },
      { status: 500 }
    );
  }
}