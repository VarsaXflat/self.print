import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";
import { getAgentRegistry, loadSettingsPrinter } from "@/lib/agent-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const agentId = String(params.id || "").trim().toUpperCase();
    const printerObj = await loadSettingsPrinter();
    const reg = getAgentRegistry(printerObj);
    const storagePath = reg[agentId]?.payment?.qris?.storagePath;

    if (!storagePath || !storagePath.startsWith("qris/")) {
      return NextResponse.json({ error: "QRIS tidak ditemukan." }, { status: 404 });
    }

    const supabase = getSupabase();
    const { data, error } = await supabase.storage
      .from("print-files")
      .download(storagePath);

    if (error || !data) {
      return NextResponse.json({ error: "Gambar QRIS tidak ditemukan." }, { status: 404 });
    }

    return new NextResponse(await data.arrayBuffer(), {
      status: 200,
      headers: {
        "Content-Type": data.type || "image/png",
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch (error) {
    console.error("GET QRIS ERROR:", error);
    return NextResponse.json({ error: "Gagal mengambil QRIS." }, { status: 500 });
  }
}
