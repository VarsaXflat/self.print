export const dynamic = "force-dynamic";
export const revalidate = 0;

import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";

const TERMINAL_STATUSES = new Set([
  "completed",
  "failed",
  "cancelled",
]);

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const deviceToken =
      req.headers.get("x-device-token") ||
      new URL(req.url).searchParams.get("device_token") ||
      "";

    if (!deviceToken) {
      return NextResponse.json(
        { error: "Device tidak terverifikasi." },
        { status: 401 }
      );
    }

    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("id", params.id)
      .eq("consumer_device_token", deviceToken)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return NextResponse.json(
        { error: "Job tidak ditemukan." },
        { status: 404 }
      );
    }

    if (TERMINAL_STATUSES.has(data.status)) {
      if (
        !data.history_expires_at ||
        new Date(data.history_expires_at).getTime() <=
          Date.now()
      ) {
        return NextResponse.json(
          { error: "History job sudah kedaluwarsa." },
          { status: 410 }
        );
      }
    }

    return NextResponse.json(data, {
      headers: {
        "Cache-Control":
          "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error) {
    console.error(
      "GET JOB ERROR:",
      error
    );

    return NextResponse.json(
      { error: "Gagal mengambil job." },
      { status: 500 }
    );
  }
}