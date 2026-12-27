"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Notice, PageHeading } from "@/components/app-shell";
import { supabase } from "@/lib/supabase";

type DaySummary = { records: number; statuses: Record<string, number> };

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function CalendarPage() {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [days, setDays] = useState<Record<string, DaySummary>>({});
  const [studentCount, setStudentCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      if (!supabase) return;
      setLoading(true);
      const start = dateKey(new Date(month.getFullYear(), month.getMonth(), 1));
      const end = dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
      const [attendance, students] = await Promise.all([
        supabase.from("attendance").select("attendance_date,status").gte("attendance_date", start).lte("attendance_date", end),
        supabase.from("students").select("id", { count: "exact", head: true }),
      ]);
      if (attendance.error || students.error) setError(attendance.error?.message ?? students.error?.message ?? "Could not load calendar.");
      else {
        const map: Record<string, DaySummary> = {};
        for (const row of attendance.data ?? []) {
          map[row.attendance_date] ??= { records: 0, statuses: {} };
          map[row.attendance_date].records++;
          map[row.attendance_date].statuses[row.status] = (map[row.attendance_date].statuses[row.status] ?? 0) + 1;
        }
        setDays(map); setStudentCount(students.count ?? 0);
      }
      setLoading(false);
    }
    load();
  }, [month]);

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const lastDate = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
    for (let day = 1; day <= lastDate; day++) cells.push(new Date(month.getFullYear(), month.getMonth(), day));
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [month]);

  return <div>
    <PageHeading title="Attendance calendar" description="Browse saved attendance days and quickly open their records." />
    {error && <div className="mb-4"><Notice error>{error}</Notice></div>}
    <section className="panel rounded-xl p-5 shadow-card md:p-6">
      <div className="mb-5 flex items-center justify-between"><button aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ChevronLeft size={17} /></button><div className="text-center"><h2 className="text-base font-bold">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><p className="mt-1 text-[11px] text-muted">{studentCount} students in current roster</p></div><button aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ChevronRight size={17} /></button></div>
      <div className="grid grid-cols-7 border-b border-slate-100 pb-2 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day}>{day}</div>)}</div>
      <div className="grid grid-cols-7">
        {calendarDays.map((date, index) => {
          if (!date) return <div key={`empty-${index}`} className="min-h-[78px] border-b border-slate-50 md:min-h-[105px]" />;
          const key = dateKey(date);
          const daySummary = days[key];
          const state = !daySummary ? "none" : studentCount && daySummary.records >= studentCount ? "complete" : "incomplete";
          return <Link key={key} href={`/history?date=${key}`} className="group min-h-[78px] border-b border-slate-50 p-1.5 hover:bg-slate-50 md:min-h-[105px] md:p-3">
            <span className={`grid h-7 w-7 place-items-center rounded-full text-xs ${key === dateKey(new Date()) ? "bg-blue-600 font-bold text-white" : "text-slate-700 group-hover:bg-white"}`}>{date.getDate()}</span>
            {daySummary && <div className={`mt-2 rounded-md px-1.5 py-1 text-[9px] font-semibold leading-4 md:text-[10px] ${state === "complete" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}><span className="hidden sm:inline">{state === "complete" ? "Complete" : "Incomplete"} · </span>{daySummary.records} records</div>}
          </Link>;
        })}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[10px] text-muted"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Complete</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Incomplete attendance</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border border-slate-300" /> No attendance</span><span className="ml-auto">Click a date to view or edit records</span></div>
      {loading && <p className="mt-3 text-center text-xs text-muted">Loading attendance days…</p>}
    </section>
  </div>;
}
