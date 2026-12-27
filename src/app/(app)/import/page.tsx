"use client";

import Papa from "papaparse";
import { ChangeEvent, useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { Notice, PageHeading } from "@/components/app-shell";
import { supabase } from "@/lib/supabase";

type ParsedStudent = { row: number; name: string; roll: string; className: string; section: string; errors: string[] };

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function downloadTemplate() {
  const blob = new Blob(["Name,Roll Number,Class,Section\r\nAli,101,BSSE,Section A\r\n"], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = "student-import-template.csv"; anchor.click(); URL.revokeObjectURL(url);
}

export default function ImportPage() {
  const [records, setRecords] = useState<ParsedStudent[]>([]);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function parseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setRecords([]); setError(""); setMessage(""); setFileName(file.name); setLoading(true);
    if (!file.name.toLowerCase().endsWith(".csv")) { setError("Please select a .csv file."); setLoading(false); return; }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: async (result) => {
        const headers = Object.keys(result.data[0] ?? {}).map(normalizeHeader);
        const has = (choices: string[]) => choices.some((choice) => headers.includes(choice));
        if (!has(["name", "fullname", "studentname"]) || !has(["rollnumber", "rollno", "roll", "studentid"]) || !has(["class", "classname"]) || !has(["section", "sectionname"])) {
          setError("Required columns: Name, Roll Number, Class, and Section. Please use the template."); setLoading(false); return;
        }
        const get = (row: Record<string, string>, names: string[]) => {
          const key = Object.keys(row).find((candidate) => names.includes(normalizeHeader(candidate)));
          return key ? String(row[key] ?? "").trim() : "";
        };
        const mapped = result.data.map((row, index) => {
          const name = get(row, ["name", "fullname", "studentname"]);
          const roll = get(row, ["rollnumber", "rollno", "roll", "studentid"]);
          const className = get(row, ["class", "classname"]);
          const section = get(row, ["section", "sectionname"]);
          const errors: string[] = [];
          if (!name) errors.push("Name is required");
          if (!roll) errors.push("Roll number is required");
          if (!className) errors.push("Class is required");
          if (!section) errors.push("Section is required");
          if (name.length > 120) errors.push("Name exceeds 120 characters");
          if (roll.length > 40) errors.push("Roll number exceeds 40 characters");
          return { row: index + 2, name, roll, className, section, errors };
        });
        const withRoll = new Map<string, number>();
        mapped.forEach((item) => {
          const key = item.roll.toLowerCase();
          if (key && withRoll.has(key)) {
            item.errors.push(`Duplicate roll number (also row ${withRoll.get(key)})`);
          } else if (key) withRoll.set(key, item.row);
        });
        if (supabase) {
          const existing = await supabase.from("students").select("roll_number");
          if (existing.error) setError(`Could not check existing roll numbers: ${existing.error.message}`);
          else {
            const existingRolls = new Set((existing.data ?? []).map((item) => item.roll_number.trim().toLowerCase()));
            for (const item of mapped) if (item.roll && existingRolls.has(item.roll.toLowerCase())) item.errors.push("Roll number already exists");
          }
        }
        if (result.errors.length) setError(`CSV parsing found ${result.errors.length} issue(s). Check the preview and correct the file if needed.`);
        setRecords(mapped); setLoading(false);
      },
      error: (parseError) => { setError(parseError.message); setLoading(false); },
    });
  }

  async function importValid() {
    if (!supabase) return;
    const valid = records.filter((row) => row.errors.length === 0);
    if (!valid.length) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const classesByName = new Map<string, string>();
      const classNames = [...new Set(valid.map((item) => item.className))];
      for (const name of classNames) {
        let { data, error: lookupError } = await supabase.from("classes").select("id,name").ilike("name", name).maybeSingle();
        if (lookupError) throw lookupError;
        if (!data) {
          const inserted = await supabase.from("classes").insert({ name }).select("id,name").single();
          if (inserted.error) {
            if (inserted.error.code !== "23505") throw inserted.error;
            const retry = await supabase.from("classes").select("id,name").ilike("name", name).single();
            if (retry.error) throw retry.error;
            data = retry.data;
          } else data = inserted.data;
        }
        classesByName.set(name.toLowerCase(), data.id);
      }
      const studentRows: { full_name: string; roll_number: string; class_id: string; section_id: string }[] = [];
      for (const row of valid) {
        const classId = classesByName.get(row.className.toLowerCase());
        if (!classId) throw new Error(`Could not resolve class ${row.className}.`);
        let { data: section, error: sectionLookupError } = await supabase.from("sections").select("id").eq("class_id", classId).ilike("name", row.section).maybeSingle();
        if (sectionLookupError) throw sectionLookupError;
        if (!section) {
          const inserted = await supabase.from("sections").insert({ name: row.section, class_id: classId }).select("id").single();
          if (inserted.error) {
            if (inserted.error.code !== "23505") throw inserted.error;
            const retry = await supabase.from("sections").select("id").eq("class_id", classId).ilike("name", row.section).single();
            if (retry.error) throw retry.error;
            section = retry.data;
          } else section = inserted.data;
        }
        studentRows.push({ full_name: row.name, roll_number: row.roll, class_id: classId, section_id: section.id });
      }
      const { error: insertError } = await supabase.from("students").insert(studentRows);
      if (insertError) throw new Error(insertError.code === "23505" ? "A roll number was registered by another user while this import was running. Refresh the file preview and retry." : insertError.message);
      setMessage(`Successfully imported ${studentRows.length} student${studentRows.length === 1 ? "" : "s"}.`);
      setRecords([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Import failed unexpectedly.");
    } finally { setSaving(false); }
  }

  const validCount = records.filter((row) => !row.errors.length).length;
  const invalidCount = records.length - validCount;
  return <div>
    <PageHeading title="Import students" description="Upload a CSV, review every row, and import verified student records." action={<button onClick={downloadTemplate} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"><Download size={15} /> Download template</button>} />
    {(message || error) && <div className="mb-4"><Notice error={Boolean(error)}>{error || message}</Notice></div>}
    <section className="panel rounded-xl p-6 shadow-card">
      <label htmlFor="student-csv" className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-5 py-10 text-center hover:border-blue-300">
        <span className="rounded-xl bg-blue-50 p-3 text-blue-600"><Upload size={23} /></span>
        <span className="mt-3 text-sm font-semibold text-ink">{loading ? "Reading CSV…" : fileName || "Choose a CSV file to upload"}</span>
        <span className="mt-1 text-xs text-muted">CSV file with Name, Roll Number, Class and Section columns</span>
        <input id="student-csv" type="file" accept=".csv,text/csv" className="sr-only" onChange={parseFile} />
      </label>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-slate-50 p-3.5"><p className="text-[11px] text-muted">Rows detected</p><p className="mt-1 text-lg font-bold">{records.length}</p></div>
        <div className="rounded-lg bg-emerald-50/70 p-3.5"><p className="text-[11px] text-emerald-700">Ready to import</p><p className="mt-1 text-lg font-bold text-emerald-800">{validCount}</p></div>
        <div className="rounded-lg bg-red-50/70 p-3.5"><p className="text-[11px] text-red-700">Needs attention</p><p className="mt-1 text-lg font-bold text-red-800">{invalidCount}</p></div>
      </div>
    </section>
    {records.length > 0 && <section className="panel mt-5 overflow-hidden rounded-xl shadow-card">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center"><div><h3 className="text-sm font-bold">Import preview</h3><p className="mt-1 text-xs text-muted">Rows marked with errors will be skipped.</p></div><button disabled={saving || validCount === 0} onClick={importValid} className="rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? "Importing…" : `Import ${validCount} valid student${validCount === 1 ? "" : "s"}`}</button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[790px] text-left text-xs">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-4 py-3">CSV row</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Roll number</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Section</th><th className="px-4 py-3">Validation</th></tr></thead>
        <tbody>{records.map((item, index) => <tr key={`${item.row}-${index}`} className="table-row"><td className="px-4 py-3 text-muted">{item.row}</td><td className="px-4 py-3 font-medium">{item.name || "—"}</td><td className="px-4 py-3">{item.roll || "—"}</td><td className="px-4 py-3">{item.className || "—"}</td><td className="px-4 py-3">{item.section || "—"}</td><td className="px-4 py-3">{item.errors.length ? <span className="text-red-600">{item.errors.join("; ")}</span> : <span className="text-emerald-700">Ready</span>}</td></tr>)}</tbody>
      </table></div>
    </section>}
    {!records.length && <div className="mt-5 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4"><FileSpreadsheet className="mt-0.5 shrink-0 text-blue-600" size={18} /><div><p className="text-xs font-semibold text-blue-900">Import safely</p><p className="mt-1 text-xs leading-5 text-blue-800">Duplicate roll numbers already in the database, and repeated roll numbers in the file, are flagged before import. Classes and sections found in the CSV are created when needed.</p></div></div>}
  </div>;
}
