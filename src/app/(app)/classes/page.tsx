"use client";

import { FormEvent, useEffect, useState } from "react";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { Notice, PageHeading } from "@/components/app-shell";
import { ClassRecord, SectionRecord } from "@/lib/types";
import { supabase } from "@/lib/supabase";

export default function ClassesPage() {
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);
  const [newClass, setNewClass] = useState("");
  const [newSection, setNewSection] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!supabase) return;
    const [classResult, sectionResult] = await Promise.all([supabase.from("classes").select("id,name").order("name"), supabase.from("sections").select("id,name,class_id").order("name")]);
    if (classResult.error || sectionResult.error) setError(classResult.error?.message ?? sectionResult.error?.message ?? "Could not load classes.");
    else {
      setClasses(classResult.data ?? []); setSections(sectionResult.data ?? []);
      if (!selectedClass && classResult.data?.[0]) setSelectedClass(classResult.data[0].id);
      else if (selectedClass && !classResult.data?.some((item) => item.id === selectedClass)) setSelectedClass(classResult.data?.[0]?.id ?? "");
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function addClass(event: FormEvent) {
    event.preventDefault(); if (!supabase) return;
    const { error: addError } = await supabase.from("classes").insert({ name: newClass.trim() });
    if (addError) setError(addError.code === "23505" ? "This class already exists." : addError.message);
    else { setNewClass(""); setError(""); setMessage("Class added."); await load(); }
  }
  async function addSection(event: FormEvent) {
    event.preventDefault(); if (!supabase || !selectedClass) return;
    const { error: addError } = await supabase.from("sections").insert({ name: newSection.trim(), class_id: selectedClass });
    if (addError) setError(addError.code === "23505" ? "This section already exists in this class." : addError.message);
    else { setNewSection(""); setError(""); setMessage("Section added."); await load(); }
  }
  async function renameClass(item: ClassRecord) {
    const name = window.prompt("Update class name", item.name)?.trim();
    if (!name || name === item.name || !supabase) return;
    const { error: updateError } = await supabase.from("classes").update({ name }).eq("id", item.id);
    if (updateError) setError(updateError.code === "23505" ? "This class name already exists." : updateError.message);
    else { setError(""); setMessage("Class updated."); await load(); }
  }
  async function renameSection(item: SectionRecord) {
    const name = window.prompt("Update section name", item.name)?.trim();
    if (!name || name === item.name || !supabase) return;
    const { error: updateError } = await supabase.from("sections").update({ name }).eq("id", item.id);
    if (updateError) setError(updateError.code === "23505" ? "This section already exists in this class." : updateError.message);
    else { setError(""); setMessage("Section updated."); await load(); }
  }
  async function remove(table: "classes" | "sections", id: string, label: string) {
    if (!supabase || !window.confirm(`Delete ${label}?`)) return;
    const { error: deleteError } = await supabase.from(table).delete().eq("id", id);
    if (deleteError) setError(deleteError.message);
    else { setError(""); setMessage(`${label} deleted.`); await load(); }
  }

  const classSections = sections.filter((section) => section.class_id === selectedClass);
  return <div>
    <PageHeading title="Classes & sections" description="Organize students into classes and sections." />
    {(message || error) && <div className="mb-4"><Notice error={Boolean(error)}>{error || message}</Notice></div>}
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="panel rounded-xl p-5 shadow-card">
        <div className="mb-5 flex items-center gap-3"><span className="rounded-lg bg-blue-50 p-2.5 text-blue-600"><BookOpen size={19} /></span><div><h3 className="text-sm font-bold">Classes</h3><p className="mt-1 text-xs text-muted">Create and maintain class groups.</p></div></div>
        <form onSubmit={addClass} className="mb-4 flex gap-2"><input className="field text-sm" required maxLength={80} placeholder="e.g. BS Computer Science" value={newClass} onChange={(e) => setNewClass(e.target.value)} /><button className="flex shrink-0 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold text-white"><Plus size={15} /> Add</button></form>
        <div className="divide-y divide-slate-100">
          {loading ? <p className="py-8 text-center text-sm text-muted">Loading…</p> : classes.length ? classes.map((item) => <div key={item.id} className="flex items-center justify-between gap-2 py-2"><button onClick={() => setSelectedClass(item.id)} className={`min-h-10 min-w-0 flex-1 text-left text-sm font-semibold ${selectedClass === item.id ? "text-blue-700" : "text-slate-700"}`}>{item.name}<span className="ml-2 text-[10px] font-normal text-muted">{sections.filter((section) => section.class_id === item.id).length} sections</span></button><div className="flex shrink-0 gap-1"><button aria-label="Rename class" onClick={() => renameClass(item)} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"><Pencil size={15} /></button><button aria-label="Delete class" onClick={() => remove("classes", item.id, item.name)} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button></div></div>) : <p className="py-8 text-center text-sm text-muted">No classes added yet.</p>}
        </div>
      </section>
      <section className="panel rounded-xl p-5 shadow-card">
        <div className="mb-5"><h3 className="text-sm font-bold">Sections</h3><p className="mt-1 text-xs text-muted">Sections belong to a class.</p></div>
        <form onSubmit={addSection} className="mb-4 space-y-2.5">
          <select className="field text-sm" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} required><option value="">Choose class</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <div className="flex gap-2"><input className="field text-sm" required maxLength={80} placeholder="e.g. Section A" value={newSection} onChange={(e) => setNewSection(e.target.value)} /><button disabled={!selectedClass} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold text-white disabled:opacity-50"><Plus size={15} /> Add</button></div>
        </form>
        {!selectedClass ? <p className="py-8 text-center text-sm text-muted">Select or add a class first.</p> : classSections.length ? <div className="divide-y divide-slate-100">{classSections.map((section) => <div key={section.id} className="flex items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1 text-sm font-medium">{section.name}</span><div className="flex shrink-0 gap-1"><button aria-label="Rename section" onClick={() => renameSection(section)} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"><Pencil size={15} /></button><button aria-label="Delete section" onClick={() => remove("sections", section.id, section.name)} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button></div></div>)}</div> : <p className="py-8 text-center text-sm text-muted">No sections in this class yet.</p>}
      </section>
    </div>
  </div>;
}
