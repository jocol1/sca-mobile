"use client";

import { useEffect, useState } from "react";
import { RequireAdmin } from "@/components/RequireAdmin";
import { adminApi, type Provider } from "@/lib/api";

const LABELS: Record<string, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  anthropic: "Claude",
};

type Draft = Provider & { api_key: string; showAdvanced: boolean };

export default function AiPage() {
  const [rows, setRows] = useState<Draft[]>([]);
  const [extractProvider, setExtractProvider] = useState("openai");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function show(data: Awaited<ReturnType<typeof adminApi.providers>>) {
    setExtractProvider(data.extractProvider);
    setRows(
      data.providers.map((row) => ({
        ...row,
        api_key: "",
        showAdvanced: Boolean(row.base_url && row.id === "openai" && row.base_url !== "https://api.openai.com/v1"),
      })),
    );
  }

  async function reload() {
    show(await adminApi.providers());
  }

  useEffect(() => {
    let alive = true;
    adminApi.providers().then(
      (data) => alive && show(data),
      (err: Error) => alive && setError(err.message),
    );
    return () => {
      alive = false;
    };
  }, []);

  function patch(id: string, next: Partial<Draft>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...next } : row)));
  }

  async function save(row: Draft) {
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      await adminApi.saveProvider({
        id: row.id,
        enabled: row.enabled,
        model: row.model,
        base_url: row.base_url,
        api_key: row.api_key || undefined,
      });
      await reload();
      setMessage(`Đã lưu ${LABELS[row.id] ?? row.id}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được");
    } finally {
      setBusyId(null);
    }
  }

  async function test(row: Draft) {
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      const result = await adminApi.testProvider({
        id: row.id,
        model: row.model,
        base_url: row.base_url,
        api_key: row.api_key || undefined,
      });
      setMessage(`Test ${LABELS[row.id]} OK: ${result.sample.slice(0, 80)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test thất bại");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <RequireAdmin>
      <div className="page-head">
        <h1>AI</h1>
        <p>Gắn API key và chọn model app dùng để tách trường từ ghi chú.</p>
      </div>

      <div className="card callout">
        <label className="field" style={{ minWidth: 220 }}>
          <span>Model đang dùng trên app</span>
          <select
            className="select"
            value={extractProvider}
            onChange={(event) =>
              void adminApi
                .setExtractProvider(event.target.value)
                .then(() => {
                  setExtractProvider(event.target.value);
                  setMessage(`App sẽ dùng ${LABELS[event.target.value] ?? event.target.value}.`);
                  setError(null);
                })
                .catch((err: Error) => setError(err.message))
            }
          >
            <option value="openai">OpenAI</option>
            <option value="gemini">Gemini</option>
            <option value="anthropic">Claude</option>
          </select>
        </label>
        <p className="muted" style={{ margin: 0, maxWidth: 360 }}>
          Chỉ provider đã bật + có key mới chạy được trên app.
        </p>
      </div>

      {error ? <p className="flash error">{error}</p> : null}
      {message ? <p className="flash ok">{message}</p> : null}

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))" }}>
        {rows.map((row) => {
          const active = extractProvider === row.id;
          return (
            <div className="card provider" key={row.id}>
              <div className="provider-top">
                <div>
                  <h2>
                    {LABELS[row.id] ?? row.id}
                    {active ? " · đang dùng" : ""}
                  </h2>
                  <div className="muted">
                    {row.api_key_last4 ? `Key ••••${row.api_key_last4}` : "Chưa có key"}
                  </div>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(e) => patch(row.id, { enabled: e.target.checked })}
                  />
                  Bật
                </label>
              </div>

              <label className="field">
                <span>Model</span>
                <input className="input" value={row.model} onChange={(e) => patch(row.id, { model: e.target.value })} />
              </label>

              <label className="field">
                <span>API key mới</span>
                <input
                  className="input"
                  type="password"
                  value={row.api_key}
                  onChange={(e) => patch(row.id, { api_key: e.target.value })}
                  placeholder={row.api_key_last4 ? "Để trống nếu giữ key cũ" : "Dán key"}
                />
              </label>

              {row.id === "openai" ? (
                row.showAdvanced ? (
                  <label className="field">
                    <span>Base URL</span>
                    <input
                      className="input"
                      value={row.base_url}
                      onChange={(e) => patch(row.id, { base_url: e.target.value })}
                      placeholder="https://api.openai.com/v1"
                    />
                  </label>
                ) : (
                  <button className="btn ghost sm" type="button" onClick={() => patch(row.id, { showAdvanced: true })}>
                    Tuỳ chọn Base URL
                  </button>
                )
              ) : null}

              <div className="row">
                <button className="btn" type="button" disabled={busyId === row.id} onClick={() => void save(row)}>
                  Lưu
                </button>
                <button className="btn ghost" type="button" disabled={busyId === row.id} onClick={() => void test(row)}>
                  Test
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </RequireAdmin>
  );
}
