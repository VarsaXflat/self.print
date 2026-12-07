import { NextResponse } from "next/server";
import path from "path";
import fs from "fs";
import { createHash } from "crypto";
import { verifyAgentRequest } from "../_util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: Request) {
  try {
    const auth = await verifyAgentRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
    }

    const scriptPath = path.join(process.cwd(), "agent", "agent.js");
    const content = fs.readFileSync(scriptPath, "utf8");
    const sha256 = createHash("sha256").update(content, "utf8").digest("hex");

    const url = new URL(req.url);
    if (url.searchParams.get("meta") === "1") {
      return NextResponse.json(
        { sha256 },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { sha256, content },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("AGENT SCRIPT ENDPOINT ERROR:", error);
    return NextResponse.json(
      { error: "Gagal mengambil skrip agent terbaru." },
      { status: 500 }
    );
  }
}
