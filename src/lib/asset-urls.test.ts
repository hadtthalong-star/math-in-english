import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { assetUrls } from "./asset-urls";

let user: string | null = "ann";
vi.mock("server-only", () => ({}));
vi.mock("./auth", () => ({ getProfile: async () => user && { id: user } }));

it("signs once for each account and never hands one account's address to another", async () => {
  const sign = vi.fn(async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `${user}:${path}` })) }));
  const none = vi.fn(async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: "", error: "not allowed" })) }));
  const store = (f: typeof sign | typeof none) => ({ storage: { from: () => ({ createSignedUrls: f }) } }) as unknown as SupabaseClient;
  expect(await assetUrls(store(sign), ["src/a.png"])).toEqual({ "a.png": "ann:src/a.png" });
  expect(await assetUrls(store(sign), ["src/a.png", "src/b.png"])).toEqual({ "a.png": "ann:src/a.png", "b.png": "ann:src/b.png" });
  expect(sign.mock.calls.map((c) => c[0])).toEqual([["src/a.png"], ["src/b.png"]]);
  user = "bob"; // storage refuses Bob; Ann's address must not appear
  expect(await assetUrls(store(none), ["src/a.png"])).toEqual({});
  user = null;
  expect(await assetUrls(store(sign), ["src/a.png"])).toEqual({});
});
