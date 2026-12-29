export type Lang = "vi" | "en";
export type T = (vi: string, en: string) => string;

export const makeT =
  (lang: Lang): T =>
  (vi, en) =>
    lang === "vi" ? vi : en;

type Titled = { title_en: string; title_vi: string };

/** Title in the interface language. */
export const title = (row: Titled | null | undefined, lang: Lang) =>
  row ? (lang === "vi" ? row.title_vi : row.title_en) : "";

/** Imported lessons repeat the English title after "Bài 3."; that is not a translation, so it is not shown as one. */
export const viTitle = (row: Titled) => {
  const bare = (s: string) => s.replace(/^\s*(?:lesson|bài)\s*\d+\s*\.\s*/i, "").trim();
  return bare(row.title_vi) === bare(row.title_en) ? "" : row.title_vi;
};

const TZ = "Asia/Ho_Chi_Minh";

export const fmtDate = (iso: string | null, lang: Lang) =>
  iso
    ? new Intl.DateTimeFormat(lang === "vi" ? "vi-VN" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: TZ,
      }).format(new Date(iso))
    : "";

/** ISO -> value of <input type="datetime-local"> in Vietnam time. */
export const toLocalInput = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 16) : "";

/** Value of <input type="datetime-local"> in Vietnam time (UTC+7, no DST) -> ISO. */
export const fromLocalInput = (value: string) =>
  value ? new Date(`${value}:00+07:00`).toISOString() : null;
