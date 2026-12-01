// Headless-Chrome (CDP) harness for VentureLab e2e tests. See e2e/README.md.
// With `backend`, every /api/method/* call is answered by that fake; without it, calls go to the real server.
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), "shots"); // git-ignored

export async function startBrowser({ app = process.env.APP || "http://localhost:3001", port = 9360, backend = null } = {}) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const profile = mkdtempSync(join(tmpdir(), "venturelab-e2e-"));
  const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--disable-web-security", "--no-first-run", "--no-default-browser-check", "--window-size=1440,1000", "about:blank"], { stdio: "ignore" });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
      if (page) ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
    } catch { /* not up yet */ }
    if (!ws) await sleep(200);
  }
  if (!ws) throw new Error("Chrome did not start");
  await new Promise((r) => ws.once("open", r));
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.on("message", (raw) => {
    const m = JSON.parse(raw);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); if (m.error) rej(new Error(m.error.message)); else res(m.result); }
    else if (m.method) listeners.forEach((l) => l(m));
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });

  const pageErrors = [];
  const requests = []; // every /api/method call the page made: { fn, method, query, body }
  listeners.push(async (m) => {
    if (m.method === "Runtime.exceptionThrown") pageErrors.push(m.params.exceptionDetails?.exception?.description?.split("\n")[0] ?? "exception");
    if (!backend && m.method === "Network.requestWillBeSent" && m.params.request.url.includes("/api/method/")) {
      const u = new URL(m.params.request.url);
      let body = {};
      try { body = m.params.request.postData ? JSON.parse(m.params.request.postData) : {}; } catch { /* not JSON */ }
      requests.push({ fn: u.pathname.split(".").pop(), method: m.params.request.method, query: Object.fromEntries(u.searchParams), body });
    }
    if (m.method !== "Fetch.requestPaused" || !backend) return;
    const { requestId, request } = m.params;
    const u = new URL(request.url);
    let body = {};
    if (request.postData) { try { body = JSON.parse(request.postData); } catch { body = {}; } }
    const [status, json, fn] = backend.handle(request.method, u.pathname.split("/api/method/")[1] ?? "", Object.fromEntries(u.searchParams), body);
    requests.push({ fn, method: request.method, query: Object.fromEntries(u.searchParams), body });
    await send("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "Content-Type", value: "application/json" }, { name: "Access-Control-Allow-Origin", value: app }, { name: "Access-Control-Allow-Credentials", value: "true" }], body: Buffer.from(JSON.stringify(json)).toString("base64") }).catch(() => {});
  });
  if (backend) await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/method/*", requestStage: "Request" }] });
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
window.__t = {
  vis(e){ const r=e.getBoundingClientRect(); return r.width>0 && r.height>0; },
  find(text, opts={}){
    const root = opts.within ? (document.querySelector(opts.within) || document) : document;
    const t = text.toLowerCase();
    const m = [...root.querySelectorAll(opts.sel || 'button,a,[role=menuitem]')].filter(e => this.vis(e) && (opts.disabled || !e.disabled)).filter(e => {
      const tx=(e.textContent||'').replace(/\\s+/g,' ').trim().toLowerCase(), al=(e.getAttribute('aria-label')||'').toLowerCase();
      return opts.exact ? (tx===t||al===t) : (tx.includes(t)||al.includes(t)); });
    m.sort((a,b)=>(a.textContent||'').length-(b.textContent||'').length); return m[0]||null; },
  click(e){ if(!e) throw new Error('nothing to click'); const o={bubbles:true,cancelable:true,button:0,pointerType:'mouse',isPrimary:true};
    e.dispatchEvent(new PointerEvent('pointerdown',o)); e.dispatchEvent(new MouseEvent('mousedown',o)); e.dispatchEvent(new PointerEvent('pointerup',o)); e.dispatchEvent(new MouseEvent('mouseup',o)); e.click(); return true; },
  clickText(text, opts){ const e=this.find(text, opts); if(!e) throw new Error('not found: '+text); return this.click(e); },
  fill(sel, v){ const e=typeof sel==='string'?document.querySelector(sel):sel; if(!e) throw new Error('no field '+sel);
    const P = e.tagName==='TEXTAREA'?HTMLTextAreaElement:e.tagName==='SELECT'?HTMLSelectElement:HTMLInputElement;
    Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(e,v);
    e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true})); if(e.type==='date') e.dispatchEvent(new Event('change',{bubbles:true})); return true; },
  key(sel, key){ const e=typeof sel==='string'?document.querySelector(sel):sel; e.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true})); return true; },
  /** Simulate an HTML5 drag of element a onto element b. */
  drag(a, b){ const dt=new DataTransfer(); const o={bubbles:true,cancelable:true,dataTransfer:dt};
    a.dispatchEvent(new DragEvent('dragstart',o)); b.dispatchEvent(new DragEvent('dragenter',o)); b.dispatchEvent(new DragEvent('dragover',o)); b.dispatchEvent(new DragEvent('drop',o)); a.dispatchEvent(new DragEvent('dragend',o)); return true; },
};` });

  const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] ?? "eval error"); return r.result.value; };
  const waitFor = async (expr, what, ms = 15000) => { const end = Date.now() + ms; let lastErr; while (Date.now() < end) { try { const v = await ev(expr); if (v) return v; } catch (e) { lastErr = e; } await sleep(120); } throw new Error(`timed out waiting for ${what}${lastErr ? ` (${lastErr.message})` : ""}`); };
  const go = async (path) => { await send("Page.navigate", { url: app + path }); await waitFor(`location.pathname.startsWith(${JSON.stringify(path)}) && document.readyState==='complete'`, `page ${path}`, 60000); };
  const click = (text, opts = {}) => waitFor(`__t.clickText(${JSON.stringify(text)}, ${JSON.stringify(opts)})`, `click "${text}"`);
  const clickSel = (sel) => waitFor(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); return e && __t.click(e);})()`, `element ${sel}`);
  const fill = (sel, v) => waitFor(`document.querySelector(${JSON.stringify(sel)}) && __t.fill(${JSON.stringify(sel)}, ${JSON.stringify(v)})`, `field ${sel}`);
  const calls = (fn) => requests.filter((r) => r.fn === fn);
  const waitCall = async (fn, n, ms = 20000) => { const end = Date.now() + ms; while (calls(fn).length < n && Date.now() < end) await sleep(100); if (calls(fn).length < n) throw new Error(`expected ${n}× ${fn}, saw ${calls(fn).length}`); return calls(fn).at(-1); };
  mkdirSync(SHOTS, { recursive: true });
  const shot = async (name, full = false) => {
    const opts = { format: "png" };
    if (full) { const h = await ev(`document.documentElement.scrollHeight`); const w = await ev(`window.innerWidth`); Object.assign(opts, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } }); }
    const r = await send("Page.captureScreenshot", opts); writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(r.data, "base64"));
  };
  const viewport = async (w, h) => { await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 }); await sleep(500); };

  /** Sign in as a student by writing the same localStorage keys and cookie the real login sets. */
  const signIn = async ({ key = "k", secret = "s", user = "student@test.dev", activeVenture = null } = {}) => {
    await go("/");
    const store = activeVenture ? JSON.stringify({ ventures: [], activeVentureId: activeVenture, notifications: [] }) : null;
    await ev(`localStorage.clear(); Object.entries({apiKey:${JSON.stringify(key)},apiSecret:${JSON.stringify(secret)},currentUser:${JSON.stringify(user)},fullName:'Test Student',role:'student',isOnboarded:'1'}).forEach(([k,v])=>localStorage.setItem(k,v)); ${store ? `localStorage.setItem('stridenex:venturelab:v2', ${JSON.stringify(store)});` : ""} true`);
    await send("Network.setCookie", { name: "user_role", value: "student", url: app });
  };

  const results = [];
  const test = async (name, fn) => {
    try { await fn(); results.push(["PASS", name]); console.log(`  PASS  ${name}`); }
    catch (e) { results.push(["FAIL", name]); console.log(`  FAIL  ${name}\n        ${e.message}`); await shot("FAIL_" + name.replace(/\W+/g, "_").slice(0, 60)).catch(() => {}); }
  };
  const finish = (notes = []) => {
    const pass = results.filter((r) => r[0] === "PASS").length;
    console.log(`\nTotal: ${pass}/${results.length} passed`);
    if (notes.length) console.log("Notes:\n - " + notes.join("\n - "));
    if (pageErrors.length) console.log("Page exceptions:", [...new Set(pageErrors)]);
    ws.close();
    chrome.kill();
    setTimeout(() => rmSync(profile, { recursive: true, force: true }), 300);
    return pass === results.length ? 0 : 1;
  };
  return { send, ev, waitFor, go, click, clickSel, fill, calls, waitCall, shot, viewport, signIn, test, finish, sleep, requests, pageErrors };
}

export const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
export const ok = (c, what) => { if (!c) throw new Error(what); };
