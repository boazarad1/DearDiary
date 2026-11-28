import { NextResponse } from "next/server";
import { AuthError } from "./session";

export function apiError(err: unknown) {
  if (err instanceof AuthError) return NextResponse.json({ error: "signed_out" }, { status: 401 });
  const status = typeof (err as { status?: unknown })?.status === "number" ? (err as { status: number }).status : 500;
  console.error(err);
  return NextResponse.json({ error: err instanceof Error ? err.message : "error" }, { status: status >= 400 ? status : 500 });
}

export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      return apiError(err);
    }
  };
}
