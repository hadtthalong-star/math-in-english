"use client";

import { useState } from "react";
import { splitGroups } from "@/lib/teach/project";
import { useT } from "./lang";
import { Field } from "./ui";

export type Group = { id: string | null; name: string; members: string[]; /** Work handed in: members stay. */ sent: boolean; graded: boolean };
type Student = { id: string; name: string };

/** Splits a class into groups: at random, by class list, or by moving students one at a time. */
export function GroupEditor({ students, initial, size: s0 }: { students: Student[]; initial: Group[]; size: number }) {
  const { t } = useT();
  const [groups, setGroups] = useState(initial.map((g, key) => ({ ...g, key })));
  const [size, setSize] = useState(s0);
  const used = new Set(groups.flatMap((g) => g.members));
  const free = students.filter((s) => !used.has(s.id));
  const name = (id: string) => students.find((s) => s.id === id)?.name ?? "";
  const label = (n: number) => t(`Nhóm ${n}`, `Group ${n}`);
  const next = Math.max(-1, ...groups.map((g) => g.key)) + 1;
  // Groups that have handed in stay; everyone else is dealt again.
  const deal = (random: boolean) => {
    const kept = groups.filter((g) => g.sent);
    const rest = students.filter((s) => !kept.some((g) => g.members.includes(s.id)));
    const order = random ? rest.map((s) => [Math.random(), s] as const).sort((a, b) => a[0] - b[0]).map(([, s]) => s) : rest;
    const old = groups.filter((g) => !g.sent);
    setGroups([...kept, ...splitGroups(order, size).map((list, i) => ({ id: old[i]?.id ?? null, name: old[i]?.name ?? label(kept.length + i + 1), members: list.map((s) => s.id), sent: false, graded: false, key: old[i]?.key ?? next + i }))]);
  };
  const move = (id: string, to: string) => setGroups((l) => l.map((g) => ({ ...g, members: String(g.key) === to ? [...g.members.filter((m) => m !== id), id] : g.members.filter((m) => m !== id) })));
  const select = (id: string, at: string) => (
    <select className="field w-auto max-w-40 py-1.5 text-sm" aria-label={t(`Chuyển ${name(id)} sang nhóm`, `Move ${name(id)} to a group`)} value={at} onChange={(e) => move(id, e.target.value)}>
      <option value="">{t("Chưa có nhóm", "No group")}</option>
      {groups.filter((g) => !g.graded).map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
    </select>
  );
  return (
    <div className="space-y-5">
      <input type="hidden" name="groups" value={JSON.stringify(groups.map(({ id, name, members }) => ({ id, name, members })))} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-32"><Field label={t("Số bạn mỗi nhóm", "Group size")}><input className="field" type="number" min={2} max={20} value={size || ""} onChange={(e) => setSize(Math.min(20, Math.trunc(Number(e.target.value)) || 0))} /></Field></div>
        <button type="button" className="btn btn-line" disabled={size < 2 || !students.length} onClick={() => deal(true)}>{t("Chia ngẫu nhiên", "Split at random")}</button>
        <button type="button" className="btn btn-line" disabled={size < 2 || !students.length} onClick={() => deal(false)}>{t("Chia theo danh sách", "Split by class list")}</button>
        <button type="button" className="btn btn-line" onClick={() => setGroups([...groups, { id: null, name: label(groups.length + 1), members: [], sent: false, graded: false, key: next }])}>{t("Thêm nhóm", "Add a group")}</button>
      </div>
      {free.length > 0 && (
        <div className="rounded-lg bg-gold-soft p-4">
          <p className="font-semibold">{t(`Chưa có nhóm (${free.length})`, `Without a group (${free.length})`)}</p>
          <p className="mb-3 text-sm">{t("Các em này chưa nộp bài được cho đến khi có nhóm.", "These students cannot hand in until they have a group.")}</p>
          <ul className="grid gap-2 sm:grid-cols-2">{free.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2"><span>{s.name}</span>{groups.length > 0 && select(s.id, "")}</li>)}</ul>
        </div>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {groups.map((g) => (
          <li key={g.key} className="rounded-xl border border-line p-4">
            <div className="mb-3 flex items-center gap-2">
              <input className="field py-2 font-semibold" aria-label={t("Tên nhóm", "Group name")} required maxLength={80} value={g.name} onChange={(e) => setGroups(groups.map((x) => (x.key === g.key ? { ...x, name: e.target.value } : x)))} />
              {!g.sent && <button type="button" className="btn btn-danger btn-sm" aria-label={t(`Xóa ${g.name}`, `Delete ${g.name}`)} onClick={() => setGroups(groups.filter((x) => x.key !== g.key))}>{t("Xóa", "Delete")}</button>}
            </div>
            {g.sent && <p className="mb-2 text-sm text-navy-soft">{g.graded ? t("Đã chấm: giữ nguyên thành viên.", "Graded: members stay as they are.") : t("Đã nộp bài: có thể thêm, không bớt thành viên.", "Handed in: members can join but not leave.")}</p>}
            {g.members.length ? <ul className="space-y-2">{g.members.map((m) => <li key={m} className="flex flex-wrap items-center justify-between gap-2"><span>{name(m)}</span>{!g.sent && select(m, String(g.key))}</li>)}</ul> : <p className="text-sm text-navy-soft">{t("Chưa có bạn nào.", "Nobody yet.")}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
