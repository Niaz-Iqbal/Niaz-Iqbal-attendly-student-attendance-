export type Student = {
  id: string;
  full_name: string;
  roll_number: string;
  class_id: string;
  section_id: string;
  classes?: { name: string } | null;
  sections?: { name: string } | null;
};

export type AttendanceStatus = "present" | "absent" | "late" | "leave";

export type AttendanceRecord = {
  id?: string;
  student_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  students?: Student;
  created_at?: string;
};

export type ClassRecord = { id: string; name: string };
export type SectionRecord = { id: string; name: string; class_id: string };

export const statusLabels: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  leave: "Leave",
};
