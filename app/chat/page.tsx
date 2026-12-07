"use client";

import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/site/theme-toggle";

function getDeviceToken() {
  try {
    let token =
      localStorage.getItem(
        "print_device_token"
      ) || "";

    if (!token) {
      token =
        crypto.randomUUID() +
        "-" +
        Math.random()
          .toString(36)
          .slice(2);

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

export default function ChatPage() {
  const [job, setJob] = useState("");
  const [token, setToken] = useState("");
  const [messages, setMessages] =
    useState<any[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] =
    useState(true);
  const [error, setError] = useState("");
  const [unread, setUnread] =
    useState(0);

  async function load(
    id: string,
    t: string,
    deviceToken: string
  ) {
    if (
      !id ||
      !t ||
      !deviceToken
    )
      return;

    try {
      const r = await fetch(
        `/api/chat?job=${encodeURIComponent(
          id
        )}&token=${encodeURIComponent(
          t
        )}&device_token=${encodeURIComponent(
          deviceToken
        )}`,
        {
          cache: "no-store",
        }
      );

      const d = await r.json();

      if (!r.ok) {
        setError(
          d.error ||
            "Chat tidak dapat diakses."
        );
        return;
      }

      setMessages(
        d.messages || []
      );

      setUnread(0);
    } catch {
      setError(
        "Gagal memuat chat."
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadUnread(
    id: string,
    t: string,
    deviceToken: string
  ) {
    if (
      !id ||
      !t ||
      !deviceToken
    )
      return;

    try {
      const r = await fetch(
        `/api/chat?job=${encodeURIComponent(
          id
        )}&token=${encodeURIComponent(
          t
        )}&device_token=${encodeURIComponent(
          deviceToken
        )}&unread=1`,
        {
          cache: "no-store",
        }
      );

      const d = await r.json();

      if (r.ok) {
        setUnread(
          Number(d.unread || 0)
        );
      }
    } catch {}
  }

  useEffect(() => {
    const id =
      new URLSearchParams(
        window.location.search
      ).get("job") || "";

    const t = id
      ? localStorage.getItem(
          "print_chat_" + id
        ) || ""
      : "";

    const deviceToken =
      getDeviceToken();

    setJob(id);
    setToken(t);

    if (
      !id ||
      !t ||
      !deviceToken
    ) {
      setError(
        "Chat ini hanya dapat dibuka dari perangkat yang mengirim pesanan."
      );
      setLoading(false);
      return;
    }

    load(
      id,
      t,
      deviceToken
    );

    const timer =
      setInterval(() => {
        load(
          id,
          t,
          deviceToken
        );
      }, 3000);

    return () =>
      clearInterval(timer);
  }, []);

  async function send() {
    const message =
      text.trim();

    const deviceToken =
      getDeviceToken();

    if (
      !message ||
      !job ||
      !token ||
      !deviceToken
    ) {
      return;
    }

    try {
      const r =
        await fetch(
          "/api/chat",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            body: JSON.stringify({
              job,
              message,
              token,
              device_token:
                deviceToken,
            }),
          }
        );

      const d =
        await r.json();

      if (!r.ok) {
        setError(
          d.error ||
            "Pesan gagal dikirim."
        );
        return;
      }

      setMessages(
        d.messages || []
      );
      setText("");
      setUnread(0);
    } catch {
      setError(
        "Pesan gagal dikirim."
      );
    }
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6">
          <div className="flex items-center justify-between gap-2">
            <a
              href="/"
              className="text-sm text-muted-foreground"
            >
              ← Kembali
            </a>
            <ThemeToggle />
          </div>

          <div className="flex items-center gap-3">
            <h1 className="mt-4 text-3xl font-semibold tracking-tight">
              Chat dengan Admin
            </h1>

            {unread > 0 && (
              <span className="mt-4 inline-flex min-w-6 h-6 items-center justify-center rounded-full bg-destructive px-2 text-xs font-bold text-destructive-foreground">
                {unread > 99
                  ? "99+"
                  : unread}
              </span>
            )}
          </div>

          <p className="mt-2 text-sm text-muted-foreground">
            Chat pribadi untuk pesanan ini.
          </p>
        </div>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="min-h-[420px] space-y-3 rounded-xl border border-border bg-background p-4">
            {loading ? (
              <div className="text-sm text-muted-foreground">
                Memuat chat...
              </div>
            ) : error ? (
              <div className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
                {error}
              </div>
            ) : messages.length ===
              0 ? (
              <div className="py-16 text-center text-sm text-muted-foreground">
                Belum ada pesan. Silakan kirim pesan kepada admin.
              </div>
            ) : (
              messages.map(
                (m, i) => (
                  <div
                    key={i}
                    className={`flex ${
                      m.from ===
                      "consumer"
                        ? "justify-end"
                        : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                        m.from ===
                        "consumer"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted"
                      }`}
                    >
                      {m.message}
                    </div>
                  </div>
                )
              )
            )}
          </div>

          <div className="mt-4 flex gap-2">
            <input
              value={text}
              onChange={(e) =>
                setText(
                  e.target.value
                )
              }
              onKeyDown={(e) => {
                if (
                  e.key ===
                  "Enter"
                ) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Tulis pesan..."
              className="min-w-0 flex-1 rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />

            <button
              type="button"
              onClick={send}
              className="rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground"
            >
              Kirim
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}