/*
 * Frappe response helpers shared by the VentureLab services.
 *
 * Every whitelisted method answers { message: { status, message, data, … } }.
 * Errors usually come back as HTTP 200 with message.status = "error" (sometimes
 * 403 / 417 / 500); the readable reason is inside `_server_messages`.
 */

export type FrappeMessage<T = unknown> = { status?: string; message?: string; data?: T } & Record<string, unknown>;
type Envelope<T> = { message?: FrappeMessage<T>; _server_messages?: string };

const FALLBACK = "Something went wrong. Please try again.";

/** Pull the human message out of Frappe's `_server_messages` (a JSON list of JSON strings). */
export function serverMessage(raw?: string): string | null {
  if (!raw) return null;
  try {
    const list = JSON.parse(raw) as string[];
    for (const item of list) {
      const msg = (JSON.parse(item) as { message?: string }).message;
      if (msg) return msg.replace(/<[^>]+>/g, "");
    }
  } catch {
    /* not the usual shape */
  }
  return null;
}

function unwrapMessage<T>(res: unknown): FrappeMessage<T> {
  const env = res as Envelope<T> | null;
  const m = env?.message;
  if (!m || (m.status && m.status !== "success")) {
    throw new Error(serverMessage(env?._server_messages) || (typeof m?.message === "string" ? m.message : "") || FALLBACK);
  }
  return m;
}

/** Await a request and return the whole `message` object (for responses with keys beside `data`). */
export async function requestMessage<T>(p: Promise<unknown>): Promise<FrappeMessage<T>> {
  try {
    return unwrapMessage<T>(await p);
  } catch (e) {
    // An HTTP error (axios-style) still carries the Frappe body.
    const body = (e as { response?: { data?: Envelope<T> } })?.response?.data;
    if (body) throw new Error(serverMessage(body._server_messages) || body.message?.message || (e as Error).message || FALLBACK);
    throw e;
  }
}

/** Await a request and return `message.data`. */
export async function request<T>(p: Promise<unknown>): Promise<T> {
  return (await requestMessage<T>(p)).data as T;
}
