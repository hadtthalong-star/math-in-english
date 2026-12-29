import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { period, usageSheets, type Usage } from "@/lib/usage";
import { workbook } from "@/lib/xlsx";

/** The dashboard's figures for the chosen dates as an Excel workbook. usage_report() checks the role again. */
export async function GET(request: NextRequest) {
  await requireUser("admin");
  const { t } = await getT();
  const q = request.nextUrl.searchParams;
  const p = period(q.get("from"), q.get("to"), now());
  const { data, error } = await (await db()).rpc("usage_report", { p_from: p.from, p_to: p.to });
  if (error || !data) return new Response(t("Chưa tạo được tệp. Hãy thử lại.", "The file could not be made. Try again."), { status: 500 });
  return new Response(workbook(usageSheets(data as Usage, p, t)) as BodyInit, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="math-in-english_${p.from}_${p.to}.xlsx"`, "Cache-Control": "private, no-store",
  } });
}
