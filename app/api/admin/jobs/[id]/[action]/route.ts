import { NextResponse } from "next/server";
import { readFile, writeFile } from "fs/promises";
import path from "path";

export async function POST(
  req: Request,
  {
    params,
  }: {
    params: {
      id: string;
      action: string;
    };
  }
) {
  const pin = req.headers.get("x-admin-pin");

  if (pin !== process.env.ADMIN_PIN) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (params.action !== "cancel") {
    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400 }
    );
  }

  const file = path.join(
    process.cwd(),
    "data",
    "jobs",
    `${params.id}.json`
  );

  try {
    const job = JSON.parse(
      await readFile(file, "utf8")
    );

    job.status = "cancelled";
    job.updated_at =
      new Date().toISOString();

    await writeFile(
      file,
      JSON.stringify(job, null, 2)
    );

    return NextResponse.json(job);
  } catch {
    return NextResponse.json(
      { error: "Job tidak ditemukan" },
      { status: 404 }
    );
  }
}