"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Clock3,
  FileText,
  ListOrdered,
  RefreshCw,
} from "lucide-react";
import { ThemeToggle } from "@/components/site/theme-toggle";

type Job = {
  id: string | number;
  original_name: string;
  sender_name?: string;
  sender_phone?: string;
  status: "queued" | "claimed" | "printing";
  copies?: number;
  total_sheets?: number;
  detected_pages?: number;
  created_at: string;
};

function statusLabel(status: Job["status"]) {
  return {
    queued: "MENUNGGU",
    claimed: "DIPROSES",
    printing: "DICETAK",
  }[status];
}

export default function QueuePage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadQueue() {
    try {
      const response = await fetch("/api/jobs", {
        cache: "no-store",
      });

      const data = await response.json();

      const active = (data.jobs || [])
        .filter((job: Job) =>
          ["queued", "claimed", "printing"].includes(job.status)
        )
        .sort(
          (a: Job, b: Job) =>
            new Date(a.created_at).getTime() -
            new Date(b.created_at).getTime()
        );

      setJobs(active);
    } catch {
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQueue();

    const timer = setInterval(loadQueue, 3000);

    return () => clearInterval(timer);
  }, []);

  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">

        <motion.header
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mb-8 flex items-center justify-between gap-4"
        >
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
              <ListOrdered className="h-3.5 w-3.5 text-[var(--brand-deep)]" />
              Antrean
            </div>

            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
              Antrean Cetak
            </h1>

            <p className="mt-2 text-sm text-muted-foreground md:text-base">
              Lihat antrean cetak yang sedang berjalan secara real-time.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <motion.a
              href="/"
              whileHover={{ x: -3 }}
              whileTap={{ scale: 0.97 }}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-accent"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </motion.a>
          </div>
        </motion.header>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="rounded-2xl border border-border bg-card p-5 shadow-sm md:p-6"
        >
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold">
                Antrean saat ini
              </h2>

              <p className="mt-1 text-xs text-muted-foreground">
                Diperbarui otomatis setiap beberapa detik.
              </p>
            </div>

            <motion.div
              animate={{ rotate: loading ? 360 : 0 }}
              transition={{
                duration: 1,
                repeat: loading ? Infinity : 0,
                ease: "linear",
              }}
              className="text-muted-foreground"
            >
              <RefreshCw className="h-4 w-4" />
            </motion.div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.08 }}
                  className="h-24 animate-pulse rounded-xl border border-border bg-muted/30"
                />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl border border-dashed border-border bg-muted/20 px-5 py-10 text-center"
            >
              <Clock3 className="mx-auto h-8 w-8 text-muted-foreground" />

              <p className="mt-3 text-sm font-medium">
                Tidak ada pesanan yang sedang diproses.
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Antrean akan muncul di sini saat ada dokumen masuk.
              </p>
            </motion.div>
          ) : (
            <div className="space-y-3">
              <AnimatePresence mode="popLayout">
                {jobs.map((job, index) => {
                  const peopleBefore = index;

                  return (
                    <motion.div
                      key={job.id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ duration: 0.3 }}
                      className="group flex flex-col gap-4 rounded-xl border border-border bg-background p-4 transition-shadow hover:shadow-md sm:flex-row sm:items-center"
                    >
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                        <span className="text-sm font-semibold">
                          {index + 1}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium uppercase tracking-wider text-[var(--brand-deep)]">
                          {job.sender_name || "Konsumen"}
                        </div>

                        <div className="mt-1 flex items-center gap-2 text-sm font-medium">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate">
                            {job.original_name}
                          </span>
                        </div>

                        <div className="mt-1 text-xs text-muted-foreground">
                          {job.copies || 1} copy ·{" "}
                          {job.total_sheets ?? 1} lembar
                        </div>

                        <div className="mt-1 text-xs text-muted-foreground">
                          {job.status === "queued"
                            ? peopleBefore > 0
                              ? peopleBefore + " konsumen di depan"
                              : "Giliran berikutnya"
                            : job.status === "claimed"
                            ? "Sedang diproses"
                            : "Sedang dicetak"}
                        </div>
                      </div>

                      <span
                        className={`inline-flex w-fit rounded-full border px-3 py-1 text-xs font-semibold ${
                          job.status === "queued"
                            ? "border-border bg-muted text-muted-foreground"
                            : job.status === "claimed"
                            ? "border-[var(--brand)]/30 bg-[var(--brand-soft)] text-[var(--brand-deep)]"
                            : "border-primary bg-primary text-primary-foreground"
                        }`}
                      >
                        {statusLabel(job.status)}
                      </span>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </motion.section>

        <motion.a
          href="/"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-5 py-3 text-sm font-medium transition-shadow hover:shadow-md"
        >
          <ArrowLeft className="h-4 w-4" />
          KEMBALI KE HALAMAN CETAK
        </motion.a>

      </div>
    </main>
  );
}
