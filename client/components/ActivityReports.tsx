"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, CalendarCheck, CalendarX, Clock3, Coffee, LogIn, LogOut } from "lucide-react";
import { presenceApi } from "@/lib/api";

type Preset = "today" | "week" | "month" | "custom";
interface DayRow { date: string; present: boolean; signedIn: boolean; firstLoginAt: string | null; lastLogoutAt: string | null; activeMs: number; idleMs: number }
interface PersonRow {
  _id: string; name: string; email: string; isActive: boolean; daysPresent: number; daysAbsent: number;
  activeMs: number; idleMs: number; logins: number; firstLoginAt: string | null; lastLogoutAt: string | null; stillSignedIn: boolean; days: DayRow[];
}
interface Session { loginAt: string | null; logoutAt: string | null; reason: string | null }
interface HistoryDay extends DayRow { sessions: Session[]; idlePeriods: { from: string; to: string }[] }

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Today" }, { key: "week", label: "This Week" }, { key: "month", label: "This Month" }, { key: "custom", label: "Custom" },
];
const REASONS: Record<string, string> = {
  manual: "Signed out", inactive: "Auto sign-out (inactive)", closed: "Closed the CRM", deactivated: "Deactivated", password_reset: "Password reset",
};

// Dates are India dates, matching how the server buckets activity.
const istDate = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const rangeFor = (preset: Preset) => {
  const today = istDate();
  const t = new Date(`${today}T00:00:00Z`);
  if (preset === "week") { t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return { from: t.toISOString().slice(0, 10), to: today }; }
  if (preset === "month") return { from: `${today.slice(0, 8)}01`, to: today };
  return { from: today, to: today };
};

const hm = (ms: number) => {
  const m = Math.round(ms / 60000);
  if (m < 1) return "0m";
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
};
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—");
const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const share = (active: number, idle: number) => (active + idle ? Math.round((active / (active + idle)) * 100) : 0);

const inputCls = "rounded-xl border border-[#e1e3e8] bg-white px-3 py-2 text-sm outline-none focus:border-[#f15a24]";

