import { NextResponse } from "next/server";
import { readFile, writeFile } from "fs/promises";
import { settingsPath } from "../../admin/_util";

const defaults = {
  maintenance: false,
  defaultPaper: "A4",
  defaultMedia: "hvs",
  prices: {
    hvs: 500,
    color: 1000,
    other: 1000,
  },
  printer: {
    name: "",
    paperSizes: [],
    status: null,
    updatedAt: null,
  },
};

async function loadSettings() {
  try {
    const raw = await readFile(
      settingsPath(),
      "utf8"
    );

    const current = JSON.parse(raw);

    return {
      ...defaults,
      ...current,
      prices: {
        ...defaults.prices,
        ...(current.prices || {}),
      },
      printer: {
        ...defaults.printer,
        ...(current.printer || {}),
      },
    };
  } catch {
    return defaults;
  }
}

export async function POST(req: Request) {
  if (
    req.headers.get("x-api-key") !==
    (process.env.AGENT_API_KEY || "TEST-123")
  ) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  const body = await req.json();

  const settings =
    await loadSettings();

  const paperSizes =
    Array.isArray(body.paperSizes)
      ? body.paperSizes
          .filter(Boolean)
          .map(String)
      : [];

  const printer = {
    name:
      String(body.name || ""),

    paperSizes,

    status:
      body.status &&
      typeof body.status === "object"
        ? body.status
        : null,

    updatedAt:
      new Date().toISOString(),
  };

  const next = {
    ...settings,
    printer,
  };

  await writeFile(
    settingsPath(),
    JSON.stringify(
      next,
      null,
      2
    ),
    "utf8"
  );

  return NextResponse.json(
    printer
  );
}
