import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "@/app/api/admin/_util";
import { getSupabase } from "@/lib/supabase-server";
import {
  ALL_MEDIA_KEYS,
  ALL_PAPER_KEYS,
  getAgentRegistry,
  loadSettingsPrinter,
  normalizePaymentConfig,
  normalizeUsername,
  saveAgentRegistry,
} from "@/lib/agent-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ONLINE_WINDOW_MS = 35 * 1000;

export async function GET(req: Request) {
  const auth = await operatorOrAdminOk(req);
  if (!auth.ok || auth.role !== "stand" || !auth.agentId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabase();
    const agentId = auth.agentId;

    const [{ data: agent, error: aErr }, printerObj, { data: jobs, error: jErr }] =
      await Promise.all([
        supabase
          .from("agents")
          .select("id, name, printer_name, paper_sizes, last_seen")
          .eq("id", agentId)
          .maybeSingle(),
        loadSettingsPrinter(),
        supabase
          .from("jobs")
          .select("id, original_name, status, updated_at")
          .eq("agent_id", agentId)
          .order("updated_at", { ascending: false })
          .limit(100),
      ]);

    if (aErr) throw aErr;
    if (jErr) throw jErr;
    if (!agent) {
      return NextResponse.json(
        { error: "Stand sudah dihapus oleh Server Utama." },
        { status: 403 }
      );
    }

    const reg = getAgentRegistry(printerObj);
    const entry = reg[agentId];
    const lastSeenMs = agent.last_seen ? new Date(agent.last_seen).getTime() : 0;
    const online = Boolean(lastSeenMs) && Date.now() - lastSeenMs <= ONLINE_WINDOW_MS;

    const stats = { total: 0, completed: 0, active: 0, failed: 0, lastJob: (jobs || [])[0] || null };
    for (const j of jobs || []) {
      stats.total += 1;
      if (j.status === "completed") stats.completed += 1;
      else if (j.status === "claimed" || j.status === "printing") stats.active += 1;
      else if (j.status === "failed") stats.failed += 1;
    }

    const masterEnabled = entry ? entry.enabled !== false : true;
    const globalEnabled = printerObj?.agentEnabled !== false;
    const standOpen = entry ? entry.stand_open !== false : true;
    const standActive = entry ? entry.stand_active !== false : true;
    const payment = normalizePaymentConfig(entry?.payment);

    const supportedMedia =
      Array.isArray(entry?.supported_media) && entry.supported_media.length > 0
        ? entry.supported_media
        : [...ALL_MEDIA_KEYS];
    const supportedPapers =
      Array.isArray(entry?.supported_papers) && entry.supported_papers.length > 0
        ? entry.supported_papers
        : [...ALL_PAPER_KEYS];

    return NextResponse.json(
      {
        id: agent.id,
        name: agent.name || agent.id,
        username: entry?.username || "",
        printer_name: agent.printer_name || "",
        online,
        last_seen: agent.last_seen || null,
        enabled: masterEnabled,
        globalEnabled,
        standOpen,
        standActive,
        effectiveActive: masterEnabled && globalEnabled && standActive,
        defaultPaper: entry?.default_paper || "A4",
        defaultMedia: entry?.default_media || "hvs",
        supportedMedia,
        supportedPapers,
        payment: {
          ...payment,
          qris: {
            ...payment.qris,
            imageUrl: payment.qris.storagePath
              ? `/api/qris/${encodeURIComponent(agent.id)}`
              : "",
          },
        },
        stats,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error) {
    console.error("STAND ME ERROR:", error);
    return NextResponse.json(
      { error: "Gagal memuat status stand." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await operatorOrAdminOk(req);
  if (!auth.ok || auth.role !== "stand" || !auth.agentId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const agentId = auth.agentId;

    // Validasi perubahan username (berguna untuk stand lama yang belum punya username)
    let nextUsername: string | undefined = undefined;
    if (typeof body.username === "string") {
      const normalized = normalizeUsername(body.username);
      if (normalized.length < 3 || normalized.length > 30) {
        return NextResponse.json(
          { error: "Username minimal 3 karakter (huruf, angka, titik, _ atau -)." },
          { status: 400 }
        );
      }
      const curPrinter = await loadSettingsPrinter();
      const curReg = getAgentRegistry(curPrinter);
      for (const [otherId, entry] of Object.entries(curReg)) {
        if (
          otherId !== agentId &&
          entry?.username &&
          normalizeUsername(entry.username) === normalized
        ) {
          return NextResponse.json(
            { error: `Username "${normalized}" sudah dipakai stand lain.` },
            { status: 409 }
          );
        }
      }
      nextUsername = normalized;
    }

    const nextReg = await saveAgentRegistry((reg) => {
      const prev = reg[agentId] || { enabled: true, stand_active: true };
      const nextEntry = { ...prev };

      if (nextUsername !== undefined) {
        nextEntry.username = nextUsername;
      }

      if (typeof body.standOpen === "boolean") {
        nextEntry.stand_open = body.standOpen;
      }

      if (typeof body.standActive === "boolean") {
        nextEntry.stand_active = body.standActive;
      }

      if (Array.isArray(body.supportedMedia)) {
        const filtered = body.supportedMedia.filter((m: string) =>
          (ALL_MEDIA_KEYS as readonly string[]).includes(m)
        );
        if (filtered.length > 0) nextEntry.supported_media = filtered;
      }

      if (Array.isArray(body.supportedPapers)) {
        const filtered = body.supportedPapers.filter((p: string) =>
          (ALL_PAPER_KEYS as readonly string[]).includes(p)
        );
        if (filtered.length > 0) nextEntry.supported_papers = filtered;
      }

      if (typeof body.defaultPaper === "string" && ["A4", "F4"].includes(body.defaultPaper)) {
        nextEntry.default_paper = body.defaultPaper;
      }

      if (
        typeof body.defaultMedia === "string" &&
        (ALL_MEDIA_KEYS as readonly string[]).includes(body.defaultMedia)
      ) {
        nextEntry.default_media = body.defaultMedia;
      }

      if (body.payment && typeof body.payment === "object") {
        const merged = normalizePaymentConfig({
          ...normalizePaymentConfig(prev.payment),
          ...body.payment,
          cod: {
            ...normalizePaymentConfig(prev.payment).cod,
            ...(body.payment.cod || {}),
          },
          bank: {
            ...normalizePaymentConfig(prev.payment).bank,
            ...(body.payment.bank || {}),
          },
          qris: {
            ...normalizePaymentConfig(prev.payment).qris,
            ...(body.payment.qris || {}),
            // Jaga storagePath yang sudah ada kecuali diminta hapus
            storagePath:
              body.payment.qris?.removeImage === true
                ? null
                : prev.payment?.qris?.storagePath || null,
          },
        });
        nextEntry.payment = merged;
      }

      return {
        ...reg,
        [agentId]: nextEntry,
      };
    });

    const updated = nextReg[agentId];
    return NextResponse.json({
      ok: true,
      standOpen: updated?.stand_open !== false,
      standActive: updated?.stand_active !== false,
      payment: normalizePaymentConfig(updated?.payment),
    });
  } catch (error) {
    console.error("STAND ME POST ERROR:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan stand." },
      { status: 500 }
    );
  }
}
