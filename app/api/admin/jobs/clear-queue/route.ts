import { NextResponse } from "next/server";
import { readdir, readFile, unlink } from "fs/promises";
import path from "path";
import { adminOk } from "../../_util";

const ACTIVE = new Set(["claimed", "printing"]);
const HISTORY = new Set(["completed", "cancelled", "failed"]);

export async function POST(req: Request) {
  if (!await adminOk(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const mode = body.mode === "all" ? "all" : "completed";
  const dir = path.join(process.cwd(), "data", "jobs");
  const names = await readdir(dir).catch(() => []);

  const jobs:any[] = [];

  for (const name of names.filter(x => x.endsWith(".json"))) {
    try {
      const file = path.join(dir, name);
      const job = JSON.parse(await readFile(file, "utf8"));
      jobs.push({ name, file, job });
    } catch {}
  }

  const toDelete = jobs.filter(({ job }) => {
    const status = String(job.status || "");
    if (ACTIVE.has(status)) return false;
    if (job.manual_processing === true) return false;
    if (mode === "completed") return HISTORY.has(status);
    // "all" means clear every removable job, including queued jobs.
    // Active printing/claimed jobs and manual-processing jobs are protected
    // above so an admin cannot accidentally interrupt a live print.
    return true;
  });

  const keep = jobs.filter(x => !toDelete.includes(x));
  const referencedByKept = new Set(
    keep
      .map(x => x.job.filename ? path.basename(String(x.job.filename)) : "")
      .filter(Boolean)
  );

  let cleared = 0;
  let filesCleared = 0;

  for (const item of toDelete) {
    try {
      await unlink(item.file);
      cleared++;
    } catch {}
  }

  for (const item of toDelete) {
    if (!item.job.filename) continue;
    const filename = path.basename(String(item.job.filename));
    if (referencedByKept.has(filename)) continue;
    try {
      await unlink(path.join(dir, filename));
      filesCleared++;
    } catch {}
  }

  return NextResponse.json({
    ok: true,
    mode,
    cleared,
    filesCleared
  });
}