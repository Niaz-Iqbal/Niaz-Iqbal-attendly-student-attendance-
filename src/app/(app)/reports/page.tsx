"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileText } from "lucide-react";
import type { jsPDF as JsPDFDocument } from "jspdf";
import { Notice, PageHeading, Select } from "@/components/app-shell";
import { ClassRecord, SectionRecord, Student } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { formatDate, todayISO } from "@/lib/utils";

type ReportRecord = { student_id: string; attendance_date: string; status: string };
type Counts = { present: number; absent: number; late: number; leave: number };

export default function ReportsPage() {
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [sections, setSections] = useState<SectionRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [startDate, setStartDate] = useState(`${todayISO().slice(0, 4)}-01-01`);
  const [endDate, setEndDate] = useState(todayISO());
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) return;
    Promise.all([
      supabase.from("classes").select("id,name").order("name"),
      supabase.from("sections").select("id,name,class_id").order("name"),
      supabase.from("students").select("id,full_name,roll_number,class_id,section_id,classes(name),sections(name)").order("full_name"),
    ]).then(([classResult, sectionResult, studentResult]) => {
      const fail = classResult.error ?? sectionResult.error ?? studentResult.error;
      if (fail) setError(fail.message);
      else {
        setClasses(classResult.data ?? []); setSections(sectionResult.data ?? []);
        setStudents((studentResult.data ?? []) as unknown as Student[]);
      }
      setLoading(false);
    });
  }, []);

  const reportStudents = useMemo(() => students.filter((student) => student.class_id === classId && (!sectionId || student.section_id === sectionId)), [students, classId, sectionId]);
  const filteredSections = sections.filter((section) => section.class_id === classId);

  async function generateReport() {
    if (!supabase) return;
    setError(""); setMessage("");
    if (!classId) { setError("Choose a class to generate a report."); return; }
    if (!startDate || !endDate || startDate > endDate) { setError("Select a valid date range."); return; }
    if (studentId && !reportStudents.some((student) => student.id === studentId)) { setError("Choose a student from the selected class and section."); return; }
    if (!reportStudents.length) { setError("No students found for this class and section."); return; }
    setGenerating(true);
    try {
      const { data, error: dataError } = await supabase.from("attendance").select("student_id,attendance_date,status").in("student_id", reportStudents.map((student) => student.id)).gte("attendance_date", startDate).lte("attendance_date", endDate).order("attendance_date");
      if (dataError) throw dataError;
      const { default: jsPDF } = await import("jspdf");
      const records = (data ?? []) as ReportRecord[];
      const selectedStudents = studentId ? reportStudents.filter((student) => student.id === studentId) : reportStudents;
      const reportDates = [...new Set(records.map((record) => record.attendance_date))].sort();
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      doc.setFillColor(36, 83, 196); doc.rect(0, 0, pageWidth, 32, "F");
      doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text(studentId ? "Student attendance report" : "Class attendance report", 15, 15);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(`${classes.find((item) => item.id === classId)?.name ?? "Class"}${sectionId ? ` · ${sections.find((item) => item.id === sectionId)?.name ?? ""}` : ""}   |   ${formatDate(startDate)} — ${formatDate(endDate)}`, 15, 24);
      let y = 42;
      if (studentId) {
        const student = selectedStudents[0];
        const ownRecords = records.filter((record) => record.student_id === student.id);
        const counts = countStatuses(ownRecords);
        const total = reportDates.length;
        const unrecorded = Math.max(0, total - ownRecords.length);
        doc.setTextColor(23, 36, 58); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text(student.full_name, 15, y);
        doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(`Roll number: ${student.roll_number}    Class: ${student.classes?.name ?? ""}    Section: ${student.sections?.name ?? ""}`, 15, y + 7);
        doc.text(`Total classes: ${total}    Present: ${counts.present}    Absent: ${counts.absent}    Late: ${counts.late}    Leave: ${counts.leave}    Unrecorded: ${unrecorded}    Attendance: ${total ? Math.round(((counts.present + counts.late) / total) * 100) : 0}%`, 15, y + 14);
        y += 28;
      }

      doc.setTextColor(35, 54, 83); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
      doc.text("Attendance summary", 15, y); y += 7;
      const headers = ["Student name", "Roll number", "Total classes", "Present", "Absent", "Late", "Leave", "Unrecorded", "Attendance"];
      const widths = [55, 27, 24, 22, 22, 22, 22, 26, 22];
      drawTableHeader(doc, headers, widths, y); y += 8;
      for (const student of selectedStudents) {
        if (y > 185) { doc.addPage(); y = 20; drawTableHeader(doc, headers, widths, y); y += 8; }
        const ownRecords = records.filter((record) => record.student_id === student.id);
        const counts = countStatuses(ownRecords);
        const total = reportDates.length;
        const values = [student.full_name, student.roll_number, String(total), String(counts.present), String(counts.absent), String(counts.late), String(counts.leave), String(Math.max(0, total - ownRecords.length)), `${total ? Math.round(((counts.present + counts.late) / total) * 100) : 0}%`];
        y = drawTableRow(doc, values, widths, y);
      }

      doc.addPage();
      y = 18;
      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(35, 54, 83);
      doc.text("Complete date-wise attendance", 15, y); y += 9;
      const historyHeaders = ["Date", "Student", "Roll number", "Status"];
      const historyWidths = [42, 100, 50, 45];
      drawTableHeader(doc, historyHeaders, historyWidths, y); y += 8;
      const dateRows = records.filter((record) => selectedStudents.some((student) => student.id === record.student_id));
      for (const record of dateRows) {
        if (y > 185) { doc.addPage(); y = 18; drawTableHeader(doc, historyHeaders, historyWidths, y); y += 8; }
        const student = selectedStudents.find((item) => item.id === record.student_id)!;
        y = drawTableRow(doc, [formatDate(record.attendance_date), student.full_name, student.roll_number, record.status[0].toUpperCase() + record.status.slice(1)], historyWidths, y);
      }
      if (!dateRows.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text("No attendance records were found for the selected date range.", 15, y + 2); }
      const fileSuffix = studentId ? selectedStudents[0].roll_number : (classes.find((item) => item.id === classId)?.name ?? "class").replace(/[^a-z0-9]+/gi, "-");
      doc.save(`attendance-${fileSuffix}-${startDate}-${endDate}.pdf`);
      setMessage(`PDF downloaded with ${records.length} attendance record${records.length === 1 ? "" : "s"}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not generate the report.");
    } finally { setGenerating(false); }
  }

  return <div>
    <PageHeading title="Attendance reports" description="Generate up-to-date attendance summaries and date-wise PDF histories." />
    {(message || error) && <div className="mb-4"><Notice error={Boolean(error)}>{error || message}</Notice></div>}
    <div className="grid gap-5 xl:grid-cols-[1fr_1.1fr]">
      <section className="panel rounded-xl p-5 shadow-card">
        <div className="mb-5 flex items-center gap-3"><span className="rounded-lg bg-blue-50 p-2.5 text-blue-600"><FileText size={19} /></span><div><h3 className="text-sm font-bold">Build a report</h3><p className="mt-1 text-xs text-muted">Pick the class and reporting period.</p></div></div>
        <div className="space-y-4">
          <Select label="Class" value={classId} onChange={(value) => { setClassId(value); setSectionId(""); setStudentId(""); }} options={classes.map((item) => ({ value: item.id, label: item.name }))} placeholder="Choose class" />
          <Select label="Section (optional)" value={sectionId} onChange={(value) => { setSectionId(value); setStudentId(""); }} options={filteredSections.map((item) => ({ value: item.id, label: item.name }))} />
          <Select label="Student (optional — leave empty for class report)" value={studentId} onChange={setStudentId} options={reportStudents.map((item) => ({ value: item.id, label: `${item.full_name} · ${item.roll_number}` }))} placeholder="Entire class" />
          <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold text-slate-600">Start date<input className="field mt-1.5 text-sm" type="date" max={todayISO()} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label><label className="block text-xs font-semibold text-slate-600">End date<input className="field mt-1.5 text-sm" type="date" max={todayISO()} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label></div>
          <button disabled={loading || generating || !classId} onClick={generateReport} className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><Download size={15} />{generating ? "Generating PDF…" : "Generate and download PDF"}</button>
        </div>
      </section>
      <section className="panel rounded-xl p-5 shadow-card">
        <h3 className="text-sm font-bold">What&apos;s in your report</h3><p className="mt-1 text-xs text-muted">Every download is generated from the latest saved Supabase records.</p>
        <div className="mt-5 space-y-3">
          {["Summary for each student with total classes, present, absent, late, leave, unrecorded days, and attendance rate.", "Complete date-wise history with student, roll number, date, and attendance status.", "Individual student details with class, section, date range, and their attendance totals."].map((item, index) => <div key={item} className="flex gap-3 rounded-lg bg-slate-50 p-3.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-[10px] font-bold text-blue-700">{index + 1}</span><p className="text-xs leading-5 text-slate-600">{item}</p></div>)}
        </div>
      </section>
    </div>
  </div>;
}

function countStatuses(records: ReportRecord[]): Counts {
  const counts: Counts = { present: 0, absent: 0, late: 0, leave: 0 };
  for (const record of records) if (record.status in counts) counts[record.status as keyof Counts]++;
  return counts;
}

function drawTableHeader(doc: JsPDFDocument, values: string[], widths: number[], y: number) {
  const total = widths.reduce((sum, width) => sum + width, 0);
  doc.setFillColor(241, 245, 251); doc.rect(15, y - 5, total, 8, "F"); doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(60, 75, 96);
  let x = 17;
  values.forEach((value, index) => { doc.text(value, x, y); x += widths[index]; });
}

function drawTableRow(doc: JsPDFDocument, values: string[], widths: number[], y: number) {
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(60, 75, 96);
  let x = 17;
  values.forEach((value, index) => { doc.text(doc.splitTextToSize(value, widths[index] - 4)[0] ?? "", x, y); x += widths[index]; });
  doc.setDrawColor(233, 238, 245); doc.line(15, y + 3, 292, y + 3);
  return y + 8;
}
