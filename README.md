<img src="https://raw.githubusercontent.com/recount-run/brand/main/cover.png" alt="Recount: Proof on your own data, before you buy.">

# Recount example app: Ledgerly

![License: MIT](https://img.shields.io/badge/license-MIT-d7301a?labelColor=fbe9e5)
[![Tests](https://github.com/recount-run/example-app/actions/workflows/test.yml/badge.svg)](https://github.com/recount-run/example-app/actions/workflows/test.yml)

[Website](https://recount.run) · [SDK](https://github.com/recount-run/sdk) · [Docs](https://github.com/recount-run/docs) · [X](https://x.com/recountdotrun)

A complete working app connected to [Recount](https://recount.run) with [`@recount/sdk`](https://www.npmjs.com/package/@recount/sdk).

**Ledgerly** is a small sample product: it chases late invoices for you, and warns you about the risky ones on day
one. It sends reminders 1, 7, 14 and 30 days after an invoice is due. It flags an invoice as at risk when it's
15,000 or more, when the customer already paid two invoices more than 7 days late, or when it goes overdue.

**OldBooks** is a fake old invoicing tool, living in the same app. It holds six months of invoices, customers
and payments for a sample buyer, Acme Supply, with real-world mess: day-first dates, money written like
"€1.234,50", duplicate rows, blanks and a notes column with emails in it. It serves that data as CSV exports and
over a paged REST API with an API key, the way a real tool would. "Advance one day" adds new business, so
Recount's live days have something to pick up.

Together they show the whole flow: Acme connects OldBooks to Recount, its history is replayed through Ledgerly's
real logic, and the report shows what Ledgerly would have done.

## Run it

```bash
git clone https://github.com/recount-run/example-app.git
cd example-app
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3021 and sign in as `demo@ledgerly.test` / `demo`. Everything runs on a local database in
`./.data` (PGlite), so there's nothing else to set up.

To connect it to Recount, make a project in the Recount dashboard and put `RECOUNT_PROJECT` and `RECOUNT_SECRET`
in `.env.local` (or run `npx @recount/sdk init`, which does this for you). Recount calls your app over the
internet, so for a real run, deploy it or expose it with a tunnel. Then start a test run and give it Acme's data:

- **Files:** upload `data/acme/customers.csv`, `invoices.csv` and `activity.csv`.
- **Any API:** address `<your app>/api/oldbooks/v1`, header `Authorization`, key `Bearer ob_test_acme_7f3k2`,
  paths `customers`, `invoices`, `activity`.

`data/acme/truth.json` holds the right answers for that data, so you can check the report's numbers.
`npm run generate` makes the sample data again (same seed, same files).

## Where to look

| file | what it is |
|---|---|
| [`recount.json`](recount.json) | Ledgerly's data, events, outputs and how a win is counted |
| [`src/lib/core.ts`](src/lib/core.ts) | Ledgerly's real product logic, pure code, used both for real and in a recount |
| [`src/lib/recount.ts`](src/lib/recount.ts) | the recount handler: sandbox workspaces, `handleBatch`, retry-safe batches, "make it real" |
| [`src/app/api/recount/[...path]/route.ts`](src/app/api/recount/%5B...path%5D/route.ts) | the route Recount calls |
| [`src/lib/oldbooks.ts`](src/lib/oldbooks.ts) | the fake old tool and its API |

In a recount, every reminder and flag becomes `ctx.output(...)` instead of an email, and the logic runs at
`ctx.now`, never the real clock.

## License

MIT, © 2026 Recount LLC. See [LICENSE.md](LICENSE.md).