export default function ActivityReports() {
  const [preset, setPreset] = useState<Preset>("today");
  const [custom, setCustom] = useState(rangeFor("today"));
  const [rows, setRows] = useState<PersonRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<PersonRow | null>(null);
  const [history, setHistory] = useState<HistoryDay[] | null>(null);

  const range = preset === "custom" ? custom : rangeFor(preset);
  const single = range.from === range.to;

  useEffect(() => {
    setRows(null);
    presenceApi.getReport(range).then(({ data }) => { setRows(data.data); setFailed(false); }).catch(() => setFailed(true));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to]);

  useEffect(() => {
    if (!selected) return;
    setHistory(null);
    presenceApi.getHistory(selected._id, range).then(({ data }) => setHistory(data.data.days)).catch(() => setHistory([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, range.from, range.to]);

  const people = rows || [];
  const totals = {
    present: people.filter((p) => p.daysPresent > 0).length,
    absent: people.filter((p) => p.daysPresent === 0 && p.isActive).length,
    activeMs: people.reduce((s, p) => s + p.activeMs, 0),
    idleMs: people.reduce((s, p) => s + p.idleMs, 0),
  };

  const filters = (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#e7e9ed] bg-white p-3.5">
      {PRESETS.map((p) => (
        <button key={p.key} onClick={() => setPreset(p.key)}
          className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${preset === p.key ? "border-[#f15a24] bg-[#fff1e9] text-[#dc4e1b]" : "border-[#e1e3e8] text-[#4d5360] hover:border-[#f15a24]/50"}`}>
          {p.label}
        </button>
      ))}
      {preset === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" aria-label="From date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className={inputCls} />
          <span className="text-sm text-[#858b97]">to</span>
          <input type="date" aria-label="To date" value={custom.to} min={custom.from} max={istDate()} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className={inputCls} />
        </div>
      )}
      <span className="ml-auto text-xs font-semibold text-[#858b97]">{single ? dayLabel(range.from) : `${dayLabel(range.from)} – ${dayLabel(range.to)}`}</span>
    </div>
  );

  if (selected) {
    return (
      <div className="space-y-4">
        <button onClick={() => setSelected(null)} className="flex items-center gap-1.5 text-sm font-semibold text-[#4d5360] hover:text-[#dc4e1b]"><ArrowLeft size={15} /> All salespersons</button>
        <div>
          <h2 className="text-xl font-black text-[#191b23]">{selected.name}</h2>
          <p className="text-xs text-[#858b97]">{selected.email} · activity history</p>
        </div>
        {filters}
        {!history ? (
          <p className="py-10 text-center text-sm text-[#858b97]">Loading…</p>
        ) : (
          <div className="space-y-3">
            {history.map((d) => (
              <div key={d.date} className="rounded-2xl border border-[#e7e9ed] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#262a34]">{dayLabel(d.date)}</p>
                  {d.present
                    ? <span className="rounded-full bg-[#ecf8f0] px-2.5 py-1 text-[11px] font-bold text-[#1f7a43]">Present</span>
                    : <span className="rounded-full bg-[#f1f2f5] px-2.5 py-1 text-[11px] font-bold text-[#5b616e]">Not logged in</span>}
                </div>
                {d.present && (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                      {[["First login", time(d.firstLoginAt)], ["Last logout", d.signedIn ? "Signed in" : time(d.lastLogoutAt)], ["Active", hm(d.activeMs)], ["Idle", hm(d.idleMs)]].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-[#f7f8fa] py-2">
                          <p className="text-sm font-black text-[#20232d]">{v}</p>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#9297a2]">{k}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#818794]">Sessions</p>
                        <ul className="space-y-1 text-xs text-[#4A4A6A]">
                          {d.sessions.map((s, i) => (
                            <li key={i} className="flex flex-wrap items-center gap-x-2">
                              <LogIn size={12} className="text-[#31945c]" /> {time(s.loginAt)}
                              <span className="text-[#b3b7c0]">→</span>
                              <LogOut size={12} className="text-[#7e8490]" /> {s.logoutAt ? time(s.logoutAt) : "still signed in"}
                              {s.reason && <span className="text-[#9297a2]">· {REASONS[s.reason] || s.reason}</span>}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#818794]">Idle periods (2 min or more)</p>
                        {d.idlePeriods.length === 0 ? <p className="text-xs text-[#9297a2]">None</p> : (
                          <ul className="space-y-1 text-xs text-[#4A4A6A]">
                            {d.idlePeriods.map((p, i) => (
                              <li key={i} className="flex items-center gap-2"><Coffee size={12} className="text-[#c27a1b]" /> {time(p.from)} – {time(p.to)} <span className="text-[#9297a2]">({hm(new Date(p.to).getTime() - new Date(p.from).getTime())})</span></li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const tiles = [
    { label: single ? "Present today" : "Logged in at least once", value: totals.present, icon: CalendarCheck, color: "#31945c" },
    { label: single ? "Not logged in" : "Never logged in", value: totals.absent, icon: CalendarX, color: "#7e8490" },
    { label: "Active working time", value: hm(totals.activeMs), icon: Clock3, color: "#3973c6" },
    { label: "Idle time", value: hm(totals.idleMs), icon: Coffee, color: "#c27a1b" },
  ];

  return (
    <div className="space-y-4">
      {filters}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-[#e7e9ed] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-[#777d89]">{label}</p>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ background: `${color}14` }}><Icon size={16} style={{ color }} /></span>
            </div>
            <p className="mt-3 text-2xl font-black tracking-tight text-[#20232d]">{rows ? value : "—"}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e7e9ed] bg-white">
        {!rows ? (
          <p className="py-14 text-center text-sm text-[#858b97]">{failed ? "Could not load the report" : "Loading…"}</p>
        ) : (
          <>
            <ul className="divide-y divide-[#eff0f3] md:hidden">
              {people.map((p, i) => (
                <li key={p._id}>
                  <button onClick={() => setSelected(p)} className="block w-full px-4 py-4 text-left active:bg-[#fff5ef]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="serial-number shrink-0">{i + 1}</span>
                        <p className="truncate font-bold text-[#262a34]">{p.name}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${p.daysPresent ? "bg-[#ecf8f0] text-[#1f7a43]" : "bg-[#f1f2f5] text-[#5b616e]"}`}>
                        {single ? (p.daysPresent ? "Present" : "Absent") : `${p.daysPresent} days`}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-1 text-center">
                      {[["Login", time(p.firstLoginAt)], ["Logout", p.stillSignedIn ? "Online" : time(p.lastLogoutAt)], ["Active", hm(p.activeMs)], ["Idle", hm(p.idleMs)]].map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-[#f7f8fa] py-1.5">
                          <p className="text-xs font-black text-[#20232d]">{v}</p>
                          <p className="text-[9px] font-bold uppercase tracking-wide text-[#9297a2]">{k}</p>
                        </div>
                      ))}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <div className="table-scroll hidden overflow-auto md:block">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className="border-b border-[#e8e9ed] bg-[#f7f8fa] text-left text-[10px] font-bold uppercase tracking-[0.14em] text-[#818794]">
                    <th className="w-20 px-4 py-3">S.No</th>
                    <th className="px-4 py-3">Salesperson</th>
                    <th className="px-4 py-3">{single ? "Attendance" : "Days present"}</th>
                    <th className="px-4 py-3">First login</th>
                    <th className="px-4 py-3">Last logout</th>
                    <th className="px-4 py-3 text-right">Active</th>
                    <th className="px-4 py-3 text-right">Idle</th>
                    <th className="px-4 py-3 text-right">Active share</th>
                    <th className="px-4 py-3 text-right">Logins</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p, i) => (
                    <tr key={p._id} onClick={() => setSelected(p)} className={`cursor-pointer border-b border-[#eff0f3] transition-colors hover:bg-[#fff5ef] ${i % 2 ? "bg-[#fafbfc]" : "bg-white"}`}>
                      <td className="px-4 py-3"><span className="serial-number">{i + 1}</span></td>
                      <td className="px-4 py-3"><p className="font-bold text-[#262a34]">{p.name}</p><p className="text-[11px] text-[#9297a2]">{p.email}</p></td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${p.daysPresent ? "bg-[#ecf8f0] text-[#1f7a43]" : "bg-[#f1f2f5] text-[#5b616e]"}`}>
                          {single ? (p.daysPresent ? "Present" : "Absent") : `${p.daysPresent} of ${p.daysPresent + p.daysAbsent}`}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#4A4A6A]">{single ? time(p.firstLoginAt) : dateTime(p.firstLoginAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#4A4A6A]">
                        {p.stillSignedIn ? <span className="font-bold text-[#1f7a43]">Still signed in</span> : single ? time(p.lastLogoutAt) : dateTime(p.lastLogoutAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-[#262a34]">{hm(p.activeMs)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#a1620f]">{hm(p.idleMs)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#4A4A6A]">{p.activeMs + p.idleMs ? `${share(p.activeMs, p.idleMs)}%` : "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#4A4A6A]">{p.logins}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <p className="text-xs leading-5 text-[#858b97]">
        <span className="font-bold">Active</span> = CRM open with mouse, keyboard or touch use · <span className="font-bold">Idle</span> = CRM open with no use · Times are India time. Click a salesperson for day-by-day history.
      </p>
    </div>
  );
}
