import { createBrowserClient } from "@supabase/ssr";

let warned = false;

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    // Don't crash the build/prerender: demo mode still works without Supabase.
    if (typeof window !== "undefined" && !warned) {
      warned = true;
      console.error("Supabase env vars are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
    }
    return createBrowserClient(url || "https://placeholder.supabase.co", key || "missing-key");
  }
  return createBrowserClient(url, key);
}
