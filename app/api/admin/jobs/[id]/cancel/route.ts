import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../../../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const CANCELLABLE_STATUSES = new Set(["queued", "claimed"]);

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

    const { data: job, error: jobError } = await supabase
      .from("jobs")
      .select("id, status")
      .eq("id", params.id)
      .maybeSingle();

    if (jobError) {
      throw jobError;
    }

    if (!job) {
      return NextResponse.json(
        { error: "Job tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!CANCELLABLE_STATUSES.has(String(job.status || ""))) {
      return NextResponse.json(
        {
          error: `Job dengan status "${job.status}" tidak dapat dibatalkan.`,
        },
        { status: 409 }
      );
    }

    const updatedAt = new Date().toISOString();
    const historyExpiresAt = new Date(
      Date.now() + 48 * 60 * 60 * 1000
    ).toISOString();

    const { data, error } = await supabase
      .from("jobs")
      .update({
        status: "cancelled",
        status_detail: "Dibatalkan admin",
        history_expires_at: historyExpiresAt,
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
        { error: "Job berubah atau sudah diproses." },
        { status: 409 }
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("SUPABASE CANCEL JOB ERROR:", error);

    return NextResponse.json(
      { error: "Gagal membatalkan job." },
      { status: 500 }
    );
  }
}