import "server-only";
import { after, NextResponse } from "next/server";

/** Run work after the response is sent (falls back to fire-and-forget outside a request). */
export function defer(fn: () => Promise<unknown>) {
  try {
    after(fn);
  } catch {
    void fn().catch((e) => console.error(e));
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const bad = (msg: string, status = 400) => new HttpError(status, msg);

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers || {}) } });
}

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error(e);
      // never pass on addresses of our own providers, which can contain keys
      const msg = e instanceof Error ? e.message.replace(/\w+:\/\/\S+/g, "[address]") : "Server error";
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw bad("Invalid JSON body");
  }
}
