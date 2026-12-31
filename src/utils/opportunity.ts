type Posting = {
  status?: string;
  openings?: number | string;
  filled?: number | string;
  last_date?: string;
  application_deadline?: string;
};

export function availability(post: Posting, today = new Date()) {
  const status = post.status?.trim().toLowerCase();
  const deadline = post.last_date || post.application_deadline;
  // Compare calendar days without converting a date-only string to UTC.
  const day = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  const expired = status === "expired" || (!!deadline && /^\d{4}-\d{2}-\d{2}/.test(deadline)
    && Number(deadline.slice(0, 10).replaceAll("-", "")) < day);
  const full = Number(post.openings) > 0 && Number(post.filled) >= Number(post.openings);
  const closed = status === "closed" || full;
  const industryStatus = status === "expired" ? "Expired" : closed ? "Closed" : expired ? "Expired" : post.status;
  const label = full ? "Positions Filled" : closed || expired ? "Closed" : null;
  return { industryStatus, label, blocked: !!label || status === "draft" || status === "disable" };
}

type Envelope = {
  status?: unknown;
  success?: boolean;
  message?: unknown;
  exc_type?: string;
  _server_messages?: unknown;
};

function readable(value: unknown, depth = 0): string | undefined {
  if (!value || depth > 5) return;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const text = readable(entry, depth + 1);
      if (text) return text;
    }
    return;
  }
  if (typeof value === "object") return readable((value as Envelope).message, depth + 1);
  if (typeof value !== "string" || value.includes("Traceback")) return;
  const text = value.trim();
  if (/^[\[{"]/.test(text)) {
    try { return readable(JSON.parse(text), depth + 1); } catch { return; }
  }
  return text.replace(/<[^>]+>/g, "").trim() || undefined;
}

export function applicationError(error: unknown, fallback: string) {
  const err = error as Envelope & { response?: { data?: Envelope }; data?: Envelope };
  const body = err?.response?.data ?? err?.data ?? err;
  return readable(body?._server_messages) || readable(body?.message) || readable(err?.message) || fallback;
}

// Frappe can report validation failures inside an HTTP 200 response.
export function checkApplicationResponse(body: Envelope, fallback: string) {
  for (const result of [body, body?.message as Envelope]) {
    if (result && (result.success === false || result.exc_type || Number(result.status) >= 400 ||
      /^(error|failed|failure)$/i.test(String(result.status)))) {
      throw new Error(applicationError({ response: { data: body } }, fallback));
    }
  }
  if (!body) throw new Error(fallback);
}

// Some list responses put the posting's state in applied_status.
export function applicationStage(...sources: unknown[]): string | null {
  for (const source of sources) {
    if (typeof source !== "string") continue;
    const stage = source.trim();
    if (stage && !/^(open|active|closed|expired|draft|disabled?|not[ _-]+applied)$/i.test(stage)) {
      return stage;
    }
  }
  return null;
}

export const browseStatuses = ["Open", "Positions Filled", "Closed", "All"] as const;
export type BrowseStatus = typeof browseStatuses[number];

export function browseStatus(post: Posting): Exclude<BrowseStatus, "All"> {
  const state = availability(post);
  if (state.label === "Positions Filled" || /^(filled|fulfilled|positions filled)$/i.test(post.status?.trim() ?? "")) {
    return "Positions Filled";
  }
  return state.blocked || /^(completed|disabled)$/i.test(post.status?.trim() ?? "") ? "Closed" : "Open";
}
