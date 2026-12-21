"use client";
import { useEffect, useRef, useState } from "react";
import type { RenderView } from "@/lib/render/engine";

export type ApiError = { code: string; message: string; hint?: string; status: number };

/** fetch JSON; throws ApiError with the server's plain-language message. */
export async function api<T = unknown>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "content-type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, code: body?.error?.code ?? "HTTP_" + res.status, message: body?.error?.message ?? "Something went wrong.", hint: body?.error?.hint } as ApiError;
  return body as T;
}
export const errMsg = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as ApiError).message) : "Something went wrong.");

const TERMINAL = new Set(["success", "failed", "error"]);

/** Poll a render at the server-suggested interval until it is terminal (and checked, if `untilChecked`). */
export function useRenderPoll(id: string | null, opts: { untilChecked?: boolean; initial?: RenderView | null } = {}) {
  const [view, setView] = useState<RenderView | null>(opts.initial ?? null);
  const stopped = useRef(false);
  useEffect(() => {
    if (!id) return;
    stopped.current = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const v = await api<RenderView>(`/api/renders/${id}`);
        if (stopped.current) return;
        setView(v);
        const done = TERMINAL.has(v.status) && (!opts.untilChecked || v.status !== "success" || v.check);
        if (!done) timer = setTimeout(tick, v.nextPollMs ?? 3000);
      } catch {
        if (!stopped.current) timer = setTimeout(tick, 5000);
      }
    };
    tick();
    return () => { stopped.current = true; clearTimeout(timer); };
  }, [id, opts.untilChecked]);
  return view;
}

/** Seconds since an ISO timestamp, ticking every 100 ms. Real time only. */
export function useElapsed(fromIso: string | null | undefined, toIso?: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!fromIso || toIso) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [fromIso, toIso]);
  if (!fromIso) return null;
  return ((toIso ? new Date(toIso).getTime() : now) - new Date(fromIso).getTime()) / 1000;
}
