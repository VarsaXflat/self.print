import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../admin/_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const TERMINAL_STATUSES = new Set([
  "completed",
  "failed",
  "cancelled",
]);

async function getJob(id: string) {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("jobs")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;

  return data;
}

async function getMessages(jobId: string) {
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("job_id", jobId)
    .order("created_at", {
      ascending: true,
    });

  if (error) throw error;

  return (data || []).map((item: any) => ({
    from: item.sender,
    message: item.message,
    at: item.created_at,
  }));
}

async function getUnreadCount(
  jobId: string,
  side: "consumer" | "admin",
  lastReadAt: string | null
) {
  const supabase = getSupabase();

  const sender =
    side === "consumer"
      ? "admin"
      : "consumer";

  let query = supabase
    .from("chat_messages")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("job_id", jobId)
    .eq("sender", sender);

  if (lastReadAt) {
    query = query.gt(
      "created_at",
      lastReadAt
    );
  }

  const { count, error } =
    await query;

  if (error) throw error;

  return Number(count || 0);
}

async function authorize(
  req: Request,
  id: string,
  token: string,
  deviceToken: string
) {
  const isAdmin =
    (await operatorOrAdminOk(req)).ok;

  const job = await getJob(id);

  if (!job) {
    return {
      ok: false,
      status: 404,
      error: "Job tidak ditemukan.",
      isAdmin,
      job: null,
    };
  }

  /*
   * Admin boleh membuka chat tanpa
   * device token maupun chat token.
   */
  if (!isAdmin) {
    /*
     * Consumer wajib mempunyai kedua credential:
     *
     * 1. chat_token
     * 2. consumer_device_token
     */
    if (
      !token ||
      token !==
        String(
          job.chat_token || ""
        )
    ) {
      return {
        ok: false,
        status: 403,
        error: "Akses chat ditolak.",
        isAdmin,
        job: null,
      };
    }

    if (
      !deviceToken ||
      deviceToken !==
        String(
          job.consumer_device_token || ""
        )
    ) {
      return {
        ok: false,
        status: 403,
        error: "Perangkat tidak memiliki akses ke chat ini.",
        isAdmin,
        job: null,
      };
    }

    /*
     * Job terminal hanya bisa diakses
     * consumer selama history masih berlaku.
     */
    if (
      TERMINAL_STATUSES.has(
        String(job.status)
      )
    ) {
      const expiresAt =
        job.history_expires_at
          ? new Date(
              job.history_expires_at
            ).getTime()
          : 0;

      if (
        !expiresAt ||
        expiresAt <= Date.now()
      ) {
        return {
          ok: false,
          status: 404,
          error:
            "Riwayat cetak sudah kedaluwarsa.",
          isAdmin,
          job: null,
        };
      }
    }
  }

  return {
    ok: true,
    status: 200,
    error: "",
    isAdmin,
    job,
  };
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);

    const id =
      url.searchParams.get("job") || "";

    const token =
      url.searchParams.get("token") || "";

    const deviceToken =
      url.searchParams.get(
        "device_token"
      ) || "";

    const unreadOnly =
      url.searchParams.get(
        "unread"
      ) === "1";

    if (!id) {
      return NextResponse.json(
        {
          error:
            "Job tidak ditemukan.",
        },
        { status: 400 }
      );
    }

    const auth =
      await authorize(
        req,
        id,
        token,
        deviceToken
      );

    if (!auth.ok) {
      return NextResponse.json(
        {
          error: auth.error,
        },
        {
          status: auth.status,
        }
      );
    }

    const job =
      auth.job!;

    /*
     * Mode unread:
     *
     * Hanya membaca counter.
     * TIDAK mengubah *_last_read_at.
     */
    if (unreadOnly) {
      const unread =
        await getUnreadCount(
          id,
          auth.isAdmin
            ? "admin"
            : "consumer",
          auth.isAdmin
            ? job.admin_last_read_at
            : job.consumer_last_read_at
        );

      return NextResponse.json(
        {
          unread,
        },
        {
          headers: {
            "Cache-Control":
              "no-store, no-cache, must-revalidate",
            Pragma: "no-cache",
            Expires: "0",
          },
        }
      );
    }

    /*
     * Mode normal:
     *
     * Membuka chat = pesan dari pihak lain
     * dianggap sudah dibaca.
     */
    const now =
      new Date().toISOString();

    const supabase =
      getSupabase();

    await supabase
      .from("jobs")
      .update(
        auth.isAdmin
          ? {
              admin_last_read_at:
                now,
            }
          : {
              consumer_last_read_at:
                now,
            }
      )
      .eq("id", id);

    return NextResponse.json(
      {
        messages:
          await getMessages(id),
        unread: 0,
      },
      {
        headers: {
          "Cache-Control":
            "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (error) {
    console.error(
      "SUPABASE CHAT GET ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal mengambil chat.",
      },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request
) {
  try {
    const body =
      await req.json().catch(
        () => ({})
      );

    const id = String(
      body.job || ""
    );

    const message = String(
      body.message || ""
    ).trim();

    const token = String(
      body.token || ""
    );

    const deviceToken = String(
      body.device_token || ""
    );

    if (!id || !message) {
      return NextResponse.json(
        {
          error:
            "Pesan wajib diisi.",
        },
        { status: 400 }
      );
    }

    const auth =
      await authorize(
        req,
        id,
        token,
        deviceToken
      );

    if (!auth.ok) {
      return NextResponse.json(
        {
          error: auth.error,
        },
        {
          status: auth.status,
        }
      );
    }

    const supabase =
      getSupabase();

    const now =
      new Date().toISOString();

    const { error } =
      await supabase
        .from("chat_messages")
        .insert({
          job_id: id,
          sender:
            auth.isAdmin
              ? "admin"
              : "consumer",
          message,
        });

    if (error) {
      throw error;
    }

    /*
     * Pengirim otomatis dianggap sudah membaca
     * percakapan sampai pesan yang baru dikirim.
     */
    await supabase
      .from("jobs")
      .update(
        auth.isAdmin
          ? {
              admin_last_read_at:
                now,
              updated_at: now,
            }
          : {
              consumer_last_read_at:
                now,
              updated_at: now,
            }
      )
      .eq("id", id);

    /*
     * Consumer dapat menghidupkan kembali job
     * yang di-hide admin selama history masih berlaku.
     */
    if (
      !auth.isAdmin &&
      auth.job!.admin_hidden
    ) {
      await supabase
        .from("jobs")
        .update({
          admin_hidden: false,
          deleted_at: null,
          updated_at: now,
        })
        .eq("id", id)
        .eq("admin_hidden", true);
    }

    return NextResponse.json(
      {
        messages:
          await getMessages(id),
        unread: 0,
      },
      {
        headers: {
          "Cache-Control":
            "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (error) {
    console.error(
      "SUPABASE CHAT POST ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal mengirim pesan.",
      },
      { status: 500 }
    );
  }
}