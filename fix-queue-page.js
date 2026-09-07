const fs = require("fs");

const p = "app/queue/page.tsx";

const content = `"use client";

import { useEffect, useState } from "react";

type Job = {
  id: string | number;
  original_name: string;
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
    <main className="container">
      <section className="card wide-card">
        <header className="topbar">
          <div>
            <div className="brand">PRINT STAND</div>
            <h1>Antrean Cetak</h1>
            <p className="description">
              Lihat antrean cetak yang sedang berjalan.
            </p>
          </div>

          <a href="/" className="admin-link">
            Kembali
          </a>
        </header>

        <div className="queue-page">
          <div className="section-title">
            Antrean saat ini
          </div>

          {loading ? (
            <p className="description">
              Memuat antrean...
            </p>
          ) : jobs.length === 0 ? (
            <div className="message">
              Tidak ada pesanan yang sedang diproses.
            </div>
          ) : (
            <div className="queue-list">
              {jobs.map((job, index) => {
                const peopleBefore = index;

                return (
                  <div className="queue-item" key={job.id}>
                    <div className="queue-number">
                      <small>POSISI</small>
                      <strong>#{index + 1}</strong>
                    </div>

                    <div className="queue-detail">
                      <strong>{job.original_name}</strong>

                      <small>
                        {job.copies || 1} copy ú{" "}
                        {job.total_sheets ||
                          job.detected_pages ||
                          1} lembar
                      </small>

                      <small>
                        {job.status === "queued"
                          ? peopleBefore > 0
                            ? peopleBefore +
                              " konsumen di depan"
                            : "Giliran berikutnya"
                          : job.status === "claimed"
                          ? "Sedang diproses"
                          : "Sedang dicetak"}
                      </small>
                    </div>

                    <span
                      className={\`status \${job.status}\`}
                    >
                      {statusLabel(job.status)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <a
            href="/"
            className="secondary queue-back"
          >
            KEMBALI KE HALAMAN CETAK
          </a>
        </div>
      </section>
    </main>
  );
}
`;

fs.writeFileSync(p, content, "utf8");

console.log("QUEUE PAGE FIXED OK");