"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Edit3, Plus, Search, Trash2, Users } from "lucide-react";
import { Notice, PageHeading, Select } from "@/components/app-shell";
import { ClassRecord, SectionRecord, Student } from "@/lib/types";
import { supabase } from "@/lib/supabase";

type StudentForm = { full_name: string; roll_number: string; class_id: string; section_id: string };
const emptyForm: StudentForm = { full_name: "", roll_number: "", class_id: "", section_id: "" };

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [form, setForm] = useState<StudentForm>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    if (!supabase) return;
    setLoading(true);
    const [studentResult, classResult, sectionResult] = await Promise.all([
      supabase.from("students").select("id,full_name,roll_number,class_id,section_id,classes(name),sections(name)").order("full_name"),
      supabase.from("classes").select("id,name").order("name"),
      supabase.from("sections").select("id,name,class_id").order("name"),
    ]);
    const failure = studentResult.error ?? classResult.error ?? sectionResult.error;
    if (failure) setError(failure.message);
    else {
      setStudents((studentResult.data ?? []) as unknown as Student[]);
      setClasses(classResult.data ?? []);
      setSections(sectionResult.data ?? []);
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const visible = useMemo(() => students.filter((student) => {
    const text = `${student.full_name} ${student.roll_number}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (!classFilter || student.class_id === classFilter) && (!sectionFilter || student.section_id === sectionFilter);
  }), [students, query, classFilter, sectionFilter]);

  function openForm(student?: Student) {
    setError(""); setMessage("");
    if (student) {
      setEditing(student.id);
      setForm({ full_name: student.full_name, roll_number: student.roll_number, class_id: student.class_id, section_id: student.section_id });
    } else { setEditing(null); setForm(emptyForm); }
    setModal(true);
  }

  async function saveStudent(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true); setError(""); setMessage("");
    const payload = { full_name: form.full_name.trim(), roll_number: form.roll_number.trim(), class_id: form.class_id, section_id: form.section_id };
    const result = editing
      ? await supabase.from("students").update(payload).eq("id", editing)
      : await supabase.from("students").insert(payload);
    if (result.error) setError(result.error.code === "23505" ? "That roll number is already registered." : result.error.message);
    else { setModal(false); setMessage(editing ? "Student details updated." : "Student added successfully."); await load(); }
    setSaving(false);
  }

  async function removeStudent(student: Student) {
    if (!supabase || !window.confirm(`Delete ${student.full_name} (roll ${student.roll_number})? This also removes their attendance records.`)) return;
    const { error: deleteError } = await supabase.from("students").delete().eq("id", student.id);
    if (deleteError) setError(deleteError.message);
    else { setMessage("Student deleted."); await load(); }
  }

  function exportCsv() {
    const rows = [["Name", "Roll Number", "Class", "Section"], ...visible.map((student) => [student.full_name, student.roll_number, student.classes?.name ?? "", student.sections?.name ?? ""])];
    const csv = rows.map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "students.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  const availableSections = sections.filter((section) => section.class_id === form.class_id);
  const filteredSections = sections.filter((section) => !classFilter || section.class_id === classFilter);

  return <div>
    <PageHeading title="Students" description="Manage your student directory and class assignments." action={<button onClick={() => openForm()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/15 hover:bg-blue-700 sm:w-auto"><Plus size={16} /> Add student</button>} />
    {(message || error) && <div className="mb-4"><Notice error={Boolean(error)}>{error || message}</Notice></div>}
    <section className="panel rounded-xl shadow-card">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center">
        <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-2.5 text-slate-400" size={16} /><input className="field pl-9 text-sm" placeholder="Search name or roll number" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <div className="grid gap-3 sm:grid-cols-2 md:w-[380px]">
          <Select label="Class" value={classFilter} onChange={(value) => { setClassFilter(value); setSectionFilter(""); }} options={classes.map((item) => ({ value: item.id, label: item.name }))} />
          <Select label="Section" value={sectionFilter} onChange={setSectionFilter} options={filteredSections.map((item) => ({ value: item.id, label: item.name }))} />
        </div>
        <button onClick={exportCsv} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 md:w-auto"><Download size={15} /> Export CSV</button>
      </div>
      <div className="space-y-3 p-3 lg:hidden">
        {loading ? <div className="py-10 text-center text-sm text-muted">Loading students…</div> : visible.length ? visible.map((student, index) => <article key={student.id} className="rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[11px] font-bold ${index % 2 ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700"}`}>{student.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink">{student.full_name}</p><p className="mt-1 text-xs text-muted">Roll number · {student.roll_number}</p></div>
            <div className="flex shrink-0 gap-1"><button aria-label={`Edit ${student.full_name}`} onClick={() => openForm(student)} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"><Edit3 size={16} /></button><button aria-label={`Delete ${student.full_name}`} onClick={() => removeStudent(student)} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3"><span className="rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600">{student.classes?.name ?? "No class"}</span><span className="rounded-md bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-700">{student.sections?.name ?? "No section"}</span></div>
        </article>) : <div className="py-10 text-center"><Users className="mx-auto text-slate-300" size={27} /><p className="mt-2 text-sm text-muted">{students.length ? "No students match these filters." : "No students yet. Add one or import a CSV to get started."}</p></div>}
      </div>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[680px] text-left">
          <thead><tr className="bg-slate-50/70 text-[10px] uppercase tracking-wider text-slate-400"><th className="px-5 py-3 font-semibold">Student</th><th className="px-5 py-3 font-semibold">Roll number</th><th className="px-5 py-3 font-semibold">Class</th><th className="px-5 py-3 font-semibold">Section</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={5} className="py-12 text-center text-sm text-muted">Loading students…</td></tr> : visible.length ? visible.map((student, index) => <tr key={student.id} className="table-row hover:bg-slate-50/50">
              <td className="px-5 py-3.5"><div className="flex items-center gap-3"><span className={`grid h-9 w-9 place-items-center rounded-full text-[11px] font-bold ${index % 2 ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700"}`}>{student.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span><span className="text-sm font-semibold text-ink">{student.full_name}</span></div></td>
              <td className="px-5 py-3.5 text-sm text-slate-600">{student.roll_number}</td><td className="px-5 py-3.5 text-sm text-slate-600">{student.classes?.name ?? "—"}</td><td className="px-5 py-3.5 text-sm text-slate-600">{student.sections?.name ?? "—"}</td>
              <td className="px-5 py-3.5"><div className="flex justify-end gap-1"><button aria-label={`Edit ${student.full_name}`} onClick={() => openForm(student)} className="rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><Edit3 size={15} /></button><button aria-label={`Delete ${student.full_name}`} onClick={() => removeStudent(student)} className="rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button></div></td>
            </tr>) : <tr><td colSpan={5} className="py-14 text-center"><Users className="mx-auto text-slate-300" size={27} /><p className="mt-2 text-sm text-muted">{students.length ? "No students match these filters." : "No students yet. Add one or import a CSV to get started."}</p></td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-[11px] text-muted sm:px-5"><span>Showing {visible.length} of {students.length} students</span></div>
    </section>

    {modal && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="student-modal-title"><form onSubmit={saveStudent} className="max-h-[calc(100dvh-2rem)] w-full max-w-[470px] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6">
      <h3 id="student-modal-title" className="text-lg font-bold text-ink">{editing ? "Edit student" : "Add student"}</h3><p className="mt-1 text-xs text-muted">Enter the student&apos;s details and class placement.</p>
      <div className="mt-5 space-y-4">
        <label className="block text-xs font-semibold text-slate-600">Full name<input className="field mt-1.5 text-sm" required maxLength={120} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
        <label className="block text-xs font-semibold text-slate-600">Roll number<input className="field mt-1.5 text-sm" required maxLength={40} value={form.roll_number} onChange={(e) => setForm({ ...form, roll_number: e.target.value })} /></label>
        <Select label="Class" value={form.class_id} onChange={(value) => setForm({ ...form, class_id: value, section_id: "" })} options={classes.map((item) => ({ value: item.id, label: item.name }))} placeholder="Choose class" />
        <Select label="Section" value={form.section_id} onChange={(value) => setForm({ ...form, section_id: value })} options={availableSections.map((item) => ({ value: item.id, label: item.name }))} placeholder="Choose section" />
        {!classes.length && <p className="text-xs text-amber-700">Add a class and section before registering students.</p>}
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
      <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setModal(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600">Cancel</button><button disabled={saving || !classes.length} className="rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : editing ? "Save changes" : "Add student"}</button></div>
    </form></div>}
  </div>;
}
