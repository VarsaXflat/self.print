"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  FileStack,
  Megaphone,
  Upload,
  Wand2,
} from "lucide-react";
import { FilePreview } from "@/components/print/file-preview";

const money = (n: number) =>
  `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

function getDeviceToken() {
  try {
    let token =
      localStorage.getItem("print_device_token") || "";

    if (!token) {
      token =
        crypto.randomUUID() +
        "-" +
        Math.random().toString(36).slice(2);

      localStorage.setItem(
        "print_device_token",
        token
      );
    }

    return token;
  } catch {
    return "";
  }
}

function getChatToken(id: string) {
  try {
    return (
      localStorage.getItem(
        "print_chat_" + String(id)
      ) || ""
    );
  } catch {
    return "";
  }
}

function statusLabel(status: string) {
  switch (status) {
    case "completed":
      return "Selesai";
    case "cancelled":
      return "Dibatalkan";
    case "failed":
      return "Gagal";
    case "queued":
      return "Menunggu";
    case "claimed":
      return "Diproses";
    case "printing":
      return "Mencetak";
    default:
      return status;
  }
}

export function PrintStudio() {
  const [file, setFile] =
    React.useState<File | null>(null);
  const [files, setFiles] = React.useState<File[]>([]);
  const [name, setName] =
    React.useState("");
  const [phone, setPhone] =
    React.useState("");
  const [copies, setCopies] =
    React.useState(1);
  const [color, setColor] =
    React.useState("color");
  const [size, setSize] =
    React.useState("A4");
  const [orientation, setOrientation] =
    React.useState("portrait");
  const [media, setMedia] =
    React.useState("hvs");
  const [pages, setPages] =
    React.useState("all");
  const [note, setNote] =
    React.useState("");
  const [selectedStandId, setSelectedStandId] =
    React.useState("");
  const [paymentMethod, setPaymentMethod] =
    React.useState<"cod" | "bank" | "qris">("cod");
  const [copiedRek, setCopiedRek] = React.useState(false);
  const [laminating, setLaminating] =
    React.useState(false);
  const [detected, setDetected] =
    React.useState<number | null>(null);
  const [filePageCounts, setFilePageCounts] = React.useState<Record<string, number>>({});
  const [uploadedFiles, setUploadedFiles] = React.useState<
    Record<string, { job_id: string; filename: string; ext: string; storage_path: string }>
  >({});
  const [job, setJob] =
    React.useState<any>(null);
  const [queue, setQueue] =
    React.useState<any[]>([]);
  const [history, setHistory] =
    React.useState<any[]>([]);
  const [unread, setUnread] =
    React.useState<Record<string, number>>({});
  const [settings, setSettings] =
    React.useState<any>({
      prices: {
        hvs: 500,
        color: 1000,
        other: 1000,
      },
    });
  const [message, setMessage] =
    React.useState("");
  const [counting, setCounting] =
    React.useState(false);
  const [submitting, setSubmitting] =
    React.useState(false);
  const [cancellingJobId, setCancellingJobId] =
    React.useState("");
  const defaultsAppliedRef = React.useRef(false);

  React.useEffect(() => {
    try {
      const saved =
        localStorage.getItem(
          "print_last_job"
        );

      if (saved) {
        setJob(JSON.parse(saved));
      }

      getDeviceToken();
    } catch {}
  }, []);

  React.useEffect(() => {
    const load = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const deviceToken =
          getDeviceToken();

        const url = deviceToken
          ? `/api/jobs?device_token=${encodeURIComponent(
              deviceToken
            )}`
          : "/api/jobs";

        const r = await fetch(url, {
          cache: "no-store",
        });

        const d = await r.json();

        const allJobs =
          Array.isArray(d.jobs)
            ? d.jobs
            : [];

        const activeStatuses = [
          "queued",
          "claimed",
          "printing",
        ];

        const historyStatuses = [
          "completed",
          "cancelled",
          "failed",
        ];

        const active = allJobs.filter(
          (item: any) =>
            activeStatuses.includes(
              String(item.status)
            )
        );

        const terminal = allJobs.filter(
          (item: any) =>
            historyStatuses.includes(
              String(item.status)
            )
        );

        setQueue(active);
        setHistory(terminal);
        setSettings(d);

        if (!defaultsAppliedRef.current) {
          defaultsAppliedRef.current = true;
          const standsList = Array.isArray(d.stands) ? d.stands : [];
          const picked =
            standsList.find((st: any) => st.accepting) ||
            standsList.find((st: any) => st.standActive) ||
            standsList[0] ||
            null;
          if (picked?.id) {
            setSelectedStandId(String(picked.id));
          }
          const initPaper = picked?.defaultPaper || d.defaultPaper;
          const initMedia = picked?.defaultMedia || d.defaultMedia;
          if (initPaper && ["A4", "F4"].includes(String(initPaper))) {
            setSize(String(initPaper));
          }
          if (
            initMedia &&
            ["hvs", "matte", "premium_glossy", "photo_glossy"].includes(
              String(initMedia)
            )
          ) {
            setMedia(String(initMedia));
          }
          const initPay = picked?.payment || d.payment;
          if (initPay) {
            if (initPay.cod?.enabled) setPaymentMethod("cod");
            else if (initPay.qris?.enabled) setPaymentMethod("qris");
            else if (initPay.bank?.enabled) setPaymentMethod("bank");
          }
        }

        if (job?.id) {
          const latest = allJobs.find(
            (item: any) =>
              String(item.id) ===
              String(job.id)
          );

          if (latest) {
            setJob((prev: any) => {
              const next = {
                ...prev,
                ...latest,
              };

              try {
                localStorage.setItem(
                  "print_last_job",
                  JSON.stringify(next)
                );
              } catch {}

              return next;
            });
          }
        }
      } catch {}
    };

    load();

    const t = setInterval(
      load,
      4000
    );

    return () =>
      clearInterval(t);
  }, [job?.id]);

React.useEffect(() => {
  let cancelled = false;

  const loadUnread = async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    if (!history.length) {
      if (!cancelled) {
        setUnread({});
      }
      return;
    }

    await Promise.all(
      history.map(async (item: any) => {
const id = String(item.id);
const token =
  getChatToken(id) ||
  String(item.chat_token || "");
const deviceToken =
  getDeviceToken();

if (!token || !deviceToken) return;

try {
  localStorage.setItem(
    "print_chat_" + id,
    token
  );
} catch {}
        try {
          const r = await fetch(
            `/api/chat?job=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}&device_token=${encodeURIComponent(deviceToken)}&unread=1`,
            {
              cache: "no-store",
            }
          );

          if (!r.ok) return;

          const d = await r.json();
          const count = Number(d.unread || 0);

          if (!cancelled) {
            setUnread((prev) => ({
              ...prev,
              [id]: count,
            }));
          }
        } catch {}
      })
    );
  };

  loadUnread();

  const t = setInterval(loadUnread, 5000);

  return () => {
    cancelled = true;
    clearInterval(t);
  };
}, [history]);  React.useEffect(() => {
    if (!job?.id) return;

const sync = async () => {
  if (typeof document !== "undefined" && document.hidden) return;
  try {
    const deviceToken = getDeviceToken();

    const r = await fetch(
      "/api/jobs/" +
        encodeURIComponent(
          String(job.id)
        ) +
        "?device_token=" +
        encodeURIComponent(deviceToken),
      {
        cache: "no-store",
      }
    );

    if (!r.ok) {
      if (
        r.status === 404 ||
        r.status === 410
      ) {
        localStorage.removeItem(
          "print_last_job"
        );

        setJob(null);
      }

      return;
    }

    const d = await r.json();

    setJob((prev: any) => {
      const next = {
        ...prev,
        ...d,
      };

      localStorage.setItem(
        "print_last_job",
        JSON.stringify(next)
      );

      return next;
    });
  } catch {}
};
    sync();

    const t = setInterval(
      sync,
      4000
    );

    return () =>
      clearInterval(t);
  }, [job?.id]);

  async function uploadToSignedStorage(f: File, deviceToken: string) {
    const prep = await fetch("/api/jobs/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        file_name: f.name,
        file_size: f.size,
        file_type: f.type || "application/octet-stream",
        consumer_device_token: deviceToken,
      }),
    });

    const prepData = await prep.json().catch(() => ({}));
    if (!prep.ok || !prepData.signed_url) {
      throw new Error(prepData.error || "Gagal menyiapkan unggah file.");
    }

    const putRes = await fetch(prepData.signed_url, {
      method: "PUT",
      headers: {
        "Content-Type": f.type || "application/octet-stream",
      },
      body: f,
    });

    if (!putRes.ok) {
      throw new Error("File gagal diunggah ke penyimpanan.");
    }

    return {
      job_id: String(prepData.job_id),
      filename: String(prepData.filename),
      ext: String(prepData.ext),
      storage_path: String(prepData.storage_path),
    };
  }

  async function normalizeFileForUpload(f: File): Promise<File> {
    const ext = "." + (f.name.split(".").pop() || "").toLowerCase();
    if (ext !== ".webp" && f.type !== "image/webp") {
      return f;
    }
    try {
      const bitmap = await createImageBitmap(f);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return f;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close?.();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (!blob) return f;
      const newName = f.name.replace(/\.webp$/i, "") + ".png";
      return new File([blob], newName, { type: "image/png", lastModified: f.lastModified });
    } catch {
      return f;
    }
  }

  async function choose(
    f: File | null
  ) {
    setFile(f);
    setDetected(null);

    if (!f) return;

    const fileKey = `${f.name}-${f.lastModified}-${f.size}`;
    setCounting(true);

    try {
      let r: Response;

      // File > 4 MB diunggah langsung ke Supabase via Signed URL agar lolos batas 4.5 MB Vercel
      if (f.size > 4 * 1024 * 1024) {
        const deviceToken = getDeviceToken();
        const uploaded = await uploadToSignedStorage(f, deviceToken);
        setUploadedFiles((prev) => ({ ...prev, [fileKey]: uploaded }));

        r = await fetch("/api/jobs/page-count", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storage_path: uploaded.storage_path,
            ext: uploaded.ext,
          }),
        });
      } else {
        const x = new FormData();
        x.append("file", f);
        r = await fetch("/api/jobs/page-count", {
          method: "POST",
          body: x,
        });
      }

      const d = await r.json().catch(() => ({}));

      if (r.ok) {
        const detectedPages = Math.max(1, Number(d.detected_pages) || 1);
        setFilePageCounts((prev) => ({ ...prev, [fileKey]: detectedPages }));
        setDetected(detectedPages);
      } else {
        setMessage(
          d.error ||
            "Gagal menghitung halaman."
        );
      }
    } catch (err: any) {
      setMessage(
        err?.message || "Gagal menghitung halaman."
      );
    } finally {
      setCounting(false);
    }
  }

  const selectedPagesFor = (docPages: number) => {
    if (pages.trim().toLowerCase() === "all" || !pages.trim()) {
      return docPages;
    }
    const parsed = pages.split(",").reduce((n, p) => {
      const x = p.trim();
      const r = x.match(/^(\d+)\s*-\s*(\d+)$/);
      if (/^\d+$/.test(x)) return n + 1;
      return r && +r[2] >= +r[1] ? n + +r[2] - +r[1] + 1 : n;
    }, 0);
    return parsed > 0 ? Math.min(parsed, docPages) : docPages;
  };

  const count =
    files.length === 0
      ? 0
      : files.reduce((sum, f) => {
          const key = `${f.name}-${f.lastModified}-${f.size}`;
          const docPages = filePageCounts[key];
          if (!docPages) return sum;
          return sum + selectedPagesFor(docPages);
        }, 0);

  const unit =
    media === "hvs"
      ? color === "color"
        ? settings.prices?.color ?? 1000
        : settings.prices?.hvs ?? 500
      : media === "matte"
      ? settings.prices?.matte ?? settings.prices?.other ?? 1000
      : settings.prices?.other ?? 1000;

  const standsList: any[] = Array.isArray(settings.stands) ? settings.stands : [];
  const selectedStand =
    standsList.find((st) => String(st.id) === String(selectedStandId)) ||
    standsList[0] ||
    null;
  const activePayment = selectedStand?.payment || settings.payment || null;
  const allowedMedia: string[] =
    Array.isArray(selectedStand?.supportedMedia) && selectedStand.supportedMedia.length > 0
      ? selectedStand.supportedMedia
      : ["hvs", "matte", "premium_glossy", "photo_glossy"];
  const allowedPapers: string[] =
    Array.isArray(selectedStand?.supportedPapers) && selectedStand.supportedPapers.length > 0
      ? selectedStand.supportedPapers
      : ["A4", "F4", "custom"];

  function handleSelectStand(newId: string) {
    setSelectedStandId(newId);
    const st = standsList.find((x) => String(x.id) === newId);
    if (!st) return;
    const stMedia = Array.isArray(st.supportedMedia) && st.supportedMedia.length > 0
      ? st.supportedMedia
      : ["hvs", "matte", "premium_glossy", "photo_glossy"];
    const stPapers = Array.isArray(st.supportedPapers) && st.supportedPapers.length > 0
      ? st.supportedPapers
      : ["A4", "F4", "custom"];
    if (!stMedia.includes(media)) {
      setMedia(stMedia.includes(st.defaultMedia) ? st.defaultMedia : stMedia[0]);
    }
    if (!stPapers.includes(size)) {
      setSize(stPapers.includes(st.defaultPaper) ? st.defaultPaper : stPapers[0]);
    }
    const p = st.payment;
    if (p) {
      if (paymentMethod === "cod" && !p.cod?.enabled) {
        if (p.qris?.enabled) setPaymentMethod("qris");
        else if (p.bank?.enabled) setPaymentMethod("bank");
      } else if (paymentMethod === "bank" && !p.bank?.enabled) {
        if (p.cod?.enabled) setPaymentMethod("cod");
        else if (p.qris?.enabled) setPaymentMethod("qris");
      } else if (paymentMethod === "qris" && !p.qris?.enabled) {
        if (p.cod?.enabled) setPaymentMethod("cod");
        else if (p.bank?.enabled) setPaymentMethod("bank");
      }
    }
  }

  function standConsumerStatus(st: any): { label: string; tone: "green" | "amber" | "red" } {
    const isOpen = st?.standOpen !== false;
    const isPrinterOn = st?.standActive !== false;

    if (isOpen && isPrinterOn) {
      if (st?.accepting) {
        return { label: "Siap Cetak", tone: "green" };
      }
      return { label: "Stand Offline", tone: "amber" };
    }
    if (!isOpen && !isPrinterOn) {
      return { label: "Tutup", tone: "red" };
    }
    // (Buka + Printer OFF) atau (Tutup + Printer ON)
    return { label: "Dijeda Sementara", tone: "amber" };
  }

  const total =
    (unit +
      (laminating
        ? 5000
        : 0)) *
    count *
    copies;

  async function cancelOwnJob(id: string) {
    if (cancellingJobId) return;
    if (!confirm("Batalkan pesanan cetak ini? Dokumen yang dibatalkan tidak akan dicetak.")) {
      return;
    }
    const deviceToken = getDeviceToken();
    if (!deviceToken) {
      setMessage("Identitas perangkat tidak ditemukan.");
      return;
    }
    setCancellingJobId(id);
    setMessage("");
    try {
      const r = await fetch(`/api/jobs/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-device-token": deviceToken,
        },
        body: JSON.stringify({ device_token: deviceToken }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMessage(d.error || "Gagal membatalkan pesanan.");
        return;
      }
      setJob(d);
      try {
        localStorage.setItem("print_last_job", JSON.stringify(d));
      } catch {}
      setMessage("Pesanan berhasil dibatalkan.");
    } catch {
      setMessage("Gagal menghubungi server untuk membatalkan pesanan.");
    } finally {
      setCancellingJobId("");
    }
  }

  async function submit(
    e: React.FormEvent
  ) {
    e.preventDefault();

    if (submitting) return;
    setMessage("");

    if (files.length === 0) {
      setMessage(
        "Pilih dokumen terlebih dahulu."
      );
      return;
    }

    if (!name.trim()) {
      setMessage(
        "Nama pengirim wajib diisi."
      );
      return;
    }

    if (
      size === "custom" &&
      !note.trim()
    ) {
      setMessage(
        "Untuk Custom, jelaskan ukuran pada catatan."
      );
      return;
    }

    const deviceToken =
      getDeviceToken();

    if (!deviceToken) {
      setMessage(
        "Identitas perangkat tidak ditemukan. Silakan muat ulang halaman."
      );
      return;
    }

    const jobs: any[] = [];

    for (const currentFile of files) {
      const fileKey =
        currentFile.name +
        "-" +
        currentFile.lastModified +
        "-" +
        currentFile.size;

      const currentDetected =
        filePageCounts[fileKey];

      if (!currentDetected) {
        setMessage(
          "Tunggu jumlah halaman semua dokumen selesai dihitung."
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      for (const currentFile of files) {
        const fileKey =
          currentFile.name +
          "-" +
          currentFile.lastModified +
          "-" +
          currentFile.size;

        const uploaded =
          uploadedFiles[fileKey] ||
          (await uploadToSignedStorage(currentFile, deviceToken));

        const r = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            job_id: uploaded.job_id,
            storage_path: uploaded.storage_path,
            filename: uploaded.filename,
            ext: uploaded.ext,
            original_name: currentFile.name,
            consumer_device_token: deviceToken,
            sender_name: name.trim(),
            sender_phone: phone.trim(),
            copies,
            color,
            size,
            orientation,
            media,
            laminating,
            pages,
            note,
            payment_method: paymentMethod,
            target_agent_id: selectedStand?.id || "",
            native_settings: true,
          }),
        });

        const d = await r.json().catch(() => ({}));

        if (!r.ok) {
          setMessage(
            d.error ||
              "Gagal mengirim antrean."
          );
          return;
        }

        jobs.push(d);

        localStorage.setItem(
          "print_last_job",
          JSON.stringify(d)
        );

        if (
          d.id &&
          d.chat_token
        ) {
          localStorage.setItem(
            "print_chat_" +
              String(d.id),
            String(
              d.chat_token
            )
          );
        }

        setUnread((prev) => ({
          ...prev,
          [String(d.id)]: 0,
        }));
      }

      const lastJob =
        jobs[jobs.length - 1];

      if (lastJob) {
        setJob(lastJob);
      }

      setFiles([]);
      setFile(null);
      setDetected(null);
      setFilePageCounts({});
      setUploadedFiles({});
      setNote("");
      setMessage(
        `${jobs.length} dokumen berhasil masuk ke antrean.`
      );
    } catch (err: any) {
      setMessage(
        err?.message || "Gagal mengirim antrean. Periksa koneksi server."
      );
    } finally {
      setSubmitting(false);
    }
  }
  if (settings.maintenance) {
    return (
      <section
        id="cetak"
        className="relative scroll-mt-20 py-24 md:py-32"
      >
        <div className="absolute inset-0 mesh-gradient opacity-40 pointer-events-none" />

        <div className="relative mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{
              opacity: 0,
              y: 20,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.55,
            }}
            className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm md:p-12"
          >
            <motion.div
              initial={{
                scale: 0.85,
                opacity: 0,
              }}
              animate={{
                scale: 1,
                opacity: 1,
              }}
              transition={{
                duration: 0.5,
                delay: 0.15,
              }}
              className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-deep)]"
            >
              <Wand2 className="h-7 w-7" />
            </motion.div>

            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--brand)]" />
              Maintenance
            </div>

            <h2 className="mt-4 text-3xl font-semibold tracking-tight md:text-4xl">
              Layanan sedang diperbarui
            </h2>

            <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-muted-foreground md:text-base">
              Fitur pencetakan sementara tidak dapat digunakan karena sistem
              sedang dalam pemeliharaan. Silakan kembali beberapa saat lagi.
            </p>

            {settings.announcement && (
              <motion.div
                initial={{
                  opacity: 0,
                  y: 10,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                }}
                transition={{
                  duration: 0.45,
                  delay: 0.3,
                }}
                className="mt-8 rounded-2xl border border-[var(--brand)]/20 bg-[var(--brand-soft)]/60 p-4 text-left"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-deep)]">
                  Pengumuman
                </div>

                <p className="mt-2 text-sm leading-6 text-foreground/80">
                  {settings.announcement}
                </p>
              </motion.div>
            )}

            <motion.a
              href="/queue"
              whileHover={{
                y: -2,
              }}
              whileTap={{
                scale: 0.98,
              }}
              className="mt-8 inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-lg transition-opacity hover:opacity-90"
            >
              Lihat antrean cetak
            </motion.a>
          </motion.div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="cetak"
      className="relative scroll-mt-20 py-20 md:py-28"
    >
      <div className="absolute inset-0 mesh-gradient opacity-30 pointer-events-none" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{
            opacity: 0,
            y: 16,
          }}
          whileInView={{
            opacity: 1,
            y: 0,
          }}
          viewport={{
            once: true,
          }}
          className="max-w-2xl mb-10 md:mb-14"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/70 backdrop-blur px-3 py-1 text-xs font-medium text-muted-foreground mb-4">
            <Wand2 className="h-3 w-3 text-[var(--brand-deep)]" />
            Print Studio
          </div>

          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-balance">
            Upload & atur cetakan
            <br />
            <em className="font-display italic text-[var(--brand-deep)] font-normal">
              dalam satu layar.
            </em>
          </h2>

          <p className="mt-4 text-base md:text-lg text-muted-foreground text-pretty">
            Tarik dokumen Anda, pilih opsi cetak, dan lihat harga update real-time. Tidak perlu login, tidak perlu antri.
          </p>
        </motion.div>

        {settings.announcement && (
          <motion.div
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.45,
              delay: 0.1,
            }}
            className="mb-6 rounded-2xl border border-[var(--brand)]/20 bg-[var(--brand-soft)]/60 p-4 md:p-5"
          >
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-background/80 border border-[var(--brand)]/20">
                <Megaphone className="h-4 w-4 text-[var(--brand-deep)]" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-deep)]">
                    Pengumuman
                  </span>

                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand)] animate-pulse" />
                </div>

                <p className="mt-1.5 text-sm leading-6 text-foreground/80">
                  {settings.announcement}
                </p>
              </div>
            </div>
          </motion.div>
        )}

        <motion.a
          href="/queue"
          whileHover={{
            y: -2,
          }}
          whileTap={{
            scale: 0.98,
          }}
          className="mb-8 flex items-center justify-between rounded-2xl border border-border bg-card p-4 md:p-5 shadow-sm transition-shadow hover:shadow-md"
        >
          <div>
            <div className="text-sm font-semibold">
              Cek antrean cetak
            </div>

            <div className="mt-1 text-xs text-muted-foreground">
              Lihat status dan urutan dokumen yang sedang diproses.
            </div>
          </div>

          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground text-lg">
            →
          </span>
        </motion.a>

        <div className="grid lg:grid-cols-12 gap-6 lg:gap-8">
          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={submit}
              className="space-y-6"
            >
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="grid place-items-center h-7 w-7 rounded-lg bg-primary text-primary-foreground">
                    <span className="text-xs font-bold">
                      1
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold">
                    Upload Dokumen
                  </h3>
                </div>

                <label className="block rounded-2xl border-2 border-dashed border-border bg-card/60 p-8 text-center cursor-pointer hover:border-[var(--brand)] transition">
                  <Upload className="mx-auto h-8 w-8 text-muted-foreground" />

                  <div className="mt-3 text-sm font-medium">
                    Tarik file atau klik untuk upload
                  </div>

                  <div className="mt-2 text-xs text-muted-foreground">
                    PDF, Word, Excel, PowerPoint, JPG, PNG, WebP, TXT — maks.
                    50MB
                  </div>

                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                    multiple
                    onChange={async (e) => {
                      const rawFiles = Array.from(e.target.files || []);
                      e.target.value = "";
                      if (!rawFiles.length) return;
                      const normalized = await Promise.all(
                        rawFiles.map((f) => normalizeFileForUpload(f))
                      );
                      setFiles((prev) => [...prev, ...normalized]);
                      normalized.forEach((f) => choose(f));
                    }}
                  />

                  {files.length > 0 && (
                    <div className="mt-4 space-y-2 text-left">
                      {files.map((f, index) => {
                        const fKey = `${f.name}-${f.lastModified}-${f.size}`;
                        const isSelected = file === f || (!file && index === files.length - 1);
                        return (
                          <div
                            key={`${f.name}-${f.lastModified}-${index}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setFile(f);
                            }}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-3 text-sm transition cursor-pointer ${
                              isSelected
                                ? "border-[var(--brand)] bg-[var(--brand-soft)]/40"
                                : "border-border bg-background hover:bg-muted/40"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">{f.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {filePageCounts[fKey]
                                  ? `${filePageCounts[fKey]} halaman`
                                  : "Menghitung halaman..."}
                                {files.length > 1 && isSelected ? " · Sedang dipreview" : ""}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const remaining = files.filter((_, i) => i !== index);
                                setFiles(remaining);
                                if (file === f) {
                                  setFile(remaining[remaining.length - 1] || null);
                                  setDetected(null);
                                }
                              }}
                              className="shrink-0 grid h-9 w-9 place-items-center rounded-xl border border-border bg-background text-muted-foreground transition hover:bg-muted hover:text-foreground"
                              aria-label={`Hapus ${f.name}`}
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </label>

                {files.length > 0 && (() => {
                  const previewTarget = file || files[files.length - 1] || null;
                  const pKey = previewTarget
                    ? `${previewTarget.name}-${previewTarget.lastModified}-${previewTarget.size}`
                    : "";
                  return (
                    <FilePreview
                      file={previewTarget}
                      color={color}
                      orientation={orientation}
                      size={size}
                      pagesCount={pKey ? filePageCounts[pKey] : undefined}
                    />
                  );
                })()}
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 md:p-6">
                <div className="flex items-center gap-2 mb-5">
                  <div className="grid place-items-center h-7 w-7 rounded-lg bg-primary text-primary-foreground">
                    <span className="text-xs font-bold">
                      2
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold">
                    Atur Opsi Cetak
                  </h3>
                </div>

                {standsList.length > 0 && (
                  <div className="mb-4 rounded-xl border border-border bg-background/70 p-3.5">
                    <label className="block text-sm font-medium">
                      Stand Tujuan Cetak
                      <select
                        value={selectedStand?.id || ""}
                        onChange={(e) => handleSelectStand(e.target.value)}
                        className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                      >
                        {standsList.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                            {st.printer_name ? ` (${st.printer_name})` : ""} —{" "}
                            {standConsumerStatus(st).label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {selectedStand && (() => {
                      const stStatus = standConsumerStatus(selectedStand);
                      const pillClass =
                        stStatus.tone === "green"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : stStatus.tone === "red"
                          ? "bg-destructive/15 text-destructive"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400";
                      return (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${pillClass}`}
                          >
                            {stStatus.label}
                          </span>
                          <span>
                            Media, ukuran, dan metode pembayaran di bawah otomatis mengikuti stand ini.
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="text-sm font-medium">
                    Nama Pengirim

                    <input
                      required
                      value={name}
                      onChange={(e) =>
                        setName(
                          e.target.value
                        )
                      }
                      className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                      placeholder="Nama untuk pengambilan"
                    />
                  </label>

                  <label className="text-sm font-medium">
                    Nomor HP{" "}
                    <span className="text-muted-foreground font-normal">
                      (opsional)
                    </span>

                    <input
                      value={phone}
                      onChange={(e) =>
                        setPhone(
                          e.target.value
                        )
                      }
                      className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                      placeholder="08123456789"
                      inputMode="tel"
                    />
                  </label>

                  <label className="text-sm font-medium">
                    Media

                    <select
                      value={media}
                      onChange={(e) =>
                        setMedia(
                          e.target.value
                        )
                      }
                      className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                    >
                      {allowedMedia.includes("hvs") && (
                        <option value="hvs">
                          Plain Paper (HVS)
                        </option>
                      )}

                      {allowedMedia.includes("matte") && (
                        <option value="matte">
                          Matte Paper
                        </option>
                      )}

                      {allowedMedia.includes("premium_glossy") && (
                        <option value="premium_glossy">
                          Premium Glossy
                        </option>
                      )}

                      {allowedMedia.includes("photo_glossy") && (
                        <option value="photo_glossy">
                          Photo Paper Glossy
                        </option>
                      )}
                    </select>
                  </label>

                  <label className="text-sm font-medium">
                    Ukuran

                    <select
                      value={size}
                      onChange={(e) =>
                        setSize(
                          e.target.value
                        )
                      }
                      className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                    >
                      {allowedPapers.includes("A4") && (
                        <option value="A4">
                          A4
                        </option>
                      )}

                      {allowedPapers.includes("F4") && (
                        <option value="F4">
                          F4
                        </option>
                      )}

                      {allowedPapers.includes("custom") && (
                        <option value="custom">
                          Custom
                        </option>
                      )}
                    </select>
                  </label>

                  <label className="text-sm font-medium">
                    Orientasi

                    <select
                      value={
                        orientation
                      }
                      onChange={(e) =>
                        setOrientation(
                          e.target.value
                        )
                      }
                      className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                    >
                      <option value="portrait">
                        Portrait (Tegak)
                      </option>

                      <option value="landscape">
                        Landscape (Mendatar)
                      </option>
                    </select>
                  </label>

                  <label className="text-sm font-medium">
                    Warna

                    <select
                      value={color}
                      onChange={(e) =>
                        setColor(
                          e.target.value
                        )
                      }
                      className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                    >
                      <option value="bw">
                        Hitam Putih
                      </option>

                      <option value="color">
                        Warna
                      </option>
                    </select>
                  </label>
                </div>

                <label className="block mt-4 text-sm font-medium">
                  Halaman yang dicetak

                  <input
                    value={pages}
                    onChange={(e) =>
                      setPages(
                        e.target.value
                      )
                    }
                    className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                    placeholder="all atau contoh: 1-3,5,8"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                  <label className="text-sm font-medium">
                    Jumlah Copy

                    <div className="mt-2 flex items-center gap-3">
                      <button
                        type="button"
                        className="h-10 w-10 rounded-lg border"
                        onClick={() =>
                          setCopies(
                            Math.max(
                              1,
                              copies - 1
                            )
                          )
                        }
                      >
                        −
                      </button>

                      <strong>
                        {copies}
                      </strong>

                      <button
                        type="button"
                        className="h-10 w-10 rounded-lg border"
                        onClick={() =>
                          setCopies(
                            copies + 1
                          )
                        }
                      >
                        +
                      </button>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={
                        laminating
                      }
                      onChange={(e) =>
                        setLaminating(
                          e.target.checked
                        )
                      }
                    />

                    Laminating — Rp 5.000 / lembar
                  </label>
                </div>

                <label className="block mt-4 text-sm font-medium">
                  Note / Catatan

                  <textarea
                    value={note}
                    onChange={(e) =>
                      setNote(
                        e.target.value
                      )
                    }
                    className="mt-2 min-h-24 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
                    placeholder="Contoh: tolong staples 2 lembar..."
                  />
                </label>

                {(activePayment?.cod?.enabled ||
                  activePayment?.bank?.enabled ||
                  activePayment?.qris?.enabled) && (
                  <div className="mt-5 rounded-xl border border-border bg-background/70 p-4">
                    <div className="text-sm font-semibold mb-3">
                      Metode Pembayaran{selectedStand?.name ? ` · ${selectedStand.name}` : ""}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {activePayment?.cod?.enabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("cod")}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                            paymentMethod === "cod"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:bg-muted"
                          }`}
                        >
                          COD / Tunai
                        </button>
                      )}
                      {activePayment?.bank?.enabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("bank")}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                            paymentMethod === "bank"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:bg-muted"
                          }`}
                        >
                          Transfer Bank
                        </button>
                      )}
                      {activePayment?.qris?.enabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("qris")}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                            paymentMethod === "qris"
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:bg-muted"
                          }`}
                        >
                          QRIS
                        </button>
                      )}
                    </div>

                    {paymentMethod === "cod" && activePayment?.cod?.enabled && (
                      <p className="mt-3 text-xs text-muted-foreground">
                        {activePayment.cod.note || "Bayar tunai saat mengambil hasil cetak."}
                      </p>
                    )}

                    {paymentMethod === "bank" && activePayment?.bank?.enabled && (
                      <div className="mt-3 rounded-lg border border-border bg-card p-3 text-xs space-y-1">
                        <div>
                          Bank: <b>{activePayment.bank.bankName || "-"}</b>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            No. Rekening:{" "}
                            <b className="font-mono">{activePayment.bank.accountNumber || "-"}</b>
                          </span>
                          {activePayment.bank.accountNumber && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(activePayment.bank.accountNumber);
                                setCopiedRek(true);
                                setTimeout(() => setCopiedRek(false), 1800);
                              }}
                              className="rounded border border-border px-2 py-0.5 text-[11px] hover:bg-muted"
                            >
                              {copiedRek ? "Tersalin!" : "Salin"}
                            </button>
                          )}
                        </div>
                        <div>
                          Atas Nama: <b>{activePayment.bank.accountHolder || "-"}</b>
                        </div>
                      </div>
                    )}

                    {paymentMethod === "qris" && activePayment?.qris?.enabled && (
                      <div className="mt-3 text-center space-y-2">
                        {activePayment.qris.imageUrl ? (
                          <img
                            src={activePayment.qris.imageUrl}
                            alt="QRIS Pembayaran"
                            className="mx-auto max-h-64 rounded-xl border border-border bg-white p-2 object-contain"
                          />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Gambar QRIS belum diunggah oleh stand.
                          </p>
                        )}
                        {activePayment.qris.note && (
                          <p className="text-xs text-muted-foreground">
                            {activePayment.qris.note}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || counting}
                className="w-full rounded-xl bg-primary text-primary-foreground h-12 font-medium shadow-lg disabled:opacity-60"
              >
                {submitting ? "MENGIRIM..." : "KIRIM KE ANTREAN"}
              </button>

              {message && (
                <div className="rounded-xl border border-border bg-card p-4 text-sm">
                  {message}
                </div>
              )}
            </form>
          </div>

          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-24 space-y-4">
              <div className="rounded-2xl border border-border bg-card p-5 md:p-6">
                <div className="flex items-center gap-2 mb-5">
                  <div className="grid place-items-center h-7 w-7 rounded-lg bg-primary text-primary-foreground">
                    <span className="text-xs font-bold">
                      3
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold">
                    Ringkasan Harga
                  </h3>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Halaman
                    </span>

                    <b>
                      {count}
                    </b>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Copy
                    </span>

                    <b>
                      {copies}
                    </b>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Harga / lembar
                    </span>

                    <b>
                      {money(unit)}
                    </b>
                  </div>

                  {laminating && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Laminating
                      </span>

                      <b>
                        Rp 5.000
                      </b>
                    </div>
                  )}

                  <div className="border-t border-border pt-4 flex justify-between text-base">
                    <span>
                      Total
                    </span>

                    <strong>
                      {money(total)}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  💡 Harga dihitung langsung dari tarif admin dan jumlah halaman yang dipilih.
                </p>
              </div>

              {job &&
                [
                  "queued",
                  "claimed",
                  "printing",
                ].includes(
                  String(
                    job.status
                  )
                ) && (
                  <div className="rounded-2xl border border-border bg-card p-5">
                    <div className="text-xs text-muted-foreground">
                      NAMA PENGIRIM
                    </div>

                    <div className="text-lg font-semibold mt-1">
                      {
                        job.sender_name
                      }
                    </div>

                    <div className="mt-3 text-sm">
                      Status:{" "}
                      <b>
                        {
                          statusLabel(
                            String(
                              job.status
                            )
                          )
                        }
                      </b>
                    </div>

                    <div className="mt-1 text-sm">
                      ID internal:{" "}
                      <span className="font-mono">
                        {job.id}
                      </span>
                    </div>

                    <a
                      href="/queue"
                      className="mt-4 block text-sm font-medium text-[var(--brand-deep)]"
                    >
                      Lihat antrean →
                    </a>

                    {job.chat_token && (
                      <a
                        href={
                          "/chat?job=" +
                          encodeURIComponent(
                            String(
                              job.id
                            )
                          )
                        }
                        className="mt-3 block text-sm font-medium text-[var(--brand-deep)]"
                      >
                        Chat dengan Admin →
                      </a>
                    )}

                    {["queued", "claimed"].includes(String(job.status)) && (
                      <button
                        type="button"
                        disabled={cancellingJobId === String(job.id)}
                        onClick={() => cancelOwnJob(String(job.id))}
                        className="mt-4 w-full rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-xs font-semibold text-destructive transition hover:bg-destructive/20 disabled:opacity-60"
                      >
                        {cancellingJobId === String(job.id)
                          ? "Membatalkan..."
                          : "Batalkan Pesanan"}
                      </button>
                    )}
                  </div>
                )}

              {history.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="grid place-items-center h-7 w-7 rounded-lg bg-primary text-primary-foreground">
                        <FileStack className="h-4 w-4" />
                      </div>

                      <h3 className="text-sm font-semibold">
                        Riwayat Cetak
                      </h3>

                      {Object.values(
                        unread
                      ).reduce(
                        (
                          sum,
                          value
                        ) =>
                          sum +
                          Number(
                            value || 0
                          ),
                        0
                      ) > 0 && (
                        <span
                          style={{
                            display:
                              "inline-flex",
                            alignItems:
                              "center",
                            justifyContent:
                              "center",
                            minWidth: 20,
                            height: 20,
                            padding:
                              "0 6px",
                            borderRadius:
                              999,
                            background:
                              "var(--primary)",
                            color:
                              "white",
                            fontSize: 10,
                            fontWeight: 800,
                          }}
                        >
                          {Object.values(
                            unread
                          ).reduce(
                            (
                              sum,
                              value
                            ) =>
                              sum +
                              Number(
                                value ||
                                  0
                              ),
                            0
                          )}
                        </span>
                      )}
                    </div>

                    <span className="text-xs text-muted-foreground">
                      48 jam
                    </span>
                  </div>

                  <div className="space-y-3">
                    {history.map(
                      (item: any) => {
                        const itemUnread =
                          Number(
                            unread[
                              String(
                                item.id
                              )
                            ] || 0
                          );

                        return (
                          <div
                            key={String(
                              item.id
                            )}
                            className="rounded-xl border border-border bg-muted/20 p-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold">
                                  {item.original_name ||
                                    item.filename ||
                                    "Dokumen"}
                                </div>

                                <div className="mt-1 text-xs text-muted-foreground">
                                  {item.sender_name ||
                                    "Tanpa nama"}
                                </div>
                              </div>

                              <span className="shrink-0 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium">
                                {statusLabel(
                                  String(
                                    item.status
                                  )
                                )}
                              </span>
                            </div>

                            <div className="mt-3 text-xs text-muted-foreground">
                              ID:{" "}
                              <span className="font-mono">
                                {item.id}
                              </span>
                            </div>

                            {item.chat_token && (
                              <a
                                href={
                                  "/chat?job=" +
                                  encodeURIComponent(
                                    String(
                                      item.id
                                    )
                                  )
                                }
                                className="mt-3 inline-flex items-center text-sm font-medium text-[var(--brand-deep)]"
                              >
                                Chat dengan Admin

                                {itemUnread >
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
                                      padding:
                                        "0 5px",
                                      borderRadius:
                                        999,
                                      background:
                                        "var(--primary)",
                                      color:
                                        "white",
                                      fontSize: 10,
                                      fontWeight: 800,
                                      lineHeight: 1,
                                    }}
                                  >
                                    {itemUnread}
                                  </span>
                                )}

                                {" →"}
                              </a>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default PrintStudio;







