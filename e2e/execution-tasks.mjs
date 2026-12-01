// E2E (fake backend): Execution Hub task CRUD, Kanban moves, task drawer, subtask checklists.
// Run: npm run e2e   (needs the dev server — see e2e/README.md)
import { startBrowser, eq, ok } from "./harness.mjs";
import { createBackend } from "./fakeBackend.mjs";

const be = createBackend();
const b = await startBrowser({ backend: be, port: 9361 });
const { ev, waitFor, go, click, clickSel, fill, calls, waitCall, shot, viewport, test, sleep } = b;

// Seed: a venture with the Tech & SaaS template applied (5 template tasks).
const [, v] = be.handle("POST", "x.create_venture", {}, { venture_name: "CampusRide", tagline: "Shared rides for students" });
const VID = v.message.data.name;
be.handle("POST", "x.apply_roadmap_template", {}, { venture: VID, template: "Tech & SaaS MVP Roadmap" });
const M1 = `VMIL-${VID}-1`;
await b.signIn({ activeVenture: VID });

const col = (s) => `[aria-label^="${s} ("]`;
const colTitles = (s) => ev(`[...(document.querySelector('${col(s)}')?.querySelectorAll('[aria-label^="Open task: "]')??[])].map(e=>e.getAttribute('aria-label').slice(11))`);
const card = (title) => `document.querySelector('[aria-label="Open task: ${title}"]')?.closest('[data-task]')`;
const pill = (title) => ev(`(${card(title)}?.querySelector('[data-checklist]')?.dataset.checklist) ?? null`);
const dialog = `document.querySelector('[role=dialog]')`;
const drawerOpen = `!!document.querySelector('#vl-td-title')`;
const closeDrawer = async () => { await clickSel(`[aria-label="Close task"]`); await waitFor(`!document.querySelector('#vl-td-title')`, "drawer closed"); };
const moveVia = async (title, status) => {
  await clickSel(`[aria-label="Move ${title}"]`);
  await waitFor(`!!__t.find(${JSON.stringify(status)},{sel:'[role=menuitem]'})`, "move menu");
  await click(status, { sel: "[role=menuitem]", exact: true });
};
const NEW = "Run 5 student interviews";

console.log("\nExecution Hub · tasks (fake backend)");
await test("Board loads template tasks into columns; template cards are tagged", async () => {
  await go("/venturelab/execution");
  await waitFor(`!!document.querySelector('${col("To Do")}')`, "board", 60000);
  eq(await colTitles("To Do"), ["Draft 10 customer discovery questions", "Map onboarding journey"], "To Do column");
  eq((await colTitles("Backlog")).length, 3, "Backlog count");
  eq(await pill("Interview 15 target users"), "1/3", "checklist pill on a template task");
  ok(await ev(`${card("Interview 15 target users")}.textContent.includes('Template')`), "Template tag");
  ok(await ev(`!!__t.find('New Task')`), "New Task button in header");
});

await test("1. + New Task: title, High priority, due date, description, subtasks → POST create_task; card in chosen column", async () => {
  await click("New Task");
  await waitFor(`!!document.querySelector('#vl-task-title')`, "task form");
  eq(await ev(`document.querySelector('#vl-task-status').value`), "To Do", "default status");
  await ev(`__t.click(document.querySelector('[role=dialog] button[type=submit]'))`);
  await waitFor(`${dialog}?.querySelector('[role=alert]')?.textContent.includes('title')`, "title required message");
  eq(calls("create_task").length, 0, "created without a title");
  await fill("#vl-task-title", NEW);
  await fill("#vl-task-milestone", M1);
  await ev(`__t.click([...document.querySelectorAll('[role=dialog] label')].find(l=>l.textContent.trim()==='High'))`);
  await fill("#vl-task-due", "2026-12-20");
  await fill("#vl-task-desc", "Find out when they need late-night rides");
  await fill("#vl-task-sub", "Write interview script");
  await ev(`__t.key('#vl-task-sub','Enter')`);
  await waitFor(`!!document.querySelector('[aria-label="Remove subtask Write interview script"]')`, "subtask chip");
  await fill("#vl-task-sub", "Book 5 calls"); // typed but not added: should still be saved
  await ev(`__t.click(document.querySelector('[role=dialog] button[type=submit]'))`);
  const c = await waitCall("create_task", 1);
  eq({ m: c.method, b: c.body }, { m: "POST", b: { title: NEW, milestone: M1, status: "To Do", priority: "High", due_date: "2026-12-20", description: "Find out when they need late-night rides", checklist: [{ checklist_item: "Write interview script", is_completed: 0 }, { checklist_item: "Book 5 calls", is_completed: 0 }], venture: VID, order_in_column: 1 } }, "create payload (bottom of To Do: max order 0 + 1)");
  await waitFor(`!document.querySelector('#vl-task-title') && document.body.innerText.includes('created')`, "form closed + toast");
  ok((await colTitles("To Do")).includes(NEW), "new card not in To Do");
  eq(await pill(NEW), "0/2", "new card checklist pill");
  ok(await ev(`${card(NEW)}.innerText.includes('High'.toUpperCase()) || ${card(NEW)}.textContent.includes('High')`), "High badge");
});

