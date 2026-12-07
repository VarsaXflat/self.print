"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ThemeToggle } from "@/components/site/theme-toggle";

const money = (n: number) =>
  `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

const mediaLabel = (m: any) =>
  ({
    hvs: "Plain paper",
    matte: "Matte paper",
    premium_glossy: "Premium Glossy",
    photo_glossy: "Photo Paper Glossy",
  }[m] || m || "-");

export default function AdminPage() {
  const [pin, setPin] = useState("");
  const [loginMode, setLoginMode] = useState<"master" | "agent">("master");
  const [pairCodeInput, setPairCodeInput] = useState("");
  const [pairingBusy, setPairingBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [message, setMessage] = useState("");
  const [jobs, setJobs] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [newAgentName, setNewAgentName] = useState("");
  const [creatingAgent, setCreatingAgent] = useState(false);
  const [agentBusyId, setAgentBusyId] = useState("");
  const [settings, setSettings] = useState<any>({
    defaultPaper: "A4",
    prices: { hvs: 500, color: 1000, other: 1000 },
    maintenance: false,
    printer: { name: "", paperSizes: [] },
  });
  const [printer, setPrinter] = useState<any>({
    name: "",
    paperSizes: [],
    agentEnabled: true,
    agentOnline: false,
    lastSeen: null,
  });
  const [togglingAgent, setTogglingAgent] = useState(false);
  const [downloadingBundle, setDownloadingBundle] = useState(false);
  const [reprint, setReprint] = useState<any>(null);
  const [priceDraft, setPriceDraft] = useState<any>({
    hvs: 500,
    color: 1000,
    matte: 1000,
    other: 1000,
  });
  const [announcementDraft, setAnnouncementDraft] = useState("");
  const [priceEditing, setPriceEditing] = useState(false);
  const [announcementEditing, setAnnouncementEditing] =
    useState(false);
  const [savingPrices, setSavingPrices] = useState(false);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const announcementEditingRef = useRef(false);
  const priceEditingRef = useRef(false);
  const [pages, setPages] = useState("all");
  const [chatJob, setChatJob] = useState("");
  const [chat, setChat] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [audioOn, setAudioOn] = useState(false);
  const audio = useRef<any>(null);

  const login = async () => {
    setMessage("");

    const r = await fetch("/api/admin/settings", {
      headers: {
        "x-admin-pin": pin,
      },
      cache: "no-store",
    });

    if (r.ok) {
      setOk(true);
      setAudioOn(true);
      return;
    }

    setOk(false);
    setMessage("PIN administrator salah.");
  };

  const load = async () => {
    if (!ok) return;

    const h = {
      "x-admin-pin": pin,
    };

    try {
      const r = await fetch("/api/admin/jobs", {
        headers: h,
        cache: "no-store",
      });

      if (r.ok) {
        const data = await r.json();
        setJobs(Array.isArray(data) ? data : []);
      }

      const s = await fetch("/api/admin/settings", {
        headers: h,
        cache: "no-store",
      });

      if (s.ok) {
        const data = await s.json();

        setSettings((prev: any) => ({
          ...prev,
          maintenance: data.maintenance,
          defaultPaper: data.defaultPaper,
          defaultMedia: data.defaultMedia,
          announcement: String(data.announcement ?? ""),
          prices: data.prices || prev.prices,
        }));

        if (!announcementEditingRef.current) {
          setAnnouncementDraft(String(data.announcement ?? ""));
        }

        if (!priceEditingRef.current) {
          setPriceDraft({
            hvs: Number(data.prices?.hvs ?? 500),
            color: Number(data.prices?.color ?? 1000),
            matte: Number(data.prices?.matte ?? 1000),
            other: Number(data.prices?.other ?? 1000),
          });
        }
      }

      const p = await fetch("/api/admin/printer", {
        headers: h,
        cache: "no-store",
      });

      if (p.ok) {
        setPrinter(await p.json());
      }

      const ag = await fetch("/api/admin/agents", {
        headers: h,
        cache: "no-store",
      });

      if (ag.ok) {
        const agData = await ag.json();
        setAgents(Array.isArray(agData.agents) ? agData.agents : []);
      }
    } catch {}
  };

  useEffect(() => {
    if (ok) {
      load();

      const t = setInterval(load, 2000);

      return () => clearInterval(t);
    }
  }, [ok]);

  const alertJobs = useMemo(
    () =>
      jobs.filter(
        (j) =>
          j.paper_alert_pending &&
          !j.paper_verified
      ),
    [jobs]
  );

  const totalUnread = useMemo(
    () =>
      jobs.reduce(
        (sum, j) => sum + Number(j.unread || 0),
        0
      ),
    [jobs]
  );

  useEffect(() => {
    if (!alertJobs.length) {
      if (audio.current && audio.current.interval) {
        clearInterval(audio.current.interval);
        audio.current.interval = null;
      }

      return;
    }

    const beep = () => {
      try {
        const C =
          window.AudioContext ||
          (window as any).webkitAudioContext;

        if (!C) return;

        const c =
          audio.current?.context || new C();

        if (!audio.current) {
          audio.current = {
            context: c,
            interval: null,
          };
        }

        if (c.state === "suspended") c.resume();

        const o = c.createOscillator();
        const g = c.createGain();

        o.frequency.value = 880;
        g.gain.value = 0.08;

        o.connect(g);
        g.connect(c.destination);

        o.start();
        o.stop(c.currentTime + 0.25);
      } catch {}
    };

    beep();

    if (!audio.current?.interval) {
      audio.current = audio.current || {};

      audio.current.interval = setInterval(
        beep,
        800
      );
    }

    return () => {
      if (audio.current?.interval) {
        clearInterval(audio.current.interval);
        audio.current.interval = null;
      }
    };
  }, [alertJobs.length]);

  useEffect(() => {
    if (!chatJob) return;

    const p = async () => {
      const r = await fetch(
        `/api/chat?job=${chatJob}`,
        {
          headers: {
            "x-admin-pin": pin,
          },
          cache: "no-store",
        }
      );

      if (r.ok) {
        setChat(
          (await r.json()).messages || []
        );
      }
    };

    p();

    const t = setInterval(p, 1500);

    return () => clearInterval(t);
  }, [chatJob, pin]);

  async function save(body: any) {
    try {
      const r = await fetch(
        "/api/admin/settings",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-pin": pin,
          },
          body: JSON.stringify(body),
        }
      );

      if (r.status === 401) {
        setOk(false);
        setMessage(
          "PIN administrator salah atau sudah berubah."
        );
        return false;
      }

      if (!r.ok) {
        setMessage(
          "Gagal menyimpan pengaturan."
        );
        return false;
      }

      const data = await r.json();

      setSettings(data);

      if (body.prices) {
        setPriceDraft({
          hvs: Number(data.prices?.hvs ?? body.prices.hvs ?? 500),
          color: Number(data.prices?.color ?? body.prices.color ?? 1000),
          matte: Number(data.prices?.matte ?? body.prices.matte ?? 1000),
          other: Number(data.prices?.other ?? body.prices.other ?? 1000),
        });
      }

      if (typeof body.announcement === "string") {
        setAnnouncementDraft(String(data.announcement ?? ""));
      }

      setMessage(
        "Pengaturan berhasil disimpan."
      );

      return true;
    } catch {
      setMessage(
        "Gagal menyimpan pengaturan."
      );
      return false;
    }
  }

  async function verify(id: string) {
    try {
      const r = await fetch(`/api/admin/jobs/${id}/verify`, {
        method: "POST",
        headers: {
          "x-admin-pin": pin,
        },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal memverifikasi kertas.");
        return;
      }
      setMessage("Kertas berhasil diverifikasi.");
      load();
    } catch {
      setMessage("Gagal memverifikasi kertas.");
    }
  }

  async function clearQueue() {
    if (
      !confirm(
        "Bersihkan semua antrean konsumen yang masih menunggu?"
      )
    )
      return;

    try {
      const r = await fetch(
        "/api/admin/jobs/clear-queue",
        {
          method: "POST",
          headers: {
            "x-admin-pin": pin,
          },
        }
      );

      const d = await r
        .json()
        .catch(() => ({}));

      if (!r.ok) {
        setMessage(
          d.error ||
            "Gagal membersihkan antrean."
        );
        return;
      }

      setMessage(
        `Antrean dibersihkan: ${
          d.cleared || 0
        } job, ${
          d.filesCleared || 0
        } file.`
      );

      await load();
    } catch {
      setMessage(
        "Gagal membersihkan antrean."
      );
    }
  }

  async function deleteJobs(mode: string) {
    const label =
      mode === "all"
        ? "SEMUA job yang bisa dihapus"
        : "job yang sudah selesai, dibatalkan, atau gagal";

    if (
      !confirm(
        `Hapus ${label}?\n\nJob yang sedang dicetak/diklaim dan proses manual tetap aman.`
      )
    )
      return;

    try {
      const r = await fetch(
        "/api/admin/jobs/clear-queue",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
            "x-admin-pin": pin,
          },
          body: JSON.stringify({ mode }),
        }
      );

      const d = await r
        .json()
        .catch(() => ({}));

      if (!r.ok) {
        setMessage(
          d.error || "Gagal menghapus job."
        );
        return;
      }

      setMessage(
        `Berhasil menghapus ${
          d.cleared || 0
        } job dan ${
          d.filesCleared || 0
        } file.`
      );

      await load();
    } catch {
      setMessage("Gagal menghapus job.");
    }
  }

  async function cancel(id: string) {
    if (!confirm(`Batalkan pesanan #${id}?`)) return;
    try {
      const r = await fetch(`/api/admin/jobs/${id}/cancel`, {
        method: "POST",
        headers: {
          "x-admin-pin": pin,
        },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal membatalkan job.");
        return;
      }
      setMessage(`Job #${id} berhasil dibatalkan.`);
      load();
    } catch {
      setMessage("Gagal membatalkan job.");
    }
  }

  async function doReprint(id: string) {
    try {
      const r = await fetch(`/api/admin/jobs/${id}/reprint`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({ pages }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal membuat cetak ulang.");
        return;
      }
      setMessage(`Cetak ulang berhasil dibuat (#${d.id}).`);
      setReprint(null);
      setPages("all");
      load();
    } catch {
      setMessage("Gagal membuat cetak ulang.");
    }
  }

  async function toggleAgent(enabled: boolean) {
    setTogglingAgent(true);
    try {
      const r = await fetch("/api/admin/printer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({ agentEnabled: enabled }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal mengubah status Print Agent.");
        return;
      }
      setPrinter((prev: any) => ({ ...prev, agentEnabled: enabled }));
      setMessage(
        enabled
          ? "Print Agent DIAKTIFKAN. Antrean akan otomatis dicetak saat laptop printer online."
          : "Print Agent DIJEDA. Antrean tetap masuk namun tidak dicetak sampai diaktifkan kembali."
      );
      load();
    } catch {
      setMessage("Gagal mengubah status Print Agent.");
    } finally {
      setTogglingAgent(false);
    }
  }

  async function pairWithCode() {
    const code = pairCodeInput.trim().toUpperCase();
    if (!code) {
      setMessage("Masukkan kode pairing unik dari Server Utama.");
      return;
    }
    setPairingBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/agent/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setMessage(d.error || "Kode pairing tidak valid atau kedaluwarsa.");
        return;
      }
      const disp = r.headers.get("Content-Disposition") || "";
      const m = disp.match(/filename="([^"]+)"/);
      const fname = m ? m[1] : "SELF-PRINTV-AGENT-SETUP.zip";
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fname;
      a.click();
      URL.revokeObjectURL(url);
      setPairCodeInput("");
      setMessage(
        `Berhasil! Paket ${fname} sudah diunduh & kode pairing otomatis dihanguskan. Ekstrak ZIP lalu klik 2x file 1-INSTALL-OTOMATIS.bat.`
      );
    } catch {
      setMessage("Gagal menghubungi server untuk pairing.");
    } finally {
      setPairingBusy(false);
    }
  }

  async function createNewAgent() {
    const name = newAgentName.trim();
    if (!name) {
      setMessage("Isi nama laptop agent terlebih dahulu.");
      return;
    }
    setCreatingAgent(true);
    setMessage("");
    try {
      const r = await fetch("/api/admin/agents", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({ name }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal menambah agent baru.");
        return;
      }
      setNewAgentName("");
      setMessage(
        `Agent "${name}" dibuat! Kode Pairing Unik (15 menit, sekali pakai): ${d.agent?.pairing_code}`
      );
      await load();
    } catch {
      setMessage("Gagal menambah agent baru.");
    } finally {
      setCreatingAgent(false);
    }
  }

  async function setAgentEnabled(agentId: string, enabled: boolean) {
    setAgentBusyId(agentId);
    try {
      const r = await fetch(`/api/admin/agents/${encodeURIComponent(agentId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({ enabled }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal mengubah status agent.");
        return;
      }
      setMessage(
        enabled
          ? `Agent ${agentId} DIAKTIFKAN.`
          : `Agent ${agentId} DIJEDA (tidak akan mengambil antrean).`
      );
      await load();
    } catch {
      setMessage("Gagal mengubah status agent.");
    } finally {
      setAgentBusyId("");
    }
  }

  async function regenerateAgentCode(agentId: string) {
    if (
      !confirm(
        `Buat kode pairing baru untuk ${agentId}?\n\nAPI Key lama laptop ini akan dirotasi sehingga instalasi lama harus memakai paket baru.`
      )
    ) {
      return;
    }
    setAgentBusyId(agentId);
    try {
      const r = await fetch(`/api/admin/agents/${encodeURIComponent(agentId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({ regeneratePairing: true }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal membuat kode pairing baru.");
        return;
      }
      setMessage(
        `Kode Pairing baru untuk ${agentId} (15 menit, sekali pakai): ${d.pairing_code}`
      );
      await load();
    } catch {
      setMessage("Gagal membuat kode pairing baru.");
    } finally {
      setAgentBusyId("");
    }
  }

  async function deleteAgent(agentId: string, agentName: string) {
    if (
      !confirm(
        `Hapus agent "${agentName}" (${agentId})?\n\nLaptop tersebut akan langsung kehilangan akses dan TIDAK BISA mengambil antrean lagi.`
      )
    ) {
      return;
    }
    setAgentBusyId(agentId);
    try {
      const r = await fetch(`/api/admin/agents/${encodeURIComponent(agentId)}`, {
        method: "DELETE",
        headers: { "x-admin-pin": pin },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal menghapus agent.");
        return;
      }
      setMessage(`Agent "${agentName}" (${agentId}) berhasil dihapus dan aksesnya dicabut.`);
      await load();
    } catch {
      setMessage("Gagal menghapus agent.");
    } finally {
      setAgentBusyId("");
    }
  }

  async function downloadAgentInstaller(agentId?: string) {
    setDownloadingBundle(true);
    setMessage("");
    try {
      const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : "";
      const r = await fetch(`/api/admin/agent-bundle${qs}`, {
        headers: {
          "x-admin-pin": pin,
        },
        cache: "no-store",
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setMessage(d.error || "Gagal mengunduh paket setup Print Agent.");
        return;
      }
      const disp = r.headers.get("Content-Disposition") || "";
      const m = disp.match(/filename="([^"]+)"/);
      const fname = m ? m[1] : "SELF-PRINTV-AGENT-SETUP.zip";
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fname;
      a.click();
      URL.revokeObjectURL(url);
      setMessage(
        `Paket ${fname} berhasil diunduh! Ekstrak di laptop printer lalu klik 2x file 1-INSTALL-OTOMATIS.bat.`
      );
    } catch {
      setMessage("Gagal mengunduh paket setup Print Agent.");
    } finally {
      setDownloadingBundle(false);
    }
  }

  async function downloadManualFile(
    id: string,
    name: string
  ) {
    try {
      const r = await fetch(
        `/api/admin/jobs/${id}/file`,
        {
          headers: {
            "x-admin-pin": pin,
          },
          cache: "no-store",
        }
      );

      if (!r.ok) {
        setMessage(
          "Gagal mengambil file manual."
        );
        return;
      }

      const blob = await r.blob();
      const url =
        URL.createObjectURL(blob);
      const a =
        document.createElement("a");

      a.href = url;
      a.download = name;
      a.click();

      URL.revokeObjectURL(url);
    } catch {
      setMessage(
        "Gagal mengambil file manual."
      );
    }
  }

  async function manualStatus(
    id: string,
    action: string
  ) {
    try {
      const r = await fetch(`/api/admin/jobs/${id}/manual`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({ action }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal memperbarui status manual.");
        return;
      }
      setMessage(`Status manual job #${id} diperbarui.`);
      load();
    } catch {
      setMessage("Gagal memperbarui status manual.");
    }
  }

  async function sendChat() {
    const message = msg.trim();

    if (!chatJob || !message) return;

    setMsg("");

    setChat((prev) => [
      ...prev,
      {
        from: "admin",
        message,
        at: new Date().toISOString(),
      },
    ]);

    const r = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type":
          "application/json",
        "x-admin-pin": pin,
      },
      body: JSON.stringify({
        job: chatJob,
        from: "admin",
        message,
      }),
    });

    if (!r.ok) {
      setChat((prev) =>
        prev.filter(
          (m: any) =>
            !(
              m.from === "admin" &&
              m.message === message &&
              m.at
            )
        )
      );
    }

    load();
  }

  if (!ok)
    return (
      <main className="admin-container">
        <section className="admin-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <a href="/" style={{ fontSize: 13, color: "var(--muted-foreground)", textDecoration: "none" }}>
              ← Kembali ke Web Utama
            </a>
            <ThemeToggle />
          </div>

          <h1>Print Stand Admin</h1>

          <div style={{ display: "flex", gap: 8, margin: "12px 0 16px" }}>
            <button
              type="button"
              className={loginMode === "master" ? "" : "secondary"}
              style={{ flex: 1 }}
              onClick={() => {
                setLoginMode("master");
                setMessage("");
              }}
            >
              Server Utama
            </button>
            <button
              type="button"
              className={loginMode === "agent" ? "" : "secondary"}
              style={{ flex: 1 }}
              onClick={() => {
                setLoginMode("agent");
                setMessage("");
              }}
            >
              Laptop Agent (Pairing)
            </button>
          </div>

          {loginMode === "master" ? (
            <>
              <p>
                Masuk ke <b>Server Utama</b> menggunakan PIN administrator untuk mengelola
                antrean, tarif, maintenance, dan semua laptop Print Agent.
              </p>

              <input
                type="password"
                placeholder="PIN Administrator"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") login();
                }}
              />

              <button onClick={login} style={{ marginTop: 10, width: "100%" }}>
                MASUK SERVER UTAMA
              </button>
            </>
          ) : (
            <>
              <p>
                Khusus <b>Laptop Pengguna (Print Agent)</b>. Masukkan{" "}
                <b>Kode Pairing Unik</b> yang dibuat dari Server Utama untuk
                mengunduh installer otomatis khusus laptop ini (tanpa perlu PIN Admin).
              </p>

              <input
                type="text"
                placeholder="Contoh: SPV-7K9M2X"
                value={pairCodeInput}
                onChange={(e) => setPairCodeInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") pairWithCode();
                }}
              />

              <button
                type="button"
                disabled={pairingBusy}
                onClick={pairWithCode}
                style={{ marginTop: 10, width: "100%" }}
              >
                {pairingBusy
                  ? "Memverifikasi & menyiapkan installer..."
                  : "HUBUNGKAN & DOWNLOAD SETUP AGENT (.ZIP)"}
              </button>
            </>
          )}

          {message && (
            <div className="message" style={{ marginTop: 12 }}>
              {message}
            </div>
          )}
        </section>
      </main>
    );

  return (
    <main className="admin-container">
      <section className="admin-card wide">
        <div className="header">
          <div>
            <small>PRINT STAND</small>

            <h1>
              Dashboard Admin
              {totalUnread > 0 && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minWidth: 22,
                    height: 22,
                    marginLeft: 8,
                    padding: "0 6px",
                    borderRadius: 999,
                    background:
                      "var(--primary)",
                    color: "white",
                    fontSize: 12,
                    fontWeight: 800,
                    verticalAlign: "middle",
                  }}
                >
                  {totalUnread}
                </span>
              )}
            </h1>
          </div>

          <div className="actions" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <a
              href="/"
              style={{
                fontSize: 13,
                padding: "0.5rem 0.75rem",
                borderRadius: "0.6rem",
                border: "1px solid var(--border)",
                textDecoration: "none",
                color: "var(--foreground)",
              }}
            >
              Web Utama
            </a>
            <ThemeToggle />
            <button onClick={load}>
              Refresh
            </button>
          </div>
        </div>

        {message && (
          <div className="message" style={{ marginBottom: 16 }}>
            {message}
          </div>
        )}

        {alertJobs.length > 0 && (
          <div className="alarm">
            <b>
              ⚠️ KERTAS PERLU VERIFIKASI (
              {alertJobs.length})
            </b>

            <span>
              Suara akan berbunyi terus sampai
              diverifikasi.
            </span>

            {alertJobs.map((j) => (
              <div
                className="alarm-row"
                key={j.id}
              >
                <span>
                  {j.sender_name ||
                    "Konsumen"}{" "}
                  · HP:{" "}
                  {j.sender_phone || "-"} ·{" "}
                  {j.original_name} ·{" "}
                  {mediaLabel(j.media)} ·{" "}
                  {j.size}
                </span>

                <button
                  onClick={() =>
                    verify(j.id)
                  }
                >
                  Kertas sudah diganti /
                  Verifikasi
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="stats">
          <div>
            <small>ANTREAN AKTIF</small>
            <strong>
              {
                jobs.filter((j) =>
                  [
                    "queued",
                    "claimed",
                    "printing",
                  ].includes(j.status)
                ).length
              }
            </strong>
          </div>

          <div>
            <small>TOTAL JOB</small>
            <strong>
              {jobs.length}
            </strong>
          </div>

          <div>
            <small>PRINTER</small>
            <strong>
              {printer.name ||
                "Windows default"}
            </strong>
          </div>
        </div>

        <div className="settings-panel">
          <h2>
            Pengaturan sistem
          </h2>

          <div className="grid three">
            <label>
              Default media

              <select
                value={
                  settings.defaultMedia ||
                  "hvs"
                }
                onChange={(e) =>
                  save({
                    defaultMedia:
                      e.target.value,
                  })
                }
              >
                <option value="hvs">
                  HVS
                </option>

                <option value="other">
                  Kertas lain
                </option>
              </select>
            </label>

            <label>
              Default ukuran

              <select
                value={
                  settings.defaultPaper ||
                  "A4"
                }
                onChange={(e) =>
                  save({
                    defaultPaper:
                      e.target.value,
                  })
                }
              >
                <option>A4</option>
                <option>F4</option>
              </select>
            </label>

            <label>
              Maintenance

              <select
                value={
                  settings.maintenance
                    ? "on"
                    : "off"
                }
                onChange={(e) =>
                  save({
                    maintenance:
                      e.target.value === "on",
                  })
                }
              >
                <option value="off">
                  Buka
                </option>

                <option value="on">
                  Tutup semua aktivitas
                  konsumen
                </option>
              </select>
            </label>
          </div>

          <div className="grid three">
            <label>
              Harga HVS Hitam Putih / lembar

              <input
                type="number"
                value={priceDraft.hvs}
                onFocus={() => {
                  setPriceEditing(true);
                  priceEditingRef.current =
                    true;
                }}
                onChange={(e) =>
                  setPriceDraft(
                    (p: any) => ({
                      ...p,
                      hvs: Number(
                        e.target.value
                      ),
                    })
                  )
                }
              />
            </label>

            <label>
              Harga HVS Warna / lembar

              <input
                type="number"
                value={priceDraft.color}
                onFocus={() => {
                  setPriceEditing(true);
                  priceEditingRef.current =
                    true;
                }}
                onChange={(e) =>
                  setPriceDraft(
                    (p: any) => ({
                      ...p,
                      color: Number(
                        e.target.value
                      ),
                    })
                  )
                }
              />
            </label>

            <label>
              Harga Matte paper /
              lembar

              <input
                type="number"
                value={priceDraft.matte}
                onFocus={() => {
                  setPriceEditing(true);
                  priceEditingRef.current =
                    true;
                }}
                onChange={(e) =>
                  setPriceDraft(
                    (p: any) => ({
                      ...p,
                      matte: Number(
                        e.target.value
                      ),
                    })
                  )
                }
              />
            </label>

            <label>
              Harga kertas lain /
              lembar

              <input
                type="number"
                value={priceDraft.other}
                onFocus={() => {
                  setPriceEditing(true);
                  priceEditingRef.current =
                    true;
                }}
                onChange={(e) =>
                  setPriceDraft(
                    (p: any) => ({
                      ...p,
                      other: Number(
                        e.target.value
                      ),
                    })
                  )
                }
              />
            </label>
          </div>

          <button
            disabled={savingPrices}
            onClick={async () => {
              setSavingPrices(true);
              try {
                const saved = await save({
                  prices: priceDraft,
                });

                if (saved) {
                  setPriceEditing(false);
                  priceEditingRef.current =
                    false;
                }
              } finally {
                setSavingPrices(false);
              }
            }}
          >
            {savingPrices ? "Menyimpan..." : "Simpan tarif"}
          </button>

          <p className="muted">
            Printer terdeteksi:{" "}
            <b>
              {printer.name ||
                "Belum ada printer fisik terhubung"}
            </b>
          </p>

          <div
            style={{
              marginTop: 18,
              padding: 16,
              borderRadius: 12,
              border: "1px solid var(--border)",
              background: "var(--background)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  Manajemen Print Agent (Kontrol Server Utama)
                </h3>
                <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 2 }}>
                  Setiap laptop agent memiliki ID & API Key unik sendiri. Tambah, jeda, aktifkan, atau hapus kapan saja.
                </div>
              </div>

              <button
                type="button"
                className={printer.agentEnabled !== false ? "secondary" : ""}
                disabled={togglingAgent}
                onClick={() => toggleAgent(printer.agentEnabled === false)}
              >
                {togglingAgent
                  ? "Memproses..."
                  : printer.agentEnabled !== false
                  ? "Jeda Semua Agent (Global)"
                  : "Aktifkan Semua Agent (Global)"}
              </button>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
              <input
                type="text"
                value={newAgentName}
                onChange={(e) => setNewAgentName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") createNewAgent();
                }}
                placeholder="Nama laptop agent baru (mis. Laptop Kasir 1 - EPSON L3210)"
                style={{ flex: 1, minWidth: 220, marginTop: 0 }}
              />
              <button
                type="button"
                disabled={creatingAgent}
                onClick={createNewAgent}
              >
                {creatingAgent ? "Membuat..." : "+ Tambah Agent & Buat Kode Unik"}
              </button>
            </div>

            {agents.length === 0 ? (
              <div className="muted" style={{ fontSize: 13 }}>
                Belum ada laptop Print Agent yang terdaftar. Tambahkan agent baru di atas.
              </div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {agents.map((ag) => {
                  const busy = agentBusyId === ag.id;
                  return (
                    <div
                      key={ag.id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        border: "1px solid var(--border)",
                        background: "var(--card)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {ag.name}{" "}
                            <span style={{ fontFamily: "monospace", fontSize: 11, opacity: 0.7 }}>
                              ({ag.id})
                            </span>
                          </div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: 12, marginTop: 4 }}>
                            <span>
                              Koneksi:{" "}
                              <b style={{ color: ag.online ? "#16a34a" : "#dc2626" }}>
                                {ag.online ? "ONLINE" : "OFFLINE"}
                              </b>
                            </span>
                            <span>
                              Status:{" "}
                              <b style={{ color: ag.enabled ? "#16a34a" : "#d97706" }}>
                                {ag.enabled ? "AKTIF" : "DIJEDA"}
                              </b>
                            </span>
                            <span>
                              Printer: <b>{ag.printer_name || "Belum terhubung"}</b>
                            </span>
                            {ag.last_seen && (
                              <span style={{ color: "var(--muted-foreground)" }}>
                                Aktif terakhir: {new Date(ag.last_seen).toLocaleString("id-ID")}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginTop: 4 }}>
                            Aktivitas: <b>{ag.stats?.completed || 0}</b> selesai ·{" "}
                            <b>{ag.stats?.active || 0}</b> diproses ·{" "}
                            <b>{ag.stats?.failed || 0}</b> gagal
                            {ag.stats?.lastJob && (
                              <>
                                {" "}· Terakhir: <b>{ag.stats.lastJob.original_name}</b> ({ag.stats.lastJob.status})
                              </>
                            )}
                          </div>
                          {ag.pairing_code && (
                            <div
                              style={{
                                marginTop: 6,
                                display: "inline-block",
                                padding: "4px 10px",
                                borderRadius: 8,
                                background: "var(--accent)",
                                color: "var(--accent-foreground)",
                                fontSize: 12,
                              }}
                            >
                              Kode Pairing Unik (1x pakai):{" "}
                              <b style={{ fontFamily: "monospace", fontSize: 13 }}>{ag.pairing_code}</b>{" "}
                              (berlaku s/d {new Date(ag.pairing_expires_at).toLocaleTimeString("id-ID")})
                            </div>
                          )}
                        </div>

                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          <button
                            type="button"
                            className={ag.enabled ? "secondary" : ""}
                            disabled={busy}
                            onClick={() => setAgentEnabled(ag.id, !ag.enabled)}
                          >
                            {ag.enabled ? "Jeda" : "Hidupkan"}
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={() => regenerateAgentCode(ag.id)}
                          >
                            Kode Baru
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            disabled={downloadingBundle}
                            onClick={() => downloadAgentInstaller(ag.id)}
                          >
                            Download ZIP
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            style={{ color: "#dc2626" }}
                            onClick={() => deleteAgent(ag.id, ag.name)}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div
            style={{
              marginTop: 16,
            }}
          >
            <label>
              Pengumuman untuk
              konsumen

              <textarea
                value={announcementDraft}
                onFocus={() => {
                  setAnnouncementEditing(
                    true
                  );
                  announcementEditingRef.current =
                    true;
                }}
                onChange={(e) => {
                  if (!announcementEditingRef.current) {
                    setAnnouncementEditing(true);
                    announcementEditingRef.current = true;
                  }
                  setAnnouncementDraft(e.target.value);
                }}
                placeholder="Tulis pengumuman untuk konsumen..."
                rows={4}
              />
            </label>

            <button
              disabled={savingAnnouncement}
              onClick={async () => {
                setSavingAnnouncement(true);
                try {
                  const saved =
                    await save({
                      announcement: announcementDraft,
                    });

                  if (saved) {
                    setAnnouncementEditing(
                      false
                    );
                    announcementEditingRef.current =
                      false;
                  }
                } finally {
                  setSavingAnnouncement(false);
                }
              }}
            >
              {savingAnnouncement ? "Menyimpan..." : "Simpan pengumuman"}
            </button>
          </div>
        </div>

        <div className="queue-actions">
          <span
            style={{
              display: "block",
              marginBottom: 8,
              fontWeight: 600,
            }}
          >
            Pengelolaan antrean:
          </span>

          <button
            className="secondary"
            onClick={() =>
              deleteJobs("all")
            }
          >
            Hapus semua
          </button>

          <button
            className="secondary"
            onClick={() =>
              deleteJobs("completed")
            }
            style={{
              marginLeft: 6,
            }}
          >
            Hanya hapus yang selesai
          </button>
        </div>

        <div className="jobs">
          <h2>
            Antrean konsumen
            {totalUnread > 0 && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: 22,
                  height: 22,
                  marginLeft: 8,
                  padding: "0 6px",
                  borderRadius: 999,
                  background:
                    "var(--primary)",
                  color: "white",
                  fontSize: 12,
                  fontWeight: 800,
                  verticalAlign: "middle",
                }}
              >
                {totalUnread}
              </span>
            )}
          </h2>

          {jobs.map((j) => (
            <div
              className="job"
              key={j.id}
            >
              <div>
                <strong>
                  {j.sender_name ||
                    "Konsumen"}
                </strong>

                <div>
                  HP:{" "}
                  {j.sender_phone || "-"}
                </div>

                <div>
                  {j.original_name}
                  {j.agent_id && (
                    <span style={{ marginLeft: 8, fontSize: 11, color: "var(--muted-foreground)", fontFamily: "monospace" }}>
                      [Agent: {j.agent_id}]
                    </span>
                  )}
                </div>

                <div className="job-settings">
                  <span>
                    Halaman dokumen:{" "}
                    <b>
                      {j.detected_pages ||
                        1}
                    </b>
                  </span>

                  <span>
                    Halaman dicetak:{" "}
                    <b>
                      {j.pages || "all"}
                    </b>
                  </span>

                  <span>
                    Halaman dipilih:{" "}
                    <b>
                      {j.selected_pages ||
                        j.pages ||
                        "all"}
                    </b>
                  </span>

                  <span>
                    Jumlah copy:{" "}
                    <b>
                      {j.copies || 1}
                    </b>
                  </span>

                  <span>
                    Total lembar:{" "}
                    <b>
                      {j.total_sheets ||
                        0}
                    </b>
                  </span>

                  <span>
                    Kertas:{" "}
                    <b>
                      {mediaLabel(
                        j.media
                      )}
                    </b>
                  </span>

                  <span>
                    Ukuran:{" "}
                    <b>
                      {j.size || "-"}
                    </b>
                  </span>

                  <span>
                    Warna:{" "}
                    <b>
                      {j.color || "-"}
                    </b>
                  </span>

                  <span>
                    Laminating:{" "}
                    <b>
                      {j.laminating
                        ? "Ya"
                        : "Tidak"}
                    </b>
                  </span>

                  <span>
                    Format asli:{" "}
                    <b>
                      {j.native_settings ===
                      undefined
                        ? "-"
                        : j.native_settings
                        ? "Ya"
                        : "Tidak"}
                    </b>
                  </span>

                  <span>
                    Harga/lembar:{" "}
                    <b>
                      {money(
                        j.price_per_sheet
                      )}
                    </b>
                  </span>

                  <span>
                    Biaya
                    laminating/lembar:{" "}
                    <b>
                      {money(
                        j.laminating_price_per_sheet
                      )}
                    </b>
                  </span>

                  <span>
                    Total harga:{" "}
                    <b>
                      {money(
                        j.total_price
                      )}
                    </b>
                  </span>
                </div>

                {j.note && (
                  <div className="note">
                    Note: {j.note}
                  </div>
                )}
              </div>

              <div className="job-right">
                <span
                  className={`status ${j.status}`}
                >
                  {j.status}
                </span>

                {j.paper_alert_pending &&
                  !j.paper_verified && (
                    <button
                      onClick={() =>
                        verify(j.id)
                      }
                    >
                      Verifikasi kertas
                    </button>
                  )}

                <button
                  onClick={() => {
                    setReprint(j);
                    setPages(
                      j.pages || "all"
                    );
                  }}
                >
                  Cetak ulang
                </button>

                <button
                  onClick={() =>
                    setChatJob(
                      chatJob ===
                        String(j.id)
                        ? ""
                        : j.id
                    )
                  }
                  style={{
                    position: "relative",
                  }}
                >
                  Chat

                  {Number(j.unread || 0) >
                    0 && (
                    <span
                      style={{
                        display:
                          "inline-flex",
                        alignItems:
                          "center",
                        justifyContent:
                          "center",
                        minWidth: 18,
                        height: 18,
                        marginLeft: 6,
                        padding: "0 5px",
                        borderRadius: 999,
                        background:
                          "var(--primary)",
                        color: "white",
                        fontSize: 10,
                        fontWeight: 800,
                        lineHeight: 1,
                      }}
                    >
                      {j.unread}
                    </span>
                  )}
                </button>

                {j.manual_processing && (
                  <>
                    <span className="manual-processing">
                      PROSES MANUAL
                    </span>

                    <button
                      className="secondary"
                      onClick={() =>
                        downloadManualFile(
                          j.id,
                          j.original_name
                        )
                      }
                    >
                      Download file
                    </button>

                    <button
                      onClick={() =>
                        manualStatus(
                          j.id,
                          "claimed"
                        )
                      }
                    >
                      Diproses
                    </button>

                    <button
                      onClick={() =>
                        manualStatus(
                          j.id,
                          "printing"
                        )
                      }
                    >
                      Dicetak
                    </button>

                    <button
                      onClick={() =>
                        manualStatus(
                          j.id,
                          "complete"
                        )
                      }
                    >
                      Selesai
                    </button>

                    <button
                      onClick={() =>
                        manualStatus(
                          j.id,
                          "failed"
                        )
                      }
                    >
                      Gagal
                    </button>
                  </>
                )}

                {[
                  "queued",
                  "claimed",
                ].includes(j.status) && (
                  <button
                    onClick={() =>
                      cancel(j.id)
                    }
                  >
                    Batal
                  </button>
                )}
              </div>

              {chatJob ===
                String(j.id) && (
                <div
                  className="admin-chat"
                  style={{
                    marginTop: 16,
                    padding: 16,
                    borderRadius: 16,
                    border:
                      "1px solid var(--border)",
                    background:
                      "var(--background)",
                  }}
                >
                  <h3
                    style={{
                      margin: 0,
                      fontSize: 16,
                      fontWeight: 700,
                    }}
                  >
                    {j.sender_name ||
                      "Konsumen"}
                  </h3>

                  <div
                    style={{
                      marginTop: 3,
                      fontSize: 11,
                      opacity: 0.5,
                    }}
                  >
                    ID: {j.id}
                  </div>

                  <div
                    className="chat-box"
                    style={{
                      marginTop: 12,
                      maxHeight: 280,
                      overflowY: "auto",
                    }}
                  >
                    {chat.map(
                      (m, i) => (
                        <div
                          key={i}
                          className={`bubble ${m.from}`}
                        >
                          {m.message}

                          <small>
                            {new Date(
                              m.at
                            ).toLocaleTimeString(
                              "id-ID"
                            )}
                          </small>
                        </div>
                      )
                    )}
                  </div>

                  <div
                    className="chat-send"
                    style={{
                      marginTop: 12,
                    }}
                  >
                    <input
                      value={
                        chatJob ===
                        String(j.id)
                          ? msg
                          : ""
                      }
                      onChange={(e) =>
                        setMsg(
                          e.target.value
                        )
                      }
                      placeholder="Balas konsumen..."
                    />

                    <button
                      onClick={sendChat}
                    >
                      Kirim
                    </button>

                    <button
                      className="secondary"
                      onClick={() =>
                        setChatJob("")
                      }
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {reprint && (
          <div className="modal">
            <div>
              <h2>
                Cetak ulang #{reprint.id}
              </h2>

              <p>
                {reprint.original_name}
              </p>

              <label>
                Halaman

                <input
                  value={pages}
                  onChange={(e) =>
                    setPages(
                      e.target.value
                    )
                  }
                  placeholder="all / 1-3,5"
                />
              </label>

              <button
                onClick={() =>
                  doReprint(reprint.id)
                }
              >
                Buat cetak ulang
              </button>

              <button
                className="secondary"
                onClick={() =>
                  setReprint(null)
                }
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}