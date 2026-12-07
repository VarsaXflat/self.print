import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "@/app/api/admin/_util";
import { getSupabase } from "@/lib/supabase-server";
import { normalizePaymentConfig, saveAgentRegistry } from "@/lib/agent-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const ALLOWED_IMG_EXT = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export async function POST(req: Request) {
  const auth = await operatorOrAdminOk(req);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    const requestedId = String(form.get("agentId") || "").trim().toUpperCase();
    const targetId = auth.role === "stand" ? auth.agentId || "" : requestedId;

    if (!targetId) {
      return NextResponse.json(
        { error: "ID Stand tidak ditemukan." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json(
        { error: "Pilih file gambar QRIS (PNG/JPG/WebP)." },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran gambar QRIS maksimal 5 MB." },
        { status: 400 }
      );
    }

    const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const ext = rawExt ? `.${rawExt}` : "";
    if (!ALLOWED_IMG_EXT.has(ext)) {
      return NextResponse.json(
        { error: "Format QRIS harus PNG, JPG, atau WebP." },
        { status: 400 }
      );
    }

    const storagePath = `qris/${targetId}${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    const supabase = getSupabase();

    const { error: uploadError } = await supabase.storage
      .from("print-files")
      .upload(storagePath, buffer, {
        contentType: file.type || "image/png",
        upsert: true,
      });

    if (uploadError) {
      console.error("QRIS UPLOAD ERROR:", uploadError);
      return NextResponse.json(
        { error: "Gagal mengunggah gambar QRIS." },
        { status: 500 }
      );
    }

    await saveAgentRegistry((reg) => {
      const prev = reg[targetId] || { enabled: true, stand_active: true };
      const pay = normalizePaymentConfig(prev.payment);
      return {
        ...reg,
        [targetId]: {
          ...prev,
          payment: {
            ...pay,
            qris: {
              ...pay.qris,
              enabled: true,
              storagePath,
            },
          },
        },
      };
    });

    return NextResponse.json({
      ok: true,
      imageUrl: `/api/qris/${encodeURIComponent(targetId)}?v=${Date.now()}`,
    });
  } catch (error) {
    console.error("STAND QRIS ERROR:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan gambar QRIS." },
      { status: 500 }
    );
  }
}
