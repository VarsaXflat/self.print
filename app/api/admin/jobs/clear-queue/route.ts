import { NextResponse } from "next/server";
import { adminOk } from "../../_util";
import { getSupabase } from "@/lib/supabase-server";

const ACTIVE = new Set(["claimed", "printing"]);
const HISTORY = new Set(["completed", "cancelled", "failed"]);

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const mode = body.mode === "all" ? "all" : "completed";

  try {
    const supabase = getSupabase();

    const { data: jobs, error } = await supabase
      .from("jobs")
      .select("*");

    if (error) {
      throw error;
    }

    const allJobs = jobs || [];

    const toHide = allJobs.filter((job: any) => {
      const status = String(job.status || "");

      if (ACTIVE.has(status)) {
        return false;
      }

      if (
        job.manual_processing === true &&
        !HISTORY.has(status)
      ) {
        return false;
      }

      if (mode === "completed") {
        return HISTORY.has(status);
      }

      // mode === "all": bersihkan history + antrean queued non-manual
      return HISTORY.has(status) || status === "queued";
    });

    let cleared = 0;

    const hiddenAt = new Date().toISOString();
    const historyExpiresAt = new Date(
      Date.now() + 48 * 60 * 60 * 1000
    ).toISOString();

    for (const job of toHide) {
      const patch: Record<string, any> = {
        admin_hidden: true,
        deleted_at: hiddenAt,
        updated_at: hiddenAt,
      };
      if (job.status === "queued") {
        patch.status = "cancelled";
        patch.status_detail = "Dibatalkan saat pembersihan antrean";
        patch.history_expires_at = historyExpiresAt;
      }

      const { error: updateError } = await supabase
        .from("jobs")
        .update(patch)
        .eq("id", job.id);

      if (!updateError) {
        cleared++;
      } else {
        console.error(
          "SUPABASE HIDE JOB ERROR:",
          job.id,
          updateError
        );
      }
    }

    return NextResponse.json({
      ok: true,
      mode,
      cleared,
      filesCleared: 0,
    });
  } catch (error) {
    console.error(
      "SUPABASE CLEAR QUEUE ERROR:",
      error
    );

    return NextResponse.json(
      { error: "Gagal membersihkan queue." },
      { status: 500 }
    );
  }
}