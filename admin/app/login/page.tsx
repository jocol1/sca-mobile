"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { loginEmail, supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: signError } = await supabase.auth.signInWithPassword({
      email: loginEmail(user),
      password,
    });
    if (signError || !data.user) {
      setBusy(false);
      setError("Sai tài khoản hoặc mật khẩu.");
      return;
    }
    const { data: profile } = await supabase.from("profiles").select("role, disabled_at").eq("id", data.user.id).maybeSingle();
    if (!profile || profile.role !== "admin" || profile.disabled_at) {
      await supabase.auth.signOut();
      setBusy(false);
      setError("Tài khoản không có quyền admin.");
      return;
    }
    router.replace("/");
  }

  return (
    <div className="login">
      <form className="card" onSubmit={(event) => void onSubmit(event)}>
        <div>
          <h1>Smart Contact Admin</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            Quản lý người dùng và AI.
          </p>
        </div>
        <label className="field">
          <span>Tài khoản</span>
          <input
            className="input"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            placeholder="email hoặc tên đăng nhập"
            autoComplete="username"
            required
          />
        </label>
        <label className="field">
          <span>Mật khẩu</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            autoComplete="current-password"
            required
          />
        </label>
        {error ? <div className="flash error" style={{ marginBottom: 0 }}>{error}</div> : null}
        <button className="btn" disabled={busy} type="submit">
          {busy ? "Đang vào…" : "Đăng nhập"}
        </button>
      </form>
    </div>
  );
}
