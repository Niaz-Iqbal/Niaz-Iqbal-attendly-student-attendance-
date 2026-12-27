"use client";

import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, Database, KeyRound, ShieldCheck } from "lucide-react";
import { Notice, PageHeading } from "@/components/app-shell";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export default function SettingsPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (supabase) supabase.auth.getUser().then(({ data, error: getError }) => {
      if (getError) setError(getError.message);
      else setEmail(data.user?.email ?? "");
    });
  }, []);

  async function updatePassword(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setError(""); setMessage("");
    if (password.length < 8) { setError("Use a password with at least 8 characters."); return; }
    if (password !== confirmPassword) { setError("The password confirmation does not match."); return; }
    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) setError(updateError.message);
    else { setPassword(""); setConfirmPassword(""); setMessage("Password updated successfully."); }
    setSaving(false);
  }

  return <div>
    <PageHeading title="Settings" description="Manage your administrator account and database connection." />
    {(message || error) && <div className="mb-4"><Notice error={Boolean(error)}>{error || message}</Notice></div>}
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="panel rounded-xl p-5 shadow-card">
        <div className="mb-5 flex items-center gap-3"><span className="rounded-lg bg-blue-50 p-2.5 text-blue-600"><KeyRound size={19} /></span><div><h3 className="text-sm font-bold">Administrator account</h3><p className="mt-1 text-xs text-muted">Update your sign-in password.</p></div></div>
        <p className="mb-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Signed in as <b>{email || "Loading…"}</b></p>
        <form onSubmit={updatePassword} className="space-y-4">
          <label className="block text-xs font-semibold text-slate-600">New password<input className="field mt-1.5 text-sm" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <label className="block text-xs font-semibold text-slate-600">Confirm password<input className="field mt-1.5 text-sm" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></label>
          <button disabled={saving} className="rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{saving ? "Updating…" : "Update password"}</button>
        </form>
      </section>
      <section className="panel rounded-xl p-5 shadow-card">
        <div className="mb-5 flex items-center gap-3"><span className="rounded-lg bg-emerald-50 p-2.5 text-emerald-600"><Database size={19} /></span><div><h3 className="text-sm font-bold">Database connection</h3><p className="mt-1 text-xs text-muted">Supabase project configuration status.</p></div></div>
        <div className={`flex items-center gap-3 rounded-lg p-4 ${isSupabaseConfigured ? "bg-emerald-50" : "bg-amber-50"}`}><CheckCircle2 size={19} className={isSupabaseConfigured ? "text-emerald-600" : "text-amber-600"} /><div><p className={`text-xs font-bold ${isSupabaseConfigured ? "text-emerald-800" : "text-amber-800"}`}>{isSupabaseConfigured ? "Supabase keys configured" : "Supabase setup required"}</p><p className={`mt-1 text-[11px] ${isSupabaseConfigured ? "text-emerald-700" : "text-amber-700"}`}>{isSupabaseConfigured ? "This app is connected to its Supabase project." : "Set environment variables from .env.example to connect."}</p></div></div>
        <div className="mt-5 flex items-start gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-slate-400" /><p className="text-xs leading-5 text-muted">All application tables use authenticated access policies. Create your administrator in Supabase Authentication and keep your service-role key private; this app only uses the public anon key.</p></div>
      </section>
    </div>
  </div>;
}
