import { NextResponse } from "next/server";
import { adminOk } from "../_util";
import { getSupabase } from "@/lib/supabase-server";

export async function POST(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();

    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("settings")
      .update({
        maintenance: Boolean(body.maintenance),
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json({
      maintenance: Boolean(data.maintenance),
      announcement: String(data.announcement || ""),
      defaultPaper: String(data.default_paper || "A4"),
      defaultMedia: String(data.default_media || "hvs"),
      prices: data.prices || {
        hvs: 500,
        color: 1000,
        matte: 1000,
        other: 1000,
      },
      printer: data.printer || {
        name: "",
        paperSizes: [],
      },
    });
  } catch (error) {
    console.error("ADMIN MAINTENANCE ERROR:", error);

    return NextResponse.json(
      { error: "Gagal mengubah maintenance." },
      { status: 500 }
    );
  }
}