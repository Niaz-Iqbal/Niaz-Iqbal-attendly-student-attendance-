"use client";

import {
  BarChart3, BookOpen, CalendarDays, ClipboardCheck, FileText,
  GraduationCap, LayoutDashboard, LogOut, Menu, Moon, ShieldCheck,
  Settings, Sun, Upload, Users, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

const links = [
  { href: "/dashboard", title: "Dashboard", icon: LayoutDashboard },
  { href: "/students", title: "Students", icon: Users },
  { href: "/import", title: "Import students", icon: Upload },
  { href: "/classes", title: "Classes & sections", icon: BookOpen },
  { href: "/attendance", title: "Daily attendance", icon: ClipboardCheck },
  { href: "/history", title: "Attendance history", icon: FileText },
  { href: "/calendar", title: "Calendar", icon: CalendarDays },
  { href: "/reports", title: "Reports", icon: BarChart3 },
  { href: "/settings", title: "Settings", icon: Settings },
];

const SESSION_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const SESSION_ACTIVITY_KEY = "attendly-last-activity";
const SESSION_ACTIVITY_STORAGE_INTERVAL_MS = 10 * 1000;

function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) setError(signInError.message);
    setBusy(false);
  }

  return (
    <main className="login-surface relative flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="login-card relative w-full max-w-[430px] rounded-3xl border border-white/80 bg-white/95 p-6 shadow-[0_24px_70px_rgba(27,48,92,0.12)] backdrop-blur-xl sm:p-9">
        <div className="mb-8 flex items-center gap-3.5">
          <div className="rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-700 p-3 text-white shadow-lg shadow-blue-600/20"><GraduationCap size={22} /></div>
          <div><p className="text-[16px] font-bold tracking-tight text-ink">Attendly</p><p className="mt-0.5 text-xs text-muted">Student attendance</p></div>
        </div>
        {!isSupabaseConfigured ? (
          <div>
            <h1 className="text-xl font-bold text-ink">Connect your database</h1>
            <p className="mt-2 text-sm leading-6 text-muted">Add your Supabase project URL and anon key to <code className="rounded bg-slate-100 px-1">.env.local</code>, then restart the app. Follow the setup guide in README.md.</p>
          </div>
        ) : (
          <>
            <div className="mb-7">
              <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-blue-700"><ShieldCheck size={12} /> Admin portal</span>
              <h1 className="text-[26px] font-bold tracking-tight text-ink">Welcome back</h1>
              <p className="mt-1.5 text-sm text-muted">Sign in to manage your attendance.</p>
            </div>
            <form onSubmit={submit} className="space-y-4">
              <label className="block text-xs font-semibold text-slate-600">Email<input className="field mt-1.5 text-sm font-normal" type="email" required autoComplete="username" placeholder="admin@school.edu" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label className="block text-xs font-semibold text-slate-600">Password<input className="field mt-1.5 text-sm font-normal" type="password" required autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
              {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
              <button disabled={busy} className="mt-2 min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60">{busy ? "Signing in..." : "Sign in to Attendly"}</button>
            </form>
          </>
        )}
        <p className="mt-7 flex items-center justify-center gap-1.5 text-[11px] text-muted"><ShieldCheck size={13} className="text-emerald-600" /> Secure administrator access</p>
      </div>
    </main>
  );
}

