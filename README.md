# Bloop Commute

Subscription office commute in Bengaluru: own EV cabs and e-autos, weekly or monthly plans, daily or hybrid.

| Folder | What's in it |
|---|---|
| `app/` | The rider app. `index.html` is the single-file prototype; `src/` has its sources (app.js, more.js, styles, server-link.js). |
| `backend/` | Node.js API, PostgreSQL schema and migrations, background jobs, tests and docs. Serves the app with live data. See `backend/README.md`. |
| `mobile/` | The Android and iPhone app (Expo). Uses the same API. See `mobile/README.md`. |
| `design-ideas/` | Design exploration pages (time slots, plan, landing, home states, new-user screen…). |
| `docs/` | Product flowchart. |

Run everything locally: `cd backend && cp .env.example .env && ./scripts/local-db.sh && npm run migrate && npm run seed:dev && npm start`, then open http://localhost:8080.
