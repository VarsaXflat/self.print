import { readFile } from "fs/promises";
import path from "path";

export async function adminOk(req: Request) {
  const envPin = process.env.ADMIN_PIN || "123456";
  const header = req.headers.get("x-admin-pin");
  if (header === envPin) return true;
  try {
    const url = new URL(req.url);
    return url.searchParams.get("pin") === envPin;
  } catch { return false; }
}

export const settingsPath = () => path.join(process.cwd(), "data", "settings.json");
export const jobsPath = (id: string) => path.join(process.cwd(), "data", "jobs", `${id}.json`);
export const chatPath = (id: string) => path.join(process.cwd(), "data", "chats", `${id}.json`);