await test("Column '+ Add' pre-fills that status; milestone filter pre-selects the milestone", async () => {
  await clickSel(`[aria-label="Show tasks for milestone 2: MVP Scope & Wireframing"]`);
  await waitFor(`!!document.querySelector('[aria-label^="Clear filter"]')`, "filter on");
  await clickSel(`[aria-label="Add task to In Review"]`);
  await waitFor(`!!document.querySelector('#vl-task-title')`, "form");
  eq(await ev(`[document.querySelector('#vl-task-status').value, document.querySelector('#vl-task-milestone').value]`), ["In Review", `VMIL-${VID}-2`], "pre-filled status + milestone");
  await click("Cancel", { within: "[role=dialog]", exact: true });
  await waitFor(`!document.querySelector('#vl-task-title')`, "closed");
  eq(calls("create_task").length, 1, "Cancel must not create");
  await click("All milestones");
  await waitFor(`!document.querySelector('[aria-label^="Clear filter"]')`, "filter off");
});

await test("2a. 'Move to' menu: To Do → In Progress → PUT update_task {status, order_in_column}", async () => {
  const n = calls("update_task").length;
  await moveVia(NEW, "In Progress");
  const c = await waitCall("update_task", n + 1);
  const t = be.findTask(c.body.name);
  eq({ m: c.method, b: c.body }, { m: "PUT", b: { name: t.name, status: "In Progress", order_in_column: 0 } }, "move payload");
  await waitFor(`[...document.querySelector('${col("In Progress")}').querySelectorAll('[aria-label^="Open task: "]')].some(e=>e.getAttribute('aria-label')==='Open task: ${NEW}')`, "card in In Progress");
  ok((await colTitles("In Progress")).includes(NEW), "card not in In Progress");
  eq(t.status, "In Progress", "server status");
});

await test("2b. Drag & drop: In Progress → Done → PUT update_task", async () => {
  const n = calls("update_task").length;
  await ev(`__t.drag(${card(NEW)}, document.querySelector('${col("Done")}'))`);
  const c = await waitCall("update_task", n + 1);
  eq({ s: c.body.status, o: c.body.order_in_column }, { s: "Done", o: 0 }, "drop payload");
  await waitFor(`[...document.querySelector('${col("Done")}').querySelectorAll('[aria-label^="Open task: "]')].some(e=>e.getAttribute('aria-label')==='Open task: ${NEW}')`, "card in Done");
  await waitFor(`document.querySelector('[data-kpi=tasks]').textContent.includes('1/6')`, "Tasks Completed KPI 1/6");
});

await test("Move fails on the server → card rolls back to its column + error toast", async () => {
  be.state.failNext.add("update_task");
  await moveVia("Synthesize feedback", "In Review");
  await waitFor(`document.body.innerText.includes('Couldn’t move the task')`, "error toast");
  await waitFor(`[...document.querySelector('${col("Backlog")}').querySelectorAll('[aria-label^="Open task: "]')].some(e=>e.getAttribute('aria-label')==='Open task: Synthesize feedback')`, "rolled back to Backlog");
});

