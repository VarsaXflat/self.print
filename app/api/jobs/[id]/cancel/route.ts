import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const CONSUMER_CANCELLABLE = new Set(["queued", "claimed"]);

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json().catch(() => ({}));
    const deviceToken = (
      req.headers.get("x-device-token") ||
      String(body.device_token || "")
    ).trim();

    if (!deviceToken) {
      return NextResponse.json(
        { error: "Identitas perangkat tidak ditemukan." },
        { status: 401 }
      );
    }

    const supabase = getSupabase();

    const { data: job, error: getError } = await supabase
      .from("jobs")
      .select("id, status, consumer_device_token")
      .eq("id", params.id)
      .eq("consumer_device_token", deviceToken)
      .maybeSingle();

    if (getError) throw getError;

    if (!job) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan atau bukan milik perangkat ini." },
        { status: 404 }
      );
    }

    if (!CONSUMER_CANCELLABLE.has(String(job.status || ""))) {
      return NextResponse.json(
        {
          error:
            "Pesanan sudah masuk proses cetak atau selesai sehingga tidak dapat dibatalkan.",
        },
        { status: 409 }
      );
    }

    const now = new Date();
    const updatedAt = now.toISOString();
    const historyExpiresAt = new Date(
      now.getTime() + 48 * 60 * 60 * 1000
    ).toISOString();

    const { data: updated, error: updError } = await supabase
      .from("jobs")
      .update({
        status: "cancelled",
        status_detail: "Dibatalkan konsumen",
        history_expires_at: historyExpiresAt,
        updated_at: updatedAt,
      })
      .eq("id", params.id)
      .eq("consumer_device_token", deviceToken)
      .eq("status", job.status)
      .select("*")
      .maybeSingle();

    if (updError) throw updError;

    if (!updated) {
      return NextResponse.json(
        {
          error:
            "Pesanan sudah mulai dicetak dan tidak dapat dibatalkan.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(updated, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("CONSUMER CANCEL JOB ERROR:", error);
    return NextResponse.json(
      { error: "Gagal membatalkan pesanan." },
      { status: 500 }
    );
  }
}
