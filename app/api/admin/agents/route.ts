import { NextResponse } from "next/server";
import { adminOk } from "../_util";
import { getSupabase } from "@/lib/supabase-server";
import {
  generateAgentApiKey,
  generateAgentId,
  generatePairingCode,
  getAgentRegistry,
  loadSettingsPrinter,
  saveAgentRegistry,
} from "@/lib/agent-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ONLINE_WINDOW_MS = 35 * 1000;
const PAIRING_TTL_MS = 15 * 60 * 1000;

export async function GET(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabase();

    const [{ data: agents, error: aErr }, printerObj, { data: jobs, error: jErr }] =
      await Promise.all([
        supabase
          .from("agents")
          .select("id, name, printer_name, paper_sizes, online, last_seen, created_at, updated_at")
          .order("created_at", { ascending: true }),
        loadSettingsPrinter(),
        supabase
          .from("jobs")
          .select("id, agent_id, original_name, sender_name, status, updated_at")
          .not("agent_id", "is", null)
          .order("updated_at", { ascending: false })
          .limit(300),
      ]);

    if (aErr) throw aErr;
    if (jErr) throw jErr;

    const reg = getAgentRegistry(printerObj);
    const now = Date.now();

    const jobMap: Record<
      string,
      { total: number; completed: number; active: number; failed: number; lastJob: any }
    > = {};

    for (const j of jobs || []) {
      const aid = String(j.agent_id || "");
      if (!aid) continue;
      if (!jobMap[aid]) {
        jobMap[aid] = { total: 0, completed: 0, active: 0, failed: 0, lastJob: j };
      }
      jobMap[aid].total += 1;
      if (j.status === "completed") jobMap[aid].completed += 1;
      else if (j.status === "claimed" || j.status === "printing") jobMap[aid].active += 1;
      else if (j.status === "failed") jobMap[aid].failed += 1;
    }

    const result = (agents || []).map((a: any) => {
      const entry = reg[a.id];
      const lastSeenMs = a.last_seen ? new Date(a.last_seen).getTime() : 0;
      const isOnline = Boolean(lastSeenMs) && now - lastSeenMs <= ONLINE_WINDOW_MS;

      const pairExpMs = entry?.pairing_expires_at
        ? new Date(entry.pairing_expires_at).getTime()
        : 0;
      const hasValidPairing =
        Boolean(entry?.pairing_code) && pairExpMs > now;

      return {
        id: a.id,
        name: a.name || a.id,
        printer_name: a.printer_name || "",
        paper_sizes: Array.isArray(a.paper_sizes) ? a.paper_sizes : [],
        online: isOnline,
        last_seen: a.last_seen || null,
        created_at: a.created_at || null,
        enabled: entry ? entry.enabled !== false : true,
        pairing_code: hasValidPairing ? entry.pairing_code : null,
        pairing_expires_at: hasValidPairing ? entry.pairing_expires_at : null,
        stats: jobMap[a.id] || {
          total: 0,
          completed: 0,
          active: 0,
          failed: 0,
          lastJob: null,
        },
      };
    });

    return NextResponse.json(
      { agents: result },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error) {
    console.error("ADMIN AGENTS GET ERROR:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar agent." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  if (!(await adminOk(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const name = String(body.name || "").trim();

    if (!name || name.length > 60) {
      return NextResponse.json(
        { error: "Nama laptop agent wajib diisi (maks. 60 karakter)." },
        { status: 400 }
      );
    }

    const id = generateAgentId();
    const apiKey = generateAgentApiKey();
    const pairingCode = generatePairingCode();
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresIso = new Date(now.getTime() + PAIRING_TTL_MS).toISOString();

    const supabase = getSupabase();

    const { data, error } = await supabase
      .from("agents")
      .insert({
        id,
        name,
        api_key: apiKey,
        printer_name: "",
        paper_sizes: [],
        online: false,
        last_seen: null,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select("id, name, printer_name, online, last_seen, created_at")
      .single();

    if (error) throw error;

    await saveAgentRegistry((reg) => ({
      ...reg,
      [id]: {
        enabled: true,
        pairing_code: pairingCode,
        pairing_expires_at: expiresIso,
      },
    }));

    return NextResponse.json({
      agent: {
        ...data,
        enabled: true,
        pairing_code: pairingCode,
        pairing_expires_at: expiresIso,
        stats: { total: 0, completed: 0, active: 0, failed: 0, lastJob: null },
      },
    });
  } catch (error) {
    console.error("ADMIN AGENTS POST ERROR:", error);
    return NextResponse.json(
      { error: "Gagal membuat agent baru." },
      { status: 500 }
    );
  }
}