await test("2c. Drawer: rename (Enter), priority, clear due date, description Save → PUT update_task each", async () => {
  await clickSel(`[aria-label="Open task: ${NEW}"]`);
  await waitFor(drawerOpen, "drawer");
  await shot("task-drawer");
  let n = calls("update_task").length;
  await ev(`document.querySelector('#vl-td-title').focus(); true`); // a real user is typing in it
  await fill("#vl-td-title", "Run 6 student interviews");
  await ev(`__t.key('#vl-td-title','Enter')`);
  let c = await waitCall("update_task", n + 1);
  eq(c.body.title, "Run 6 student interviews", "rename payload");
  n += 1;
  await ev(`__t.click([...document.querySelectorAll('[role=dialog] button[aria-pressed]')].find(b=>b.textContent.trim()==='Urgent'))`);
  c = await waitCall("update_task", n + 1);
  eq(c.body.priority, "Urgent", "priority payload");
  n += 1;
  await clickSel(`[aria-label="Clear due date"]`);
  c = await waitCall("update_task", n + 1);
  eq(c.body.due_date, "", "cleared due date is sent as \"\"");
  n += 1;
  await fill("#vl-td-desc", "Late-night + weekend riders");
  await click("Save description");
  c = await waitCall("update_task", n + 1);
  eq(c.body.description, "Late-night + weekend riders", "description payload");
  await waitFor(`!__t.find('Save description')`, "save button hidden once saved");
  const t = be.findTask(c.body.name);
  eq({ title: t.title, p: t.priority, due: t.due_date, d: t.description }, { title: "Run 6 student interviews", p: "Urgent", due: null, d: "Late-night + weekend riders" }, "server task");
  await closeDrawer();
  ok(await ev(`!!document.querySelector('[aria-label="Open task: Run 6 student interviews"]')`), "card shows new title");
});
const T2 = "Run 6 student interviews";

await test("3. Checklist: add 2 (Enter), check 1, rename 1, delete 1 → correct API calls; card pill live", async () => {
  await clickSel(`[aria-label="Open task: ${T2}"]`);
  await waitFor(drawerOpen, "drawer");
  const task = be.tasksOf(VID).find((x) => x.title === T2);
  // remove the two starter subtasks so the scenario starts from zero
  for (const r of [...task.checklist]) {
    await clickSel(`[aria-label="Delete subtask ${r.checklist_item}"]`);
    await waitFor(`!document.querySelector('[aria-label="Delete subtask ${r.checklist_item}"]')`, "row removed");
  }
  eq(calls("delete_checklist_item").map((c) => [c.method, c.query.task]), [["DELETE", task.name], ["DELETE", task.name]], "delete calls");
  for (const item of ["Shortlist 10 students", "Book interview slots"]) {
    await fill("#vl-td-new", item);
    await ev(`document.querySelector('#vl-td-new').form.requestSubmit(); true`);
    await waitFor(`!!document.querySelector('[aria-label="Delete subtask ${item}"]')`, `row ${item}`);
  }
  eq(calls("add_checklist_item").map((c) => c.body), [{ task: task.name, checklist_item: "Shortlist 10 students" }, { task: task.name, checklist_item: "Book interview slots" }], "add payloads");
  eq(await ev(`document.querySelector('[data-progress]').textContent`), "0 of 2 completed (0%)", "progress text");
  const row1 = task.checklist.find((r) => r.checklist_item === "Shortlist 10 students");
  await clickSel(`[aria-label="Mark done: Shortlist 10 students"]`);
  let c = await waitCall("update_checklist_item", 1);
  eq({ m: c.method, b: c.body }, { m: "PUT", b: { task: task.name, checklist_id: row1.name, is_completed: 1 } }, "toggle payload uses row name as checklist_id");
  await waitFor(`document.querySelector('[data-progress]').textContent === '1 of 2 completed (50%)'`, "progress 1/2");
  const row2 = task.checklist.find((r) => r.checklist_item === "Book interview slots");
  await clickSel(`[aria-label="Rename Book interview slots"]`);
  await waitFor(`!!document.querySelector('[aria-label="Rename subtask"]')`, "rename input");
  await fill(`[aria-label="Rename subtask"]`, "Book 6 interview slots");
  await ev(`__t.key('[aria-label="Rename subtask"]','Enter')`);
  c = await waitCall("update_checklist_item", 2);
  eq(c.body, { task: task.name, checklist_id: row2.name, checklist_item: "Book 6 interview slots" }, "rename payload");
  await clickSel(`[aria-label="Delete subtask Book 6 interview slots"]`);
  c = await waitCall("delete_checklist_item", 3);
  eq({ m: c.method, q: c.query }, { m: "DELETE", q: { task: task.name, checklist_id: row2.name } }, "delete call");
  await waitFor(`document.querySelector('[data-progress]').textContent === '1 of 1 completed (100%)'`, "progress 1/1");
  eq(await pill(T2), "1/1", "card checklist counter updated live (behind the drawer)");
  eq(be.findTask(task.name).checklist.map((r) => [r.checklist_item, r.is_completed]), [["Shortlist 10 students", 1]], "server checklist");
});

