import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getProfile } from "./auth";
import { Kept } from "./kept";

const LIFE = 3600;
// One address for half an hour, so that the browser can use the picture it already has. Always looked up by user:
// an address signed for one account is never handed to another.
const kept = new Kept<string>((LIFE / 2) * 1000, 5000);

/** Signed addresses by file name, for pictures the caller may read (storage rules decide). */
export async function assetUrls(supabase: SupabaseClient, paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths)];
  if (!unique.length) return {};
  const user = (await getProfile())?.id;
  if (!user) return {};
  const urls = new Map(unique.flatMap((p) => { const url = kept.get(`${user} ${p}`); return url ? [[p, url] as const] : []; }));
  // Teachers' own pictures live in a store of their own.
  const missing = unique.filter((p) => !urls.has(p)), own = missing.filter((p) => p.startsWith("sheets/")), original = missing.filter((p) => !p.startsWith("sheets/"));
  await Promise.all(([["sheets", own], ["materials", original]] as const).map(async ([store, list]) => {
    if (!list.length) return;
    for (const d of (await supabase.storage.from(store).createSignedUrls(list, LIFE)).data ?? []) if (d.path && d.signedUrl) { urls.set(d.path, d.signedUrl); kept.set(`${user} ${d.path}`, d.signedUrl); }
  }));
  return Object.fromEntries([...urls].map(([p, url]) => [p.replace(/^.*\//, ""), url]));
}
