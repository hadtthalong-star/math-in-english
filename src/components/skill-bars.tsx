import { getT } from "@/lib/i18n";
import { level, percent, SKILL, type SkillScore } from "@/lib/tests";

/** One bar per skill, each marked on its own. */
export async function SkillBars({ scores }: { scores: SkillScore[] }) {
  const { t } = await getT();
  return (
    <div>
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {scores.map((s) => {
          const pct = percent(s);
          return (
            <li key={s.skill}>
              <div className="flex flex-wrap justify-between gap-x-3 text-sm"><span className="font-semibold">{t(...SKILL[s.skill])}</span><span className="tabular-nums"><strong>{pct}%</strong> ({s.points}/{s.max_points})</span></div>
              <div aria-hidden className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-navy" style={{ width: `${pct}%` }} /></div>
              <p className="mt-1 text-sm text-navy-soft">{level(pct, t)}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-navy-soft">{t("Vững: từ 80%. Đang tiến bộ: từ 50%.", "Secure: from 80%. Developing: from 50%.")}</p>
    </div>
  );
}
