import Link from "next/link";
import { notFound } from "next/navigation";
import { startTest } from "@/actions/learn";
import { ActionForm } from "@/components/action-form";
import { Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { KIND, type TestKind } from "@/lib/tests";
import { outOfTen } from "@/lib/types";

export default async function TestIntro({ params }: PageProps<"/tests/[id]">) {
  await requireUser("student");
  const { t, lang } = await getT();
  const { id } = await params;
  const supabase = await db();
  const { data: test } = await supabase.from("tests").select("*").eq("id", id).maybeSingle();
  if (!test) notFound();
  const attempts = must(await supabase.from("attempts").select("*").eq("test_id", id).order("started_at"));
  const running = attempts.find((a) => !a.submitted_at && Date.parse(a.expires_at) > now());
  const open = (!test.opens_at || Date.parse(test.opens_at) <= now()) && (!test.closes_at || Date.parse(test.closes_at) > now());
  const canStart = running || (test.published && open && attempts.length < test.max_attempts);
  return (
    <Page title={title(test, lang)} intro={`${KIND[test.kind as TestKind].name}. ${lang === "vi" ? test.title_en : test.title_vi}`}>
      <div className="card mb-9 max-w-2xl">
        <ul className="mb-5 list-disc space-y-1.5 pl-5 marker:text-gold">
          <li>{t(`Thời gian làm bài: ${test.duration_minutes} phút, tính từ lúc bấm Bắt đầu.`, `You have ${test.duration_minutes} minutes from the moment you press Start.`)}</li>
          <li>{t(`Số lượt: đã dùng ${attempts.length}/${test.max_attempts}.`, `Attempts used: ${attempts.length} of ${test.max_attempts}.`)}</li>
          <li>{t("Nếu mất kết nối, mở lại trang này để làm tiếp. Đồng hồ vẫn chạy.", "If you lose connection, come back here to continue. The clock keeps running.")}</li>
          {test.opens_at && <li>{t("Mở lúc", "Opens")} {fmtDate(test.opens_at, lang)}</li>}
          {test.closes_at && <li>{t("Hạn nộp", "Due")} {fmtDate(test.closes_at, lang)}</li>}
        </ul>
        {canStart ? (
          <ActionForm
            action={async () => {
              "use server";
              return startTest(id);
            }}
            submit={running ? t("Làm tiếp", "Continue") : t("Bắt đầu", "Start")}
            buttonClass="btn btn-gold"
          />
        ) : (
          <p className="font-semibold">
            {attempts.length >= test.max_attempts ? t("Em đã dùng hết số lượt làm bài.", "You have used all your attempts.") : t("Bài này hiện chưa mở hoặc đã đóng.", "This test is not open right now.")}
          </p>
        )}
      </div>
      {attempts.length > 0 && (
        <Section title={t("Các lượt đã làm", "Your attempts")}>
          <ul className="max-w-2xl divide-y divide-line rounded-xl border border-line bg-white">
            {attempts.map((a, i) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span>{t("Lượt", "Attempt")} {i + 1}, {fmtDate(a.started_at, lang)}</span>
                {a.id !== running?.id && (
                  <Link className="link" href={`/tests/attempt/${a.id}`}>
                    {a.marked_at ? `${outOfTen(a.score, a.max_score)}/10` : a.submitted_at ? t("Chờ thầy cô chấm", "Waiting to be marked") : t("Xem kết quả", "See result")}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
