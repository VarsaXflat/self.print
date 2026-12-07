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

return HISTORY.has(status);    });

    let cleared = 0;

    const hiddenAt = new Date().toISOString();

    for (const job of toHide) {
      const { error: updateError } = await supabase
        .from("jobs")
        .update({
          admin_hidden: true,
          deleted_at: hiddenAt,
          updated_at: hiddenAt,
        })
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