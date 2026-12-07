import { timingSafeEqual } from "crypto";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function adminOk(req: Request): Promise<boolean> {
  const envPin = (process.env.ADMIN_PIN || "").trim();
  if (!envPin) {
    console.error("ADMIN_PIN belum dikonfigurasi di environment.");
    return false;
  }

  const header = (req.headers.get("x-admin-pin") || "").trim();
  if (!header) {
    return false;
  }

  return safeEqual(header, envPin);
}