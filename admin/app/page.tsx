"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireAdmin } from "@/components/RequireAdmin";
import { adminApi, type Stats } from "@/lib/api";

const LABELS: Record<string, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  anthropic: "Claude",
};

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void adminApi
      .stats()
      .then(setStats)
      .catch((err: Error) => setError(err.message));
  }, []);

  const active = stats?.providers.find((row) => row.id === stats.extractProvider);
  const recent = stats?.recentUsage.slice(0, 8) ?? [];

  return (
    <RequireAdmin>
      <div className="page-head">
        <h1>Tổng quan</h1>
        <p>Số liệu nhanh và vài lần gọi AI gần nhất.</p>
      </div>
      {error ? <p className="flash error">{error}</p> : null}
      {!stats ? (
        <p className="muted">Đang tải…</p>
      ) : (
        <>
          <div className="grid stats">
            <div className="card stat">
              <h3>Người dùng</h3>
              <strong>{stats.users}</strong>
            </div>
            <div className="card stat">
              <h3>Hồ sơ</h3>
              <strong>{stats.dossiers}</strong>
            </div>
            <div className="card stat">
              <h3>Gọi AI / 7 ngày</h3>
              <strong>{stats.aiCalls7d}</strong>
            </div>
            <div className="card stat">
              <h3>Thành công</h3>
              <strong>{stats.aiOk7d}</strong>
            </div>
          </div>

          <div className="card callout">
            <div>
              <div className="muted">AI đang dùng để tách trường</div>
              <strong>
                {LABELS[stats.extractProvider] ?? stats.extractProvider}
                {active?.model ? ` · ${active.model}` : ""}
                {!active?.enabled ? " · đang tắt" : ""}
                {!active?.api_key_last4 ? " · chưa có key" : ""}
              </strong>
            </div>
            <Link className="btn ghost sm" href="/ai">
              Cấu hình AI
            </Link>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
              <strong style={{ fontSize: 14 }}>Gọi AI gần đây</strong>
              <span className="muted">7 ngày</span>
            </div>
            {recent.length ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Provider</th>
                    <th>Kết quả</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((row) => (
                    <tr key={row.id}>
                      <td>{new Date(row.created_at).toLocaleString("vi-VN")}</td>
                      <td>{LABELS[row.provider] ?? row.provider}</td>
                      <td>
                        <span className={`badge ${row.ok ? "on" : "off"}`}>{row.ok ? "OK" : "Lỗi"}</span>
                      </td>
                      <td className="muted">{row.error || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">Chưa có lần gọi AI nào.</div>
            )}
          </div>
        </>
      )}
    </RequireAdmin>
  );
}
