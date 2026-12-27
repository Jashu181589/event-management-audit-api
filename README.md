# Event Management and Audit API

A lightweight Node.js (CommonJS) REST API for managing application events, synchronizing external events, maintaining audit trails, and generating activity summaries.

## Stack

- `express` (`4.17.1`), `axios` (`0.21.1`), `lodash` (`4.17.19`), `uuid` (`8.3.1`), `dayjs` (`1.11.9`), `debug` (`4.3.7`), `dotenv` (`16.4.6`)

## Endpoints

- `GET /health` — Service health check
- `GET /api/events` — List events (supports `?category=`, `?severity=`, `?from=`, `?to=`)
- `GET /api/events/:id` — Get a single event
- `POST /api/events` — Create an event (with UUID v4 & audit record)
- `PUT /api/events/:id` — Update an event
- `DELETE /api/events/:id` — Delete an event
- `POST /api/events/sync` — Synchronize events from upstream via Axios
- `GET /api/audit` — List audit records
- `GET /api/audit/summary` — Grouped audit and event summaries

## Testing

```bash
npm install
npm test
```

Uses the built-in Node.js test runner (`node --test`).
