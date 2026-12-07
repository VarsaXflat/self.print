import { NextResponse } from "next/server";
import { verifyAgentRequest } from "../_util";
import { loadSettingsPrinter } from "@/lib/agent-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const auth = await verifyAgentRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { supabase, agentId } = auth;
    const body = await req.json().catch(() => ({}));

    const paperSizes = Array.isArray(body.paperSizes)
      ? body.paperSizes.filter(Boolean).map(String)
      : [];

    const now = new Date().toISOString();
    const printerName = String(body.name || "");

    const { error: agentUpdateError } = await supabase
      .from("agents")
      .update({
        printer_name: printerName,
        paper_sizes: paperSizes,
        online: true,
        last_seen: now,
        updated_at: now,
      })
      .eq("id", agentId);

    if (agentUpdateError) throw agentUpdateError;

    const currentSettingsPrinter = await loadSettingsPrinter();

    const nextPrinter = {
      ...currentSettingsPrinter,
      name: printerName || currentSettingsPrinter.name || "",
      paperSizes: paperSizes.length
        ? paperSizes
        : currentSettingsPrinter.paperSizes || [],
      status:
        body.status && typeof body.status === "object"
          ? body.status
          : currentSettingsPrinter.status || null,
      agentEnabled: currentSettingsPrinter.agentEnabled !== false,
      updatedAt: now,
    };

    const { data, error } = await supabase
      .from("settings")
      .update({
        printer: nextPrinter,
        updated_at: now,
      })
      .eq("id", 1)
      .select("printer")
      .single();

    if (error) throw error;

    return NextResponse.json(data?.printer || nextPrinter);
  } catch (error) {
    console.error("AGENT PRINTER ERROR:", error);

    return NextResponse.json(
      { error: "Gagal menyimpan status printer." },
      { status: 500 }
    );
  }
}