await test("Checklist toggle fails → checkbox rolls back + error toast", async () => {
  be.state.failNext.add("update_checklist_item");
  await clickSel(`[aria-label="Mark not done: Shortlist 10 students"]`);
  await waitFor(`document.body.innerText.includes('Couldn’t update the subtask')`, "error toast");
  await waitFor(`!!document.querySelector('[aria-label="Mark not done: Shortlist 10 students"]')`, "still checked");
  await closeDrawer();
});

await test("4a. Template task: no Delete button, shows 'Template tasks cannot be deleted'", async () => {
  await clickSel(`[aria-label="Open task: Interview 15 target users"]`);
  await waitFor(drawerOpen, "drawer");
  ok(await ev(`document.querySelector('[role=dialog]').innerText.includes('Template tasks cannot be deleted')`), "template note");
  ok(!(await ev(`!!__t.find('Delete Task')`)), "Delete Task should be hidden");
  await closeDrawer();
});

await test("4b. Custom task: Delete Task → confirm → DELETE delete_task?name=; card gone, drawer closed", async () => {
  await clickSel(`[aria-label="Open task: ${T2}"]`);
  await waitFor(drawerOpen, "drawer");
  await click("Delete Task");
  await waitFor(`[...document.querySelectorAll('[role=dialog]')].some(d=>d.innerText.includes('Delete this task?'))`, "confirm");
  eq(calls("delete_task").length, 0, "deleted before confirming");
  await ev(`__t.click([...document.querySelectorAll('[role=dialog]')].find(d=>d.innerText.includes('Delete this task?')).querySelector('button.bg-red-600'))`);
  const c = await waitCall("delete_task", 1);
  eq({ m: c.method, q: Object.keys(c.query) }, { m: "DELETE", q: ["name"] }, "delete call");
  await waitFor(`!document.querySelector('#vl-td-title') && !document.querySelector('[aria-label="Open task: ${T2}"]')`, "drawer closed + card gone");
  ok(!be.tasksOf(VID).some((t) => t.title === T2), "still on server");
});

await test("Board / List toggle; list view remembered after reload", async () => {
  await ev(`__t.click([...document.querySelectorAll('[role=radio]')].find(b=>b.textContent.trim()==='List'))`);
  await waitFor(`!!document.querySelector('${col("Backlog")} ul.divide-y') || document.querySelector('${col("Backlog")}')?.tagName==='SECTION' && !!document.querySelector('[aria-label="Add task to Backlog"]')`, "list view");
  await shot("tasks-list");
  await go("/venturelab/execution");
  await waitFor(`[...document.querySelectorAll('[role=radio]')].find(b=>b.textContent.trim()==='List')?.getAttribute('aria-checked')==='true'`, "list view after reload", 30000);
  await moveVia("Map onboarding journey", "In Review"); // the menu works in list view too
  await waitFor(`(()=>{const s=document.querySelector('${col("In Review")}'); return s && s.textContent.includes('Map onboarding journey')})()`, "moved in list view");
  await ev(`__t.click([...document.querySelectorAll('[role=radio]')].find(b=>b.textContent.trim()==='Board'))`);
});

await test("Reload: board matches the server (moves persisted)", async () => {
  await go("/venturelab/execution");
  await waitFor(`!!document.querySelector('${col("In Review")}')`, "board", 30000);
  eq(await colTitles("In Review"), ["Map onboarding journey"], "In Review after reload");
  eq(await colTitles("Backlog"), ["Interview 15 target users", "Clickable Figma prototype", "Synthesize feedback"], "Backlog after reload (sorted by order_in_column)");
});

await test("Phone: drawer is full-screen, board columns scroll inside, page has no sideways scroll", async () => {
  await viewport(390, 844);
  eq(await ev(`document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1`), true, "page scrolls sideways");
  await shot("tasks-390", true);
  await clickSel(`[aria-label="Open task: Interview 15 target users"]`);
  await waitFor(drawerOpen, "drawer");
  await sleep(400);
  const r = await ev(`(()=>{const b=document.querySelector('[role=dialog]').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width), Math.round(b.height)]})()`);
  eq(r, [0, 390, 844], "drawer box on phone");
  await shot("task-drawer-390");
  await closeDrawer();
  await viewport(1440, 1000);
});

const code = b.finish();
setTimeout(() => process.exit(code), 500);
