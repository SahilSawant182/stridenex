import { NextRequest, NextResponse } from "next/server";

// Ignore SSL certificate hostname errors for internal proxying if needed
if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === undefined) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

// Server-to-server backend URL (never exposed to the browser)
const BACKEND_INTERNAL_URL = (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    (process.env.NEXT_PUBLIC_API_BASE_URL ? process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/api\/?$/, "") : "") ||
    "https://devstridenex.quantcloud.in"
).replace(/\/$/, "");

// Frappe site name used in X-Frappe-Site-Name and Host header
const DEFAULT_SITE_NAME = (() => {
    try {
        return new URL(BACKEND_INTERNAL_URL).hostname;
    } catch {
        return "devstridenex.quantcloud.in";
    }
})();

const FRAPPE_SITE_NAME =
    process.env.FRAPPE_SITE_NAME ||
    process.env.NEXT_PUBLIC_FRAPPE_SITE_NAME ||
    "devstridenex.quantcloud.in";

async function handleProxy(
    req: NextRequest,
    context: { params: Promise<{ path: string[] }> }
) {
    const { path } = await context.params;
    const pathStr = Array.isArray(path) ? path.join("/") : path;
    const isResume = pathStr === "stridenex_app.stridenex_app.doctype.student_applications.student_applications.view_application_resume";
    const searchParams = req.nextUrl.search;

    const targetUrl = `${BACKEND_INTERNAL_URL}/api/method/${pathStr}${searchParams}`;

    // Resolve site name: always use the Frappe site name for multi-tenant routing
    const siteName = FRAPPE_SITE_NAME || DEFAULT_SITE_NAME;

    const headers: Record<string, string> = {
        "Host": siteName,
        "X-Frappe-Site-Name": siteName,
        "Accept": isResume ? "*/*" : "application/json",
    };

    const contentType = req.headers.get("content-type");
    if (contentType) headers["Content-Type"] = contentType;

    const authorization = req.headers.get("authorization");
    if (authorization) headers["Authorization"] = authorization;

    // Cookie-based callers (the Meet app) can't POST without it.
    const csrfToken = req.headers.get("x-frappe-csrf-token");
    if (csrfToken) headers["X-Frappe-CSRF-Token"] = csrfToken;

    // "Join Meet" leaves a Frappe session on this domain. Frappe refuses a POST that carries it
    // without the CSRF token, so callers that sign in with their API token go without it, and
    // the cookies they get back must not replace it.
    const cookie = req.headers.get("cookie");
    const withoutSid = cookie?.split(";").map((c) => c.trim()).filter((c) => c && !c.startsWith("sid=")).join("; ") ?? "";
    const tokenOnly = !!authorization && !csrfToken && !!cookie && /(?:^|;\s*)sid=/.test(cookie);
    const forwardedCookie = tokenOnly ? withoutSid : cookie;
    if (forwardedCookie) headers["Cookie"] = forwardedCookie;
    const keepsCookies = !tokenOnly || pathStr.endsWith(".create_meet_browser_session");

    try {
        const bodyText =
            req.method !== "GET" && req.method !== "HEAD"
                ? await req.text()
                : undefined;

        const response = await fetch(targetUrl, {
            method: req.method,
            headers,
            body: bodyText,
            cache: "no-store",
        });

        const data = isResume ? response.body : await response.text();
        const resHeaders = new Headers();
        resHeaders.set(
            "Content-Type",
            response.headers.get("Content-Type") || "application/json"
        );

        if (isResume) {
            const disposition = response.headers.get("Content-Disposition");
            if (disposition) resHeaders.set("Content-Disposition", disposition);
            resHeaders.set("Cache-Control", "private, no-store");
            resHeaders.set("X-Content-Type-Options", "nosniff");
            if (resHeaders.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/pdf") {
                resHeaders.set("Content-Security-Policy", "sandbox");
            }
        }

        // Forward Set-Cookie headers from Frappe backend back to browser
        // Remove 'Domain' attribute so cookies are accepted by localhost
        const getSetCookie = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
        const rawCookies: string[] = typeof getSetCookie === "function"
            ? getSetCookie.call(response.headers)
            : [response.headers.get("set-cookie")].filter(Boolean) as string[];

        for (const rawCookie of keepsCookies ? rawCookies : []) {
            const rewritten = rawCookie
                .replace(/Domain=[^;]+;?\s*/gi, "")
                .replace(/Secure;?\s*/gi, "");
            resHeaders.append("Set-Cookie", rewritten);
        }

        return new NextResponse(data, {
            status: response.status,
            headers: resHeaders,
        });
    } catch (error) {
        return NextResponse.json(
            { error: "Proxy request failed", details: String(error) },
            { status: 500 }
        );
    }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const DELETE = handleProxy;
