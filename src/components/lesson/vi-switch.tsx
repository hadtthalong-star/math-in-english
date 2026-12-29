"use client";

import { useState } from "react";
import { useT } from "../lang";

/** Turns every translation in the lesson on or off and remembers the choice on this device. */
export function ViSwitch({ initial, children }: { initial: boolean; children: React.ReactNode }) {
  const { t } = useT();
  const [on, setOn] = useState(initial);
  return (
    <div data-vi={on ? "on" : "off"}>
      <label className="mb-6 flex w-fit cursor-pointer items-center gap-3 font-semibold">
        <input
          type="checkbox" role="switch" className="size-5 accent-navy" checked={on}
          onChange={() => { setOn(!on); document.cookie = `tr=${on ? "off" : "on"}; path=/; max-age=31536000; samesite=lax`; }}
        />
        {t("Hiện bản dịch tiếng Việt", "Show Vietnamese translation")}
      </label>
      {children}
    </div>
  );
}
