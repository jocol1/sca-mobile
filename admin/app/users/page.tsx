"use client";

import { useEffect, useState, type FormEvent } from "react";
import { RequireAdmin } from "@/components/RequireAdmin";
import { adminApi, type Profile } from "@/lib/api";

export default function UsersPage() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);

  async function reload() {
    const data = await adminApi.users();
    setUsers(data.users);
  }

  useEffect(() => {
    let alive = true;
    adminApi.users().then(
      (data) => alive && setUsers(data.users),
      (err: Error) => alive && setError(err.message),
    );
    return () => {
      alive = false;
    };
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await adminApi.createUser({
        email,
        password,
        display_name: displayName.trim() || undefined,
      });
      setEmail("");
      setPassword("");
      setDisplayName("");
      setMessage("Đã tạo tài khoản (mật khẩu lưu trên Auth).");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được");
    } finally {
      setBusy(false);
    }
  }

  async function run(action: () => Promise<unknown>, okText: string) {
    setError(null);
    setMessage(null);
    try {
      await action();
      setMessage(okText);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Thao tác thất bại");
    }
  }

  return (
    <RequireAdmin>
      <div className="page-head">
        <h1>Người dùng</h1>
        <p>Tạo tài khoản đăng nhập app. Mật khẩu lưu hash trên Supabase Auth.</p>
      </div>

      <form className="card form-grid" style={{ marginBottom: 16 }} onSubmit={(event) => void onCreate(event)}>
        <label className="field">
          <span>Tài khoản / email</span>
          <input
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="vd. an hoặc an@…"
            required
          />
        </label>
        <label className="field">
          <span>Mật khẩu (≥6)</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            required
            minLength={6}
          />
        </label>
        <label className="field">
          <span>Tên hiển thị</span>
          <input
            className="input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Tuỳ chọn"
          />
        </label>
        <button className="btn" disabled={busy} type="submit">
          {busy ? "Đang tạo…" : "Tạo"}
        </button>
      </form>

      {error ? <p className="flash error">{error}</p> : null}
      {message ? <p className="flash ok">{message}</p> : null}

      <div className="card" style={{ overflowX: "auto" }}>
        {!users.length ? (
          <div className="empty">Chưa có người dùng.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Quyền</th>
                <th>Trạng thái</th>
                <th>Tạo lúc</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div>{user.display_name || user.email?.split("@")[0] || user.phone || "—"}</div>
                    <div className="muted">{user.email || "—"}</div>
                    {user.phone ? <div className="muted">{user.phone}</div> : null}
                  </td>
                  <td>
                    <span className={`badge ${user.role === "admin" ? "admin" : ""}`}>
                      {user.role === "admin" ? "Admin" : "User"}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${user.disabled_at ? "off" : "on"}`}>
                      {user.disabled_at ? "Khóa" : "Mở"}
                    </span>
                  </td>
                  <td className="muted">{new Date(user.created_at).toLocaleDateString("vi-VN")}</td>
                  <td>
                    <div className="actions">
                      <button
                        className="btn ghost sm"
                        type="button"
                        onClick={() => {
                          const label = user.email || user.phone || user.display_name;
                          const next = window.prompt(`Mật khẩu mới cho ${label}`);
                          if (!next) return;
                          void run(() => adminApi.setPassword(user.id, next), "Đã đổi mật khẩu.");
                        }}
                      >
                        Đổi MK
                      </button>
                      <button
                        className="btn ghost sm"
                        type="button"
                        onClick={() => {
                          const label = user.email || user.phone || user.display_name;
                          const toAdmin = user.role !== "admin";
                          if (!window.confirm(toAdmin ? `Cho ${label} quyền admin?` : `Bỏ admin của ${label}?`)) return;
                          void run(
                            () => adminApi.setRole(user.id, toAdmin ? "admin" : "user"),
                            "Đã cập nhật quyền.",
                          );
                        }}
                      >
                        {user.role === "admin" ? "Bỏ admin" : "Cho admin"}
                      </button>
                      <button
                        className={`btn sm ${user.disabled_at ? "ghost" : "danger"}`}
                        type="button"
                        onClick={() => {
                          const label = user.email || user.phone || user.display_name;
                          const lock = !user.disabled_at;
                          if (!window.confirm(lock ? `Khóa ${label}?` : `Mở khóa ${label}?`)) return;
                          void run(() => adminApi.setDisabled(user.id, lock), lock ? "Đã khóa." : "Đã mở khóa.");
                        }}
                      >
                        {user.disabled_at ? "Mở khóa" : "Khóa"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </RequireAdmin>
  );
}
