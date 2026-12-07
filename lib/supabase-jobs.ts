import { getSupabase } from "./supabase-server";

export async function saveJobToSupabase(job: any) {
  const supabase = getSupabase();

  const { error } = await supabase
    .from("jobs")
    .upsert(job, { onConflict: "id" });

  if (error) {
    console.error("SUPABASE SAVE JOB ERROR:", error);
    throw error;
  }

  return job;
}