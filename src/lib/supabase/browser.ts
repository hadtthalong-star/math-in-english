/** Only uploads need this in the browser, so the library loads with the first one. */
export async function browserDb() {
  const { createBrowserClient } = await import("@supabase/ssr");
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
