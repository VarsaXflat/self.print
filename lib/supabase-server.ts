import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function validateSupabaseConfig() {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SECRET_KEY || "").trim();

  if (!rawUrl || !key) {
    throw new Error(
      "Supabase environment belum dikonfigurasi. Pastikan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY terisi di .env.local."
    );
  }

  if (/^\[.*\]\(.*\)$/.test(rawUrl)) {
    throw new Error(
      "Format NEXT_PUBLIC_SUPABASE_URL tidak valid (terdeteksi format Markdown). Gunakan URL langsung seperti https://PROJECT-REF.supabase.co."
    );
  }

  const normalizedUrl = rawUrl.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    throw new Error(
      "Format NEXT_PUBLIC_SUPABASE_URL tidak valid. Gunakan URL lengkap seperti https://PROJECT-REF.supabase.co."
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      "Protokol NEXT_PUBLIC_SUPABASE_URL harus https:// (atau http:// untuk lokal)."
    );
  }

  return { url: normalizedUrl, key };
}

export function getSupabase(): SupabaseClient {
  const { url, key } = validateSupabaseConfig();

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}