import { NextResponse } from "next/server";
import { authorized } from "../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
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
    const body = await req.json();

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

    const paperSizes =
      Array.isArray(body.paperSizes)
        ? body.paperSizes
            .filter(Boolean)
            .map(String)
        : [];

    const now =
      new Date().toISOString();

    const { data: currentSettings } = await supabase
      .from("settings")
      .select("printer")
      .eq("id", 1)
      .maybeSingle();

    const agentEnabled =
      currentSettings?.printer?.agentEnabled !== false;

    const printer = {
      name: String(body.name || ""),
      paperSizes,
      status:
        body.status &&
        typeof body.status === "object"
          ? body.status
          : null,
      agentEnabled,
      updatedAt: now,
    };

    const {
      error: agentUpdateError,
    } = await supabase
      .from("agents")
      .update({
        printer_name: printer.name,
        paper_sizes: paperSizes,
        online: true,
        last_seen: now,
        updated_at: now,
      })
      .eq("id", agentId);

    if (agentUpdateError) {
      throw agentUpdateError;
    }

    const {
      data,
      error,
    } = await supabase
      .from("settings")
      .update({
        printer,
        updated_at: now,
      })
      .eq("id", 1)
      .select("printer")
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json(
      data?.printer || printer
    );
  } catch (error) {
    console.error(
      "AGENT PRINTER ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal menyimpan status printer.",
      },
      { status: 500 }
    );
  }
}