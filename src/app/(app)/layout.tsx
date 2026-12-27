"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "@/components/app-shell";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/students": "Students",
  "/import": "Import students",
  "/classes": "Classes & sections",
  "/attendance": "Daily attendance",
  "/history": "Attendance history",
  "/calendar": "Attendance calendar",
  "/reports": "Reports",
  "/settings": "Settings",
};

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  return <AppShell title={pageTitles[pathname] ?? "Dashboard"}>{children}</AppShell>;
}
