import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { operatorOrAdminOk } from "../../../_util";
import { getSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!(await operatorOrAdminOk(req)).ok) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();

    const pages =
      String(body.pages || "all");

    const now =
      new Date().toISOString();

    const supabase =
      getSupabase();

    const {
      data: original,
      error: getError,
    } = await supabase
      .from("jobs")
      .select("*")
      .eq("id", params.id)
      .maybeSingle();

    if (getError) {
      throw getError;
    }

    if (!original) {
      return NextResponse.json(
        {
          error:
            "Job tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    const allowedStatuses = new Set([
      "completed",
      "failed",
      "cancelled",
    ]);

    if (
      !allowedStatuses.has(
        original.status
      )
    ) {
      return NextResponse.json(
        {
          error:
            `Job dengan status "${original.status}" ` +
            `belum dapat dicetak ulang.`,
        },
        { status: 409 }
      );
    }

    const newId =
      `${Date.now()}-${randomBytes(2).toString("hex")}-reprint`;

    const chatToken =
      randomBytes(32).toString("hex");

    const detectedPages = Math.max(1, Number(original.detected_pages || 1));
    let selectedPages = detectedPages;
    if (pages.trim() && pages.trim().toLowerCase() !== "all") {
      let parsed = 0;
      for (const part of pages.split(",")) {
        const p = part.trim();
        if (!p) continue;
        if (/^\d+$/.test(p)) {
          parsed += 1;
          continue;
        }
        const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
        if (m) {
          const s = Number(m[1]);
          const e = Number(m[2]);
          if (s >= 1 && e >= s) parsed += e - s + 1;
        }
      }
      if (parsed > 0) selectedPages = Math.min(parsed, detectedPages);
    }

    const copies = Math.max(1, Number(original.copies || 1));
    const sheetsPerCopy = selectedPages;
    const totalSheets = sheetsPerCopy * copies;
    const pricePerSheet = Math.max(0, Number(original.price_per_sheet || 0));
    const laminatingPerSheet = Math.max(
      0,
      Number(original.laminating_price_per_sheet || 0)
    );
    const totalPrice = (pricePerSheet + laminatingPerSheet) * totalSheets;

    const reprintJob = {
      id: newId,

      sender_name:
        original.sender_name,

      sender_phone:
        original.sender_phone,

      original_name:
        original.original_name,

      stored_name:
        original.stored_name,

      media:
        original.media,

      size:
        original.size,

      orientation:
        original.orientation,

      pages,

      copies,

      color:
        original.color,

      note:
        original.note,

      laminating:
        original.laminating,

      status:
        "queued",

      selected_pages:
        selectedPages,

      detected_pages:
        detectedPages,

      sheets_per_copy:
        sheetsPerCopy,

      total_sheets:
        totalSheets,

      price_per_sheet:
        pricePerSheet,

      total_price:
        totalPrice,

      ext:
        original.ext,

      chat_token:
        chatToken,

      status_detail:
        `Cetak ulang halaman ${pages}`,

      laminating_price_per_sheet:
        original.laminating_price_per_sheet || 0,

      custom_size:
        original.custom_size,

      manual_processing:
        false,

      native_settings:
        original.native_settings,

      paper_alert_pending:
        false,

      paper_verified:
        true,

      filename:
        original.filename,

      storage_path:
        original.storage_path,

      original_job_id:
        original.id,

      admin_hidden:
        false,

      history_expires_at:
        null,

      consumer_last_read_at:
        null,

      admin_last_read_at:
        null,

      deleted_at:
        null,

      consumer_device_token:
        original.consumer_device_token,

      agent_id:
        null,

      created_at:
        now,

      updated_at:
        now,
    };

    const {
      data,
      error: insertError,
    } = await supabase
      .from("jobs")
      .insert(reprintJob)
      .select("*")
      .single();

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error(
      "SUPABASE REPRINT ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal membuat cetak ulang.",
      },
      { status: 500 }
    );
  }
}