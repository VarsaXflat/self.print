import { NextResponse } from "next/server";
import { readFile, writeFile } from "fs/promises";
import path from "path";
import { adminOk } from "../../../_util";

const labels: Record<string,string> = { claimed: "Sedang diproses manual oleh admin", printing: "Sedang dicetak manual oleh admin", complete: "Selesai", failed: "Gagal diproses" };

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!(await adminOk(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const action = String(body.action || "");
    if (!labels[action]) return NextResponse.json({ error: "Status manual tidak valid." }, { status: 400 });
    const p = path.join(process.cwd(), "data", "jobs", params.id + ".json");
    const job = JSON.parse(await readFile(p, "utf8"));
    if (!job.manual_processing) return NextResponse.json({ error: "Job ini bukan proses manual." }, { status: 400 });
    job.status = action === "complete" ? "completed" : action;
    job.status_detail = labels[action];
    job.updated_at = new Date().toISOString();
    await writeFile(p, JSON.stringify(job, null, 2));
    return NextResponse.json(job);
  } catch {
    return NextResponse.json({ error: "Job tidak ditemukan." }, { status: 404 });
  }
}