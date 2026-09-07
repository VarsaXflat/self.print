import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const job = JSON.parse(await readFile(path.join(process.cwd(), "data", "jobs", `${params.id}.json`), "utf8"));
    return NextResponse.json(job);
  } catch {
    return NextResponse.json({ error: "Job tidak ditemukan." }, { status: 404 });
  }
}
