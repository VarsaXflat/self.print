import { NextResponse } from "next/server";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { adminOk, settingsPath } from "../_util";

const defaults = {
  maintenance: false,
  announcement: "",
  defaultPaper: "A4",
  defaultMedia: "hvs",
  prices: {
    hvs: 500,
    matte: 1000,
    other: 1000,
  },
  printer: {
    name: "",
    paperSizes: [],
  },
};

async function loadSettings() {
  try {
    const raw = await readFile(settingsPath(), "utf8");
    const saved = JSON.parse(raw);

    return {
      ...defaults,
      ...saved,
      prices: {
        ...defaults.prices,
        ...(saved.prices || {}),
      },
      printer: {
        ...defaults.printer,
        ...(saved.printer || {}),
      },
    };
  } catch {
    return { ...defaults };
  }
}

export async function GET(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  return NextResponse.json(await loadSettings());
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
      matte: Number(next.prices.matte),
      other: Number(next.prices.other),
    };

    if (
      !Number.isFinite(next.prices.hvs) ||
      !Number.isFinite(next.prices.matte) ||
      !Number.isFinite(next.prices.other) ||
      next.prices.hvs < 0 ||
      next.prices.matte < 0 ||
      next.prices.other < 0
    ) {
      return NextResponse.json(
        { error: "Tarif tidak valid." },
        { status: 400 }
      );
    }

    const file = settingsPath();

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(
      file,
      JSON.stringify(next, null, 2),
      "utf8"
    );

    const verified = await loadSettings();

    return NextResponse.json(verified);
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

