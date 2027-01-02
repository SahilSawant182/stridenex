export const stripHtmlAndUnescape = (raw: string): string =>
    raw
        .replace(/&quot;|&#34;|&#x22;/gi, '"')
        .replace(/&#39;|&#x27;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&amp;/gi, '&')
        .replace(/<[^>]*>?/gm, '')
        .trim();

export const parseBackendError = (err: any, fallback = "Failed to add value"): string => {
    let errorMsg = fallback;

    // Extract the response data from the axios/custom error
    let data = err?.response?.data || err?.data || err;
    if (typeof data === 'string') {
        try {
            data = JSON.parse(data);
        } catch {
            // keep original string
        }
    }

    if (data?._server_messages) {
        try {
            // Frappe sends _server_messages as a stringified JSON array of stringified JSON objects
            const messagesStrArray = typeof data._server_messages === 'string'
                ? JSON.parse(data._server_messages)
                : data._server_messages;

            if (Array.isArray(messagesStrArray) && messagesStrArray.length > 0) {
                const extracted = messagesStrArray
                    .map((item: any) => {
                        try {
                            const parsed = typeof item === 'string' ? JSON.parse(item) : item;
                            return parsed?.message ? stripHtmlAndUnescape(String(parsed.message)) : '';
                        } catch {
                            return typeof item === 'string' ? stripHtmlAndUnescape(item) : '';
                        }
                    })
                    .filter(Boolean);
                if (extracted.length > 0) {
                    errorMsg = extracted.join(', ');
                }
            }
        } catch {
            // Fallback if parsing fails
        }
    } else if (data?.message?.message) {
        errorMsg = stripHtmlAndUnescape(String(data.message.message)) || errorMsg;
    } else if (typeof data?.message === 'string' && !data.message.includes('Traceback')) {
        errorMsg = stripHtmlAndUnescape(data.message) || errorMsg;
    } else if (data?.exception && typeof data.exception === 'string') {
        const idx = data.exception.indexOf(':');
        const cleaned = idx !== -1 ? data.exception.slice(idx + 1).trim() : data.exception;
        if (cleaned && !cleaned.includes('Traceback')) {
            errorMsg = stripHtmlAndUnescape(cleaned);
        }
    } else if (
        err?.message &&
        typeof err.message === 'string' &&
        !err.message.includes('Traceback') &&
        !/^Request failed with status code \d+/i.test(err.message.trim())
    ) {
        errorMsg = stripHtmlAndUnescape(err.message) || errorMsg;
    }

    // Clean up specific known database errors for better UX
    if (errorMsg.includes("Duplicate entry") || errorMsg.includes("already exists")) {
        const match = errorMsg.match(/Duplicate entry '(.*?)'/i) || errorMsg.match(/Skill (.*?) already exists/i);
        if (match && match[1]) {
            return `'${match[1]}' already exists`;
        }
        return "This value already exists";
    }

    return errorMsg;
};

// API callers can pass a Frappe envelope even when the UI prop is typed as a string.
export function displayMessage(value: unknown, fallback: string): string {
    if (typeof value === "string") return value;
    const message = parseBackendError(value, fallback);
    return message && message !== "[object Object]" ? message : fallback;
}
