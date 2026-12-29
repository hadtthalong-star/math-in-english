import { expect, it } from "vitest";
import { Kept } from "./kept";

it("keeps values for a while and drops the oldest first", () => {
  let now = 0;
  const k = new Kept<string>(100, 2, () => now);
  k.set("ann a", "1"); k.set("bob a", "2");
  expect([k.get("ann a"), k.get("bob a"), k.get("ann b")]).toEqual(["1", "2", undefined]);
  k.set("ann b", "3");
  expect([k.get("ann a"), k.get("bob a")]).toEqual([undefined, "2"]);
  now = 100;
  expect(k.get("bob a")).toBeUndefined();
});
