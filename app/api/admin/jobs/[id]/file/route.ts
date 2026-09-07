import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { adminOk } from "../../../_util";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!(await adminOk(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const jobPath = path.join(process.cwd(), "data", "jobs", params.id + ".json");
    const job = JSON.parse(await readFile(jobPath, "utf8"));
    if (!job.manual_processing) return NextResponse.json({ error: "Job ini bukan proses manual." }, { status: 400 });
    const filePath = path.join(process.cwd(), "data", "jobs", job.filename);
    const file = await readFile(filePath);
    const filename = String(job.original_name || "print-file").replace(/"/g, "");
    return new NextResponse(file, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment; filename=" + filename
      }
    });
  } catch {
    return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  }
}