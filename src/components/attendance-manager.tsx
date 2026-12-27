"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, CheckCheck, Search } from "lucide-react";
import { Notice, PageHeading, Select } from "@/components/app-shell";
import { AttendanceStatus, ClassRecord, SectionRecord, Student, statusLabels } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { todayISO } from "@/lib/utils";

type AttendanceManagerProps = { history?: boolean };
type Row = Student & { status: AttendanceStatus | "" };
const statuses: AttendanceStatus[] = ["present", "absent", "late", "leave"];

export default function AttendanceManager({ history = false }: AttendanceManagerProps) {
  const searchParams = useSearchParams();
  const [date, setDate] = useState(searchParams.get("date") || todayISO());
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [query, setQuery] = useState("");
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [savedSummary, setSavedSummary] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    Promise.all([supabase.from("classes").select("id,name").order("name"), supabase.from("sections").select("id,name,class_id").order("name")]).then(([classResult, sectionResult]) => {
      if (classResult.error || sectionResult.error) setError(classResult.error?.message ?? sectionResult.error?.message ?? "Could not load class options.");
      else { setClasses(classResult.data ?? []); setSections(sectionResult.data ?? []); }
    });
  }, []);

  const loadRecords = useCallback(async () => {
    if (!supabase) return;
    if (!history && (!classId || !sectionId)) { setRows([]); setLoading(false); return; }
    setLoading(true); setError(""); setMessage(""); setSavedSummary(false);
    let studentQuery = supabase.from("students").select("id,full_name,roll_number,class_id,section_id,classes(name),sections(name)").order("roll_number");
    if (classId) studentQuery = studentQuery.eq("class_id", classId);
    if (sectionId) studentQuery = studentQuery.eq("section_id", sectionId);
    const [studentResult, attendanceResult] = await Promise.all([
      studentQuery,
      supabase.from("attendance").select("student_id,status").eq("attendance_date", date),
    ]);
    if (studentResult.error || attendanceResult.error) {
      setError(studentResult.error?.message ?? attendanceResult.error?.message ?? "Could not load attendance.");
      setLoading(false); return;
    }
    const statusesByStudent = new Map((attendanceResult.data ?? []).map((item) => [item.student_id, item.status as AttendanceStatus]));
    setRows(((studentResult.data ?? []) as unknown as Student[]).map((student) => ({ ...student, status: statusesByStudent.get(student.id) ?? "" })));
    setLoading(false);
  }, [date, classId, sectionId, history]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const visibleRows = useMemo(() => rows.filter((row) => `${row.full_name} ${row.roll_number}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);
  const summary = rows.reduce((acc, row) => { if (row.status) acc[row.status]++; return acc; }, { present: 0, absent: 0, late: 0, leave: 0 });
  const sectionsForClass = sections.filter((section) => !classId || section.class_id === classId);
  const percentage = rows.length ? Math.round(((summary.present + summary.late) / rows.length) * 100) : 0;
  const allMarked = rows.every((row) => Boolean(row.status));

  function setStatus(studentId: string, status: AttendanceStatus) {
    setRows((current) => current.map((row) => row.id === studentId ? { ...row, status } : row));
    setSavedSummary(false);
  }
  function markAllPresent() {
    setRows((current) => current.map((row) => ({ ...row, status: "present" })));
    setSavedSummary(false);
  }

  async function saveAttendance() {
    if (!supabase) return;
    if (!history && !allMarked) { setError("Mark every student before saving attendance."); return; }
    const payload = rows.filter((row) => row.status).map((row) => ({ student_id: row.id, attendance_date: date, status: row.status }));
    if (!payload.length) { setError("There are no attendance changes to save."); return; }
    setSaving(true); setError(""); setMessage("");
    const { error: saveError } = await supabase.from("attendance").upsert(payload, { onConflict: "student_id,attendance_date" });
    if (saveError) setError(saveError.message);
    else {
      setMessage(history ? "Attendance changes saved successfully." : "Attendance saved successfully.");
      setSavedSummary(true);
    }
    setSaving(false);
  }

  return <div>
    <PageHeading title={history ? "Attendance history" : "Daily attendance"} description={history ? "Review and update attendance for any date." : "Choose a class and mark each student’s attendance."} />
    {(message || error) && <div className="mb-4"><Notice error={Boolean(error)}>{error || message}</Notice></div>}
    <section className="panel rounded-xl p-4 shadow-card md:p-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="block text-xs font-semibold text-slate-600">Attendance date<input className="field mt-1.5 text-sm" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></label>
        <Select label="Class" value={classId} onChange={(value) => { setClassId(value); setSectionId(""); }} options={classes.map((item) => ({ value: item.id, label: item.name }))} />
        <Select label="Section" value={sectionId} onChange={setSectionId} options={sectionsForClass.map((item) => ({ value: item.id, label: item.name }))} />
        <div className="relative self-end"><Search className="absolute left-3 top-3 text-slate-400" size={15} /><input className="field pl-9 text-sm" placeholder="Search students" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      </div>
      {!history && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><p className="text-xs text-muted">Attendance has a unique record per student and date. Saving updates existing records.</p><button disabled={!rows.length || loading} onClick={markAllPresent} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><CheckCheck size={15} /> Mark all present</button></div>}
    </section>

    <section className="panel mt-5 overflow-hidden rounded-xl shadow-card">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center"><div><h3 className="text-sm font-bold">{classId ? classes.find((item) => item.id === classId)?.name : "All classes"}{sectionId ? ` · ${sections.find((item) => item.id === sectionId)?.name}` : ""}</h3><p className="mt-1 text-xs text-muted">{date} · {rows.length} students</p></div><button onClick={saveAttendance} disabled={saving || loading || !rows.length} className="flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"><Check size={15} />{saving ? "Saving…" : "Save attendance"}</button></div>
      <div className="space-y-3 p-3 lg:hidden">
        {loading ? <div className="py-10 text-center text-sm text-muted">Loading attendance…</div> : !history && (!classId || !sectionId) ? <div className="py-10 text-center text-sm text-muted">Choose a class and section to load the student list.</div> : visibleRows.length ? visibleRows.map((row) => <article key={row.id} className="rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">{row.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink">{row.full_name}</p><p className="mt-1 text-xs text-muted">Roll {row.roll_number} · {row.classes?.name ?? "—"} / {row.sections?.name ?? "—"}</p></div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {statuses.map((status) => <button key={status} onClick={() => setStatus(row.id, status)} aria-pressed={row.status === status} className={`min-h-11 rounded-lg px-2 py-2 text-xs font-semibold ${statusTone(status, row.status === status)}`}>{statusLabels[status]}</button>)}
          </div>
        </article>) : <div className="py-10 text-center text-sm text-muted">{rows.length ? "No students match your search." : "No students found for these filters."}</div>}
      </div>
      <div className="hidden overflow-x-auto lg:block"><table className="w-full min-w-[760px] text-left">
        <thead className="bg-slate-50/70 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">Student</th><th className="px-5 py-3">Roll number</th><th className="px-5 py-3">Class / section</th><th className="px-5 py-3">Attendance status</th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan={4} className="py-12 text-center text-sm text-muted">Loading attendance…</td></tr> : !history && (!classId || !sectionId) ? <tr><td colSpan={4} className="py-12 text-center text-sm text-muted">Choose a class and section to load the student list.</td></tr> : visibleRows.length ? visibleRows.map((row) => <tr key={row.id} className="table-row"><td className="px-5 py-3.5 text-sm font-semibold">{row.full_name}</td><td className="px-5 py-3.5 text-sm text-slate-600">{row.roll_number}</td><td className="px-5 py-3.5 text-xs text-slate-600">{row.classes?.name ?? "—"} · {row.sections?.name ?? "—"}</td><td className="px-5 py-3"><div className="flex gap-1.5">{statuses.map((status) => <button key={status} onClick={() => setStatus(row.id, status)} aria-pressed={row.status === status} className={`rounded-md px-2.5 py-1.5 text-[10px] font-semibold ${statusTone(status, row.status === status)}`}>{statusLabels[status]}</button>)}</div></td></tr>) : <tr><td colSpan={4} className="py-12 text-center text-sm text-muted">{rows.length ? "No students match your search." : "No students found for these filters."}</td></tr>}
        </tbody>
      </table></div>
      {!loading && rows.length > 0 && <div className="grid grid-cols-2 gap-3 border-t border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-5">
        <div><p className="text-[10px] text-muted">Students</p><p className="mt-1 text-sm font-bold">{rows.length}</p></div>
        {statuses.map((status) => <div key={status}><p className="text-[10px] text-muted">{statusLabels[status]}</p><p className="mt-1 text-sm font-bold">{summary[status]}</p></div>)}
      </div>}
    </section>
    {savedSummary && <section className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4"><h3 className="text-sm font-bold text-emerald-900">Attendance saved</h3><p className="mt-2 text-xs text-emerald-800">Total students: {rows.length} · Present: {summary.present} · Absent: {summary.absent} · Late: {summary.late} · Leave: {summary.leave} · Attendance: {percentage}%</p></section>}
  </div>;
}

function statusTone(status: AttendanceStatus, selected: boolean) {
  if (!selected) return "bg-slate-50 text-slate-600 hover:bg-slate-100";
  if (status === "present") return "bg-emerald-100 text-emerald-800";
  if (status === "absent") return "bg-red-100 text-red-700";
  if (status === "late") return "bg-amber-100 text-amber-800";
  return "bg-violet-100 text-violet-800";
}