export function AppShell({ children, title }: { children: ReactNode; title: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    setDarkMode(localStorage.getItem("attendly-dark-mode") === "true");
    if (!supabase) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setAuthenticated(Boolean(data.session));
      setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthenticated(Boolean(session));
      if (!session) localStorage.removeItem(SESSION_ACTIVITY_KEY);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    const client = supabase;
    if (!client) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const now = Date.now();
    const storedActivity = Number(localStorage.getItem(SESSION_ACTIVITY_KEY));
    let lastActivity = Number.isFinite(storedActivity) && storedActivity > 0 && storedActivity <= now ? storedActivity : now;
    let lastPersistedActivity = lastActivity;
    let signingOut = false;

    if (storedActivity !== lastActivity) localStorage.setItem(SESSION_ACTIVITY_KEY, String(lastActivity));

    function syncLastActivity() {
      const stored = Number(localStorage.getItem(SESSION_ACTIVITY_KEY));
      if (Number.isFinite(stored) && stored > lastActivity && stored <= Date.now()) {
        lastActivity = stored;
        lastPersistedActivity = stored;
      }
    }

    async function expireSession() {
      if (signingOut) return;
      syncLastActivity();
      if (Date.now() - lastActivity < SESSION_IDLE_TIMEOUT_MS) {
        timer = setTimeout(checkIdleTimeout, SESSION_IDLE_TIMEOUT_MS - (Date.now() - lastActivity));
        return;
      }
      signingOut = true;
      let signOutError: string | null = null;
      try {
        const { error } = await client!.auth.signOut();
        if (error) signOutError = error.message;
      } catch (error) {
        signOutError = error instanceof Error ? error.message : String(error);
      }
      if (signOutError !== null) {
        window.alert(`Could not sign out after inactivity: ${signOutError}`);
        signingOut = false;
        lastActivity = Date.now();
        lastPersistedActivity = lastActivity;
        localStorage.setItem(SESSION_ACTIVITY_KEY, String(lastActivity));
        timer = setTimeout(checkIdleTimeout, SESSION_IDLE_TIMEOUT_MS);
      } else {
        localStorage.removeItem(SESSION_ACTIVITY_KEY);
        router.replace("/");
      }
    }

    function checkIdleTimeout() {
      syncLastActivity();
      const remaining = SESSION_IDLE_TIMEOUT_MS - (Date.now() - lastActivity);
      if (remaining <= 0) {
        void expireSession();
        return;
      }
      timer = setTimeout(checkIdleTimeout, remaining);
    }

    function recordActivity() {
      if (signingOut) return;
      syncLastActivity();
      const now = Date.now();
      if (now - lastActivity >= SESSION_IDLE_TIMEOUT_MS) {
        void expireSession();
        return;
      }
      lastActivity = now;
      if (now - lastPersistedActivity >= SESSION_ACTIVITY_STORAGE_INTERVAL_MS) {
        localStorage.setItem(SESSION_ACTIVITY_KEY, String(now));
        lastPersistedActivity = now;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") recordActivity();
    }

    const activityEvents = ["pointerdown", "pointermove", "keydown", "touchstart", "scroll"];
    activityEvents.forEach((event) => window.addEventListener(event, recordActivity, { passive: true }));
    document.addEventListener("visibilitychange", handleVisibilityChange);
    syncLastActivity();
    if (Date.now() - lastActivity < SESSION_IDLE_TIMEOUT_MS) {
      lastActivity = Date.now();
      lastPersistedActivity = lastActivity;
      localStorage.setItem(SESSION_ACTIVITY_KEY, String(lastActivity));
    }
    checkIdleTimeout();

    return () => {
      if (timer) clearTimeout(timer);
      activityEvents.forEach((event) => window.removeEventListener(event, recordActivity));
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [authenticated, router]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark-mode", darkMode);
    localStorage.setItem("attendly-dark-mode", String(darkMode));
  }, [darkMode]);

  async function logout() {
    const { error } = await supabase!.auth.signOut();
    if (error) window.alert(`Could not sign out: ${error.message}`);
    else {
      localStorage.removeItem(SESSION_ACTIVITY_KEY);
      router.push("/");
    }
  }

  if (!ready) return <div className="min-h-screen grid place-items-center text-sm text-muted">Loading your workspace…</div>;
  if (!authenticated || !supabase) return <LoginScreen />;

  return (
    <div className="min-h-[100svh] bg-canvas text-ink md:flex">
      {menuOpen && <button aria-label="Close navigation" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 bg-slate-950/35 backdrop-blur-[2px] md:hidden" />}
      <aside className={`app-sidebar fixed inset-y-0 left-0 z-40 flex w-[min(84vw,280px)] flex-col border-r border-slate-800 bg-[#111a2e] text-white md:static md:w-[248px] md:translate-x-0 ${menuOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"}`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <Link href="/dashboard" className="flex items-center gap-3">
            <span className="rounded-xl bg-gradient-to-br from-blue-500 to-indigo-700 p-2 text-white shadow-sm shadow-blue-600/20"><GraduationCap size={20} /></span>
            <span><b className="block text-[15px] tracking-tight">Attendly</b><small className="text-xs text-slate-400">Attendance system</small></span>
          </Link>
          <button onClick={() => setMenuOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white md:hidden"><X size={20} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[.15em] text-slate-500">Workspace</p>
          {links.map(({ href, title: linkTitle, icon: Icon }) => {
            const active = pathname === href || (href === "/dashboard" && pathname === "/");
            return <Link key={href} href={href} onClick={() => setMenuOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${active ? "bg-blue-500/15 text-blue-200 ring-1 ring-inset ring-blue-400/20" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}><Icon size={17} strokeWidth={1.8} />{linkTitle}</Link>;
          })}
        </nav>
        <div className="m-3 rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
          <p className="text-xs font-semibold text-white">Need a hand?</p>
          <p className="mt-1 text-[11px] leading-5 text-slate-400">Check the project README for setup and usage help.</p>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="app-header sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-100 bg-white/95 px-5 shadow-[0_2px_12px_rgba(30,50,90,0.025)] backdrop-blur md:px-8">
          <div className="flex items-center gap-3">
            <button aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-slate-100 md:hidden"><Menu size={21} /></button>
            <div><p className="text-[11px] text-muted">Workspace / {title}</p><h1 className="mt-0.5 text-[16px] font-bold text-ink">{title}</h1></div>
          </div>
          <div className="flex items-center gap-2">
            <button aria-label="Toggle dark mode" onClick={() => setDarkMode((value) => !value)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button onClick={logout} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"><LogOut size={15} /><span className="hidden sm:inline">Sign out</span></button>
            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 sm:flex">AD</div>
          </div>
        </header>
        <main key={pathname} className="app-main page-enter mx-auto max-w-[1440px] p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="mb-5 flex flex-col justify-between gap-3.5 sm:mb-6 sm:flex-row sm:items-end"><div><h2 className="text-lg font-bold tracking-tight text-ink sm:text-xl">{title}</h2>{description && <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">{description}</p>}</div>{action}</div>;
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p role="status" className={`rounded-lg px-3.5 py-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{children}</p>;
}

export function Select({ label, value, onChange, options, placeholder }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; placeholder?: string }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<select className="field mt-1.5 text-sm font-normal" value={value} onChange={(event) => onChange(event.target.value)}><option value="">{placeholder ?? `All ${label.toLowerCase()}`}</option>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
}
