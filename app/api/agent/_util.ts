import path from "path";
import { timingSafeEqual } from "crypto";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function authorized(req: Request): boolean {
  const envKey = (process.env.AGENT_API_KEY || "").trim();
  if (!envKey) {
    console.error("AGENT_API_KEY belum dikonfigurasi di environment.");
    return false;
  }
  const header = (req.headers.get("x-api-key") || "").trim();
  if (!header) return false;
  return safeEqual(header, envKey);
}

export const jobPath = (id: string) => path.join(process.cwd(), "data", "jobs", `${id}.json`);
export const filePath = (filename: string) => path.join(process.cwd(), "data", "jobs", path.basename(filename));
