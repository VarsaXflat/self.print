import { NextResponse } from "next/server";
import { authorized } from "../../../_util";
import { getSupabase } from "@/lib/supabase-server";

const labels: Record<string, string> = {
  printing: "Sedang dicetak",
  complete: "Selesai",
  failed: "Gagal dicetak",
};

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  printing: ["claimed"],
  complete: ["printing"],
  failed: ["claimed", "printing"],
};

const TERMINAL_ACTIONS = new Set([
  "complete",
  "failed",
]);

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(
  req: Request,
  { params }: { params: { id: string; action: string } }
) {
  if (!authorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (!labels[params.action]) {
    return NextResponse.json(
      { error: "bad action" },
      { status: 400 }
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
      .select("id, online")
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
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (jobError) {
      throw jobError;
    }

    if (!job) {
      return NextResponse.json(
        {
          error: "Job tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    if (job.agent_id !== agentId) {
      return NextResponse.json(
        {
          error:
            "Job bukan milik agent ini.",
        },
        { status: 403 }
      );
    }

    const allowedFrom =
      ALLOWED_TRANSITIONS[params.action] || [];

    if (!allowedFrom.includes(job.status)) {
      return NextResponse.json(
        {
          error:
            `Transisi status tidak valid: ` +
            `${job.status} -> ${params.action}`,
        },
        { status: 409 }
      );
    }

    const now = new Date();
    const updatedAt =
      now.toISOString();

    const updateData: Record<string, any> = {
      status:
        params.action === "complete"
          ? "completed"
          : params.action,

      status_detail:
        labels[params.action],

      updated_at:
        updatedAt,
    };

    if (TERMINAL_ACTIONS.has(params.action)) {
      updateData.history_expires_at =
        new Date(
          now.getTime() +
            48 * 60 * 60 * 1000
        ).toISOString();
    }

    const {
      data,
      error,
    } = await supabase
      .from("jobs")
      .update(updateData)
      .eq("id", params.id)
      .eq("agent_id", agentId)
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
      "SUPABASE JOB STATUS UPDATE FAILED:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal memperbarui status job.",
      },
      { status: 500 }
    );
  }
}