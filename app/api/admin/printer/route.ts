import { NextResponse } from "next/server";
import { adminOk } from "../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ONLINE_WINDOW_MS = 35 * 1000;

export async function GET(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabase();

    const [{ data: settingsRow, error: sErr }, { data: agentRow, error: aErr }] =
      await Promise.all([
        supabase.from("settings").select("printer").eq("id", 1).maybeSingle(),
        supabase
          .from("agents")
          .select("id, name, printer_name, online, last_seen")
          .eq("id", "STAND-01")
          .maybeSingle(),
      ]);

    if (sErr) throw sErr;
    if (aErr) throw aErr;

    const printer = settingsRow?.printer || {
      name: "",
      paperSizes: [],
    };

    const lastSeenMs = agentRow?.last_seen
      ? new Date(agentRow.last_seen).getTime()
      : 0;
    const agentOnline =
      Boolean(lastSeenMs) && Date.now() - lastSeenMs <= ONLINE_WINDOW_MS;

    return NextResponse.json(
      {
        ...printer,
        name: printer.name || agentRow?.printer_name || "",
        paperSizes: Array.isArray(printer.paperSizes) ? printer.paperSizes : [],
        agentEnabled: printer.agentEnabled !== false,
        agentId: agentRow?.id || "STAND-01",
        agentOnline,
        lastSeen: agentRow?.last_seen || null,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("ADMIN PRINTER ERROR:", error);

    return NextResponse.json({
      name: "",
      paperSizes: [],
      agentEnabled: true,
      agentId: "STAND-01",
      agentOnline: false,
      lastSeen: null,
    });
  }
}

export async function POST(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const agentEnabled = Boolean(body.agentEnabled);

    const supabase = getSupabase();

    const { data: existing, error: getErr } = await supabase
      .from("settings")
      .select("printer")
      .eq("id", 1)
      .maybeSingle();

    if (getErr) throw getErr;

    const currentPrinter = existing?.printer || {
      name: "",
      paperSizes: [],
    };

    const nextPrinter = {
      ...currentPrinter,
      agentEnabled,
    };

    const { error: updateErr } = await supabase
      .from("settings")
      .update({
        printer: nextPrinter,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (updateErr) throw updateErr;

    return NextResponse.json({
      ok: true,
      agentEnabled,
      printer: nextPrinter,
    });
  } catch (error) {
    console.error("ADMIN PRINTER TOGGLE ERROR:", error);
    return NextResponse.json(
      { error: "Gagal mengubah status Print Agent." },
      { status: 500 }
    );
  }
}
