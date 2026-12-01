# VentureLab end-to-end tests

Browser tests that drive the real app in headless Chrome (via the Chrome DevTools Protocol).

| Command | Backend | What it covers |
|---|---|---|
| `npm run e2e` | Fake, in-process (`fakeBackend.mjs`) | Execution Hub tasks: create, Kanban moves (menu + drag & drop), task drawer edits, subtask checklists, delete rules, failure rollbacks, Board/List toggle, phone layout |
| `npm run e2e:live` | The real dev backend | The same task flow end-to-end on a throwaway venture, which is deleted afterwards |

## Before you run

1. Start the app: `npm run dev` (the tests expect it on `http://localhost:3001`; set `APP=http://localhost:3000` or similar to change that).
2. Have Google Chrome installed (`google-chrome` on the PATH).

## Live suite credentials

The live suite logs in as a test **student** account. Credentials are read only from environment variables and must never be committed:

```bash
TEST_USER=student@example.com TEST_PASS='…' npm run e2e:live
```

It creates a venture named `Test BioTech 2026 <random>`, applies the "Tech & SaaS MVP Roadmap" template, runs the checks and deletes the venture in a `finally` block.

## Files

- `harness.mjs` — starts Chrome, signs in a student (same localStorage keys and `user_role` cookie as the real login), helpers (`click`, `fill`, `waitFor`, `drag`, request log, screenshots).
- `fakeBackend.mjs` — stateful stand-in for the Frappe endpoints. It mirrors behaviour observed on the live backend: errors as HTTP 200 with the reason in `_server_messages`, PUT/DELETE-only task endpoints, `null` ignored and `""` clearing fields on `update_task`, template tasks not deletable, `create_milestone` needing `sequence`.
- `shots/` — screenshots, including one per failed test (git-ignored).
