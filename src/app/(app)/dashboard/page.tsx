"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDownRight, ArrowUpRight, CalendarCheck, CalendarDays, CircleUserRound, Clock3, Users } from "lucide-react";
import { Notice, PageHeading } from "@/components/app-shell";
import { supabase } from "@/lib/supabase";
import { formatDate, getGreeting, todayISO } from "@/lib/utils";

const AttendanceChart = dynamic(() => import("@/components/attendance-chart"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-xs text-muted">Loading chart…</div>,
});

type Summary = { students: number; classes: number; present: number; absent: number; late: number; leave: number };
type Activity = { attendance_date: string; status: string; students: { full_name: string; roll_number: string } | null };

export default function DashboardPage() {
  const [summary, setSummary] = useState<Summary>({ students: 0, classes: 0, present: 0, absent: 0, late: 0, leave: 0 });
  const [activity, setActivity] = useState<Activity[]>([]);
  const [chart, setChart] = useState<{ day: string; percentage: number }[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [greeting, setGreeting] = useState("Hello");

  useEffect(() => {
    const updateGreeting = () => setGreeting(getGreeting());
    updateGreeting();
    const interval = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    async function load() {
      if (!supabase) return;
      const today = todayISO();
      const [studentResult, classResult, weekResult, activityResult] = await Promise.all([
        supabase.from("students").select("id", { count: "exact", head: true }),
        supabase.from("classes").select("id", { count: "exact", head: true }),
        supabase.from("attendance").select("attendance_date,status").gte("attendance_date", new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)).lte("attendance_date", today),
        supabase.from("attendance").select("attendance_date,status,students(full_name,roll_number)").order("created_at", { ascending: false }).limit(6),
      ]);
      const failed = [studentResult, classResult, weekResult, activityResult].find((result) => result.error);
      if (failed?.error) { setError(failed.error.message); setLoading(false); return; }
      const rows = weekResult.data ?? [];
      const todayCounts = { present: 0, absent: 0, late: 0, leave: 0 };
      for (const row of rows) if (row.attendance_date === today && row.status in todayCounts) todayCounts[row.status as keyof typeof todayCounts]++;
      setSummary({ students: studentResult.count ?? 0, classes: classResult.count ?? 0, ...todayCounts });
      setActivity((activityResult.data ?? []) as unknown as Activity[]);
      setChart(rows.length ? Array.from({ length: 7 }, (_, index) => {
        const date = new Date(Date.now() - (6 - index) * 86400000);
        const key = date.toISOString().slice(0, 10);
        const dayRows = rows.filter((row) => row.attendance_date === key);
        const attended = dayRows.filter((row) => row.status === "present" || row.status === "late").length;
        return { day: date.toLocaleDateString(undefined, { weekday: "short" }), percentage: dayRows.length ? Math.round((attended / dayRows.length) * 100) : 0 };
      }) : []);
      setLoading(false);
    }
    load();
  }, []);

  const percent = summary.students ? Math.round(((summary.present + summary.late) / summary.students) * 100) : 0;
  const cards = [
    { label: "Total students", value: summary.students, note: "Registered students", icon: Users, tone: "blue" },
    { label: "Present today", value: summary.present, note: `${summary.late} arrived late`, icon: CalendarCheck, tone: "green" },
    { label: "Absent today", value: summary.absent, note: `${summary.leave} on leave`, icon: CircleUserRound, tone: "orange" },
    { label: "Attendance rate", value: `${percent}%`, note: "Present + late", icon: Clock3, tone: "purple" },
  ];

  return <div>
    <PageHeading title={`${greeting}, Admin`} description={`Here is your attendance overview for ${formatDate(todayISO())}.`} />
    {error && <div className="mb-5"><Notice error>{error}</Notice></div>}
    {loading ? <div className="panel rounded-xl p-8 text-sm text-muted">Loading dashboard data…</div> : <>
      <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {cards.map(({ label, value, note, icon: Icon, tone }) => <div key={label} className="dashboard-card panel rounded-2xl p-4 shadow-card sm:p-5">
          <div className="flex items-start justify-between"><div><p className="text-[11px] font-medium text-muted sm:text-xs">{label}</p><p className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-[27px]">{value}</p></div><div className={`rounded-xl p-2.5 ${tone === "green" ? "bg-emerald-50 text-emerald-600" : tone === "orange" ? "bg-amber-50 text-amber-600" : tone === "purple" ? "bg-violet-50 text-violet-600" : "bg-blue-50 text-blue-600"}`}><Icon size={19} /></div></div>
          <p className="mt-2 text-[11px] text-muted">{note}</p>
        </div>)}
      </div>
      <div className="mt-4 grid gap-4 xl:mt-5 xl:grid-cols-[1.65fr_1fr] xl:gap-5">
        <section className="panel rounded-2xl p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between"><div><h3 className="text-sm font-bold text-ink">Attendance overview</h3><p className="mt-1 text-xs text-muted">Recorded attendance over the last 7 days</p></div><span className="rounded-md bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">Last 7 days</span></div>
          <div className="mt-5 h-[245px]">
            {chart.length > 0 ? <AttendanceChart data={chart} /> : <div className="grid h-full place-items-center text-sm text-muted">No attendance records for this week yet.</div>}
          </div>
        </section>
        <section className="panel rounded-2xl p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between"><div><h3 className="text-sm font-bold text-ink">Recent activity</h3><p className="mt-1 text-xs text-muted">Latest attendance entries</p></div><span className="text-[11px] text-muted">Updated live</span></div>
          <div className="mt-4">
            {activity.length ? activity.map((item, index) => <div key={`${item.attendance_date}-${item.students?.roll_number}-${index}`} className={`flex items-center gap-3 py-3 ${index ? "border-t border-slate-100" : ""}`}>
              <span className={`grid h-9 w-9 place-items-center rounded-full text-[10px] font-bold ${item.status === "present" ? "bg-emerald-50 text-emerald-700" : item.status === "absent" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"}`}>{item.students?.full_name?.split(/\s+/).slice(0, 2).map((part) => part[0]).join("") ?? "ST"}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-ink">{item.students?.full_name ?? "Student"}</p><p className="mt-0.5 text-[10px] text-muted">Roll {item.students?.roll_number ?? "—"} · {formatDate(item.attendance_date)}</p></div>
              <span className="text-[10px] font-semibold capitalize text-slate-500">{item.status}</span>
            </div>) : <div className="grid min-h-[210px] place-items-center text-center"><div><CalendarDays className="mx-auto text-slate-300" size={27} /><p className="mt-2 text-xs text-muted">No attendance activity yet.</p></div></div>}
          </div>
        </section>
      </div>
      <section className="mt-4 grid gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4">
        <div className="panel rounded-2xl p-4 sm:p-5"><p className="text-xs text-muted">Total classes</p><div className="mt-2 flex items-center justify-between"><p className="text-2xl font-bold">{summary.classes}</p><BookOpenPlaceholder /></div></div>
        <div className="panel rounded-2xl p-4 sm:p-5"><p className="text-xs text-muted">Today&apos;s records</p><div className="mt-2 flex items-center justify-between"><p className="text-2xl font-bold">{summary.present + summary.absent + summary.late + summary.leave}</p><p className="flex items-center gap-1 text-xs text-emerald-600"><ArrowUpRight size={14} /> Attendance entries</p></div></div>
      </section>
    </>}
  </div>;
}

function BookOpenPlaceholder() {
  return <div className="flex items-center gap-1 text-[11px] text-muted"><ArrowDownRight size={14} /> Manage classes</div>;
}
