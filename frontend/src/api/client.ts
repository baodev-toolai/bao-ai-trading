/**
 * API client for Bao AI Trading V3 backend.
 * Point VITE_API_BASE at the Node server (default http://localhost:3000).
 */

const BASE = (import.meta as any).env?.VITE_API_BASE || "http://localhost:3000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as any).message || (data as any).error || res.statusText);
    (err as any).status = res.status;
    (err as any).body = data;
    throw err;
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string; version: string; mode: string }>("/api/health"),

  processSignal: (signal: Record<string, unknown>, sessionId = "default") =>
    request("/api/signal", {
      method: "POST",
      headers: { "x-session-id": sessionId },
      body: JSON.stringify(signal)
    }),

  evaluateRisk: (body: Record<string, unknown>) =>
    request("/api/risk/evaluate", { method: "POST", body: JSON.stringify(body) }),

  session: (id = "default") => request(`/api/session/${id}`),

  killSwitch: (id: string, active: boolean) =>
    request(`/api/session/${id}/kill`, {
      method: "POST",
      body: JSON.stringify({ active })
    }),

  paperAccount: (id = "default") => request(`/api/paper/${id}`),

  paperFills: (id = "default") => request(`/api/paper/${id}/fills`),

  audit: (params?: { type?: string; sessionId?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.type) q.set("type", params.type);
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return request(`/api/audit${qs ? `?${qs}` : ""}`);
  },

  brokers: () => request("/api/brokers"),

  llmStatus: () => request("/api/llm/status"),

  tools: () => request("/api/tools")
};

export default api;
