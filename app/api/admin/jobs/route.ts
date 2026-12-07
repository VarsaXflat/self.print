import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: Request) {
  const auth = await operatorOrAdminOk(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("admin_hidden", false)
      .order("created_at", {
        ascending: false,
      });

    if (error) {
      throw error;
    }

    const filteredData =
      auth.role === "stand" && auth.agentId
        ? (data || []).filter(
            (j: any) => !j.agent_id || String(j.agent_id) === auth.agentId
          )
        : data || [];

    const jobs = await Promise.all(
      filteredData.map(async (job: any) => {
        let query = supabase
          .from("chat_messages")
          .select("id", {
            count: "exact",
            head: true,
          })
          .eq("job_id", String(job.id))
          .eq("sender", "consumer");

        if (job.admin_last_read_at) {
          query = query.gt(
            "created_at",
            job.admin_last_read_at
          );
        }

        const { count, error: unreadError } = await query;

        if (unreadError) {
          console.error(
            "SUPABASE ADMIN UNREAD ERROR:",
            unreadError
          );
        }

        return {
          ...job,
          unread: Number(count || 0),
        };
      })
    );

    return NextResponse.json(jobs, {
      headers: {
        "Cache-Control":
          "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error) {
    console.error(
      "SUPABASE ADMIN GET JOBS ERROR:",
      error
    );

    return NextResponse.json(
      { error: "Gagal mengambil antrean." },
      { status: 500 }
    );
  }
}