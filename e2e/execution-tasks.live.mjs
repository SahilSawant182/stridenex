// E2E against the LIVE backend: the user's 4-step task verification checklist, through the real UI.
// Credentials come only from TEST_USER / TEST_PASS env vars. A throwaway venture is created and deleted.
// Run: TEST_USER=… TEST_PASS=… npm run e2e:live
import { startBrowser, eq, ok } from "./harness.mjs";

if (!process.env.TEST_USER || !process.env.TEST_PASS) {
  console.error("Set TEST_USER and TEST_PASS (a test student account) to run the live suite.");
  process.exit(2);
}
const BASE = "https://devstridenex.quantcloud.in/api/method/";
const L = await (await fetch(BASE + "stridenex_app.api_stridenex_app.app.login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usr: process.env.TEST_USER, pwd: process.env.TEST_PASS }) })).json();
const d = L.message && typeof L.message === "object" ? L.message : L;
const KEY = d.key_details?.api_key || d.api_key, SECRET = d.key_details?.api_secret || d.api_secret;
if (!KEY || !SECRET) { console.log("login failed"); process.exit(2); }
const api = async (path, method = "GET", body, params) => {
  const u = BASE + "stridenex_app.entrepreneurship.doctype." + path + (params ? "?" + new URLSearchParams(params) : "");
  return (await fetch(u, { method, headers: { "Content-Type": "application/json", Authorization: `token ${KEY}:${SECRET}` }, body: body && JSON.stringify(body) })).json();
};
const serverTasks = async () => (await api("venture_task.venture_task.get_venture_tasks", "GET", null, { venture: VID, page_length: 100 })).message.data.tasks;

const NAME = `Test BioTech 2026 ${Math.floor(10000 + Math.random() * 89999)}`;
const VID = (await api("venture.venture.create_venture", "POST", { venture_name: NAME, tagline: "Live task test", stage: "Discovery", status: "Active" })).message.data.name;
await api("venture_roadmap_template.venture_roadmap_template.apply_roadmap_template", "POST", { venture: VID, template: "Tech & SaaS MVP Roadmap" });
console.log("venture", VID, NAME);

const b = await startBrowser({ port: 9362 });
const { ev, waitFor, go, click, clickSel, fill, calls, waitCall, shot, test } = b;
const notes = [];
const col = (s) => `[aria-label^="${s} ("]`;
const inCol = (s, title) => `[...(document.querySelector('${col(s)}')?.querySelectorAll('[aria-label^="Open task: "]')??[])].some(e=>e.getAttribute('aria-label')==='Open task: ${title}')`;
const card = (title) => `document.querySelector('[aria-label="Open task: ${title}"]')?.closest('[data-task]')`;
const drawerOpen = `!!document.querySelector('#vl-td-title')`;
const closeDrawer = async () => { await clickSel(`[aria-label="Close task"]`); await waitFor(`!document.querySelector('#vl-td-title')`, "drawer closed"); };
const reload = async () => { await go("/venturelab/execution"); await waitFor(`!!document.querySelector('${col("To Do")}')`, "board after reload", 60000); };
const T1 = "Interview 5 students about late-night rides";
const T2 = "Interview 6 students about late-night rides";

try {
  await b.signIn({ key: KEY, secret: SECRET, user: process.env.TEST_USER, activeVenture: VID });
  console.log("\nExecution Hub · tasks · LIVE backend");

  await test("1. Create custom task (High, due date, To Do, 2 subtasks) → in To Do; persists after reload", async () => {
    await go("/venturelab/execution");
    await waitFor(`document.body.innerText.includes(${JSON.stringify(NAME)}) && !!__t.find('New Task')`, "roadmap", 60000);
    notes.push(`template tasks on the board: ${(await serverTasks()).length}`);
    await click("New Task");
    await waitFor(`!!document.querySelector('#vl-task-title')`, "form");
    await fill("#vl-task-title", T1);
    await ev(`__t.click([...document.querySelectorAll('[role=dialog] label')].find(l=>l.textContent.trim()==='High'))`);
    await fill("#vl-task-due", "2026-12-20");
    await fill("#vl-task-desc", "Talk to hostel students");
    for (const s of ["Draft interview script", "Book calls"]) { await fill("#vl-task-sub", s); await ev(`__t.key('#vl-task-sub','Enter')`); await waitFor(`!!document.querySelector('[aria-label="Remove subtask ${s}"]')`, s); }
    await ev(`__t.click(document.querySelector('[role=dialog] button[type=submit]'))`);
    const c = await waitCall("create_task", 1);
    eq(c.method, "POST", "method");
    await waitFor(`!document.querySelector('#vl-task-title') && ${inCol("To Do", T1)}`, "card in To Do", 20000);
    await reload();
    ok(await ev(inCol("To Do", T1)), "card not in To Do after reload");
    const t = (await serverTasks()).find((x) => x.title === T1);
    eq({ s: t.status, p: t.priority, due: t.due_date, custom: t.is_custom, chk: t.checklist.map((r) => r.checklist_item) }, { s: "To Do", p: "High", due: "2026-12-20", custom: 1, chk: ["Draft interview script", "Book calls"] }, "server task");
  });

  await test("2. Move To Do → In Progress (menu) → Done (drag); edit title + priority; persists after reload", async () => {
    await clickSel(`[aria-label="Move ${T1}"]`);
    await waitFor(`!!__t.find('In Progress',{sel:'[role=menuitem]'})`, "menu");
    await click("In Progress", { sel: "[role=menuitem]", exact: true });
    await waitFor(inCol("In Progress", T1), "in In Progress", 20000);
    await waitCall("update_task", 1);
    await ev(`__t.drag(${card(T1)}, document.querySelector('${col("Done")}'))`);
    await waitCall("update_task", 2);
    await waitFor(inCol("Done", T1), "in Done", 20000);
    eq(calls("update_task").map((r) => [r.method, r.body.status]), [["PUT", "In Progress"], ["PUT", "Done"]], "move calls");
    await clickSel(`[aria-label="Open task: ${T1}"]`);
    await waitFor(drawerOpen, "drawer");
    await ev(`document.querySelector('#vl-td-title').focus(); true`);
    await fill("#vl-td-title", T2);
    await ev(`__t.key('#vl-td-title','Enter')`);
    await waitCall("update_task", 3);
    await ev(`__t.click([...document.querySelectorAll('[role=dialog] button[aria-pressed]')].find(b=>b.textContent.trim()==='Urgent'))`);
    await waitCall("update_task", 4);
    await closeDrawer();
    await reload();
    ok(await ev(inCol("Done", T2)), "renamed card not in Done after reload");
    const t = (await serverTasks()).find((x) => x.title === T2);
    eq({ s: t?.status, p: t?.priority }, { s: "Done", p: "Urgent" }, "server task after edits");
  });

  await test("3. Checklist: add 2, check 1, rename 1, delete 1 → card shows 1/1 live and after reload", async () => {
    await clickSel(`[aria-label="Open task: ${T2}"]`);
    await waitFor(drawerOpen, "drawer");
    for (const r of ["Draft interview script", "Book calls"]) { await clickSel(`[aria-label="Delete subtask ${r}"]`); await waitFor(`!document.querySelector('[aria-label="Delete subtask ${r}"]')`, "removed starter"); }
    await waitCall("delete_checklist_item", 2);
    for (const s of ["Shortlist 10 students", "Book interview slots"]) {
      await fill("#vl-td-new", s);
      await ev(`document.querySelector('#vl-td-new').form.requestSubmit(); true`);
      await waitFor(`!!document.querySelector('[aria-label="Delete subtask ${s}"]')`, s, 20000);
    }
    await clickSel(`[aria-label="Mark done: Shortlist 10 students"]`);
    await waitCall("update_checklist_item", 1);
    await clickSel(`[aria-label="Rename Book interview slots"]`);
    await fill(`[aria-label="Rename subtask"]`, "Book 6 interview slots");
    await ev(`__t.key('[aria-label="Rename subtask"]','Enter')`);
    await waitCall("update_checklist_item", 2);
    await clickSel(`[aria-label="Delete subtask Book 6 interview slots"]`);
    await waitCall("delete_checklist_item", 3);
    await waitFor(`document.querySelector('[data-progress]').textContent === '1 of 1 completed (100%)'`, "progress 1/1");
    eq(await ev(`${card(T2)}.querySelector('[data-checklist]').dataset.checklist`), "1/1", "card counter (live)");
    eq(calls("update_checklist_item").concat(calls("delete_checklist_item")).map((r) => r.method), ["PUT", "PUT", "DELETE", "DELETE", "DELETE"], "methods");
    await closeDrawer();
    await reload();
    eq(await ev(`${card(T2)}.querySelector('[data-checklist]').dataset.checklist`), "1/1", "card counter after reload");
    const t = (await serverTasks()).find((x) => x.title === T2);
    eq(t.checklist.map((r) => [r.checklist_item, r.is_completed]), [["Shortlist 10 students", 1]], "server checklist");
  });

  await test("4. Delete custom task (confirm) → gone on the server", async () => {
    await clickSel(`[aria-label="Open task: ${T2}"]`);
    await waitFor(drawerOpen, "drawer");
    await click("Delete Task");
    await waitFor(`[...document.querySelectorAll('[role=dialog]')].some(d=>d.innerText.includes('Delete this task?'))`, "confirm");
    await ev(`__t.click([...document.querySelectorAll('[role=dialog]')].find(d=>d.innerText.includes('Delete this task?')).querySelector('button.bg-red-600'))`);
    const c = await waitCall("delete_task", 1);
    eq(c.method, "DELETE", "method");
    await waitFor(`!document.querySelector('#vl-td-title') && !document.querySelector('[aria-label="Open task: ${T2}"]')`, "gone", 20000);
    ok(!(await serverTasks()).some((x) => x.title === T2), "task still on the server");
  });
  await shot("live-tasks-1440", true);
} finally {
  const x = await api("venture.venture.delete_venture", "DELETE", null, { name: VID });
  console.log(`\ncleanup ${VID}: ${x.message?.status}`);
}
const code = b.finish(notes);
setTimeout(() => process.exit(code), 500);
