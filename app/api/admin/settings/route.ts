import { NextResponse } from "next/server";
import { adminOk } from "../_util";
import { getSupabase } from "@/lib/supabase-server";

const defaults = {
  maintenance: false,
  announcement: "",
  defaultPaper: "A4",
  defaultMedia: "hvs",
  prices: {
    hvs: 500,
    color: 1000,
    matte: 1000,
    other: 1000,
  },
  printer: {
    name: "",
    paperSizes: [],
  },
};

async function loadSettings() {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    const { data: created, error: createError } =
      await supabase
        .from("settings")
        .insert({
          id: 1,
          maintenance: defaults.maintenance,
          announcement: defaults.announcement,
          default_paper: defaults.defaultPaper,
          default_media: defaults.defaultMedia,
          prices: defaults.prices,
          printer: defaults.printer,
        })
        .select("*")
        .single();

    if (createError) {
      throw createError;
    }

    return normalizeSettings(created);
  }

  return normalizeSettings(data);
}

function normalizeSettings(row: any) {
  return {
    maintenance: Boolean(row.maintenance),
    announcement: String(row.announcement || ""),
    defaultPaper: String(row.default_paper || "A4"),
    defaultMedia: String(row.default_media || "hvs"),
    prices: {
      ...defaults.prices,
      ...(row.prices || {}),
    },
    printer: {
      ...defaults.printer,
      ...(row.printer || {}),
    },
  };
}

export async function GET(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    return NextResponse.json(
      await loadSettings()
    );
  } catch (error) {
    console.error("ADMIN SETTINGS GET ERROR:", error);

    return NextResponse.json(
      { error: "Gagal mengambil pengaturan." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const current = await loadSettings();
    const body = await req.json();

    const next = {
      ...current,
      ...(body || {}),
      prices: {
        ...current.prices,
        ...(body?.prices || {}),
      },
      printer: {
        ...current.printer,
        ...(body?.printer || {}),
      },
    };

    next.prices = {
      hvs: Number(next.prices.hvs),
      color: Number(next.prices.color ?? 1000),
      matte: Number(next.prices.matte),
      other: Number(next.prices.other),
    };

    if (
      !Number.isFinite(next.prices.hvs) ||
      !Number.isFinite(next.prices.color) ||
      !Number.isFinite(next.prices.matte) ||
      !Number.isFinite(next.prices.other) ||
      next.prices.hvs < 0 ||
      next.prices.color < 0 ||
      next.prices.matte < 0 ||
      next.prices.other < 0
    ) {
      return NextResponse.json(
        { error: "Tarif tidak valid." },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("settings")
      .update({
        maintenance: Boolean(next.maintenance),
        announcement: String(next.announcement || ""),
        default_paper: String(next.defaultPaper || "A4"),
        default_media: String(next.defaultMedia || "hvs"),
        prices: next.prices,
        printer: next.printer,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json(
      normalizeSettings(data)
    );
  } catch (error) {
    console.error("ADMIN SETTINGS POST ERROR:", error);

    return NextResponse.json(
      {
        error: "Gagal menyimpan pengaturan.",
        detail:
          error instanceof Error
            ? error.message
            : String(error),
      },
      { status: 500 }
    );
  }
}