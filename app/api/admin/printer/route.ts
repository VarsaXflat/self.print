import { NextResponse } from "next/server";
import { adminOk } from "../_util";
import { getSupabase } from "@/lib/supabase-server";

export async function GET(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("settings")
      .select("printer")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return NextResponse.json(
      data?.printer || {
        name: "",
        paperSizes: [],
      }
    );
  } catch (error) {
    console.error("ADMIN PRINTER ERROR:", error);

    return NextResponse.json(
      {
        name: "",
        paperSizes: [],
      }
    );
  }
}