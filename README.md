# NODRIA

NODRIA is a fictional Spanish technology retailer built as an academic full-stack product demonstration. It brings a B2C storefront, B2B enquiry flow, customer area, PC Builder, and operations foundation into one Next.js application.

> **Demo notice:** the company, products, reviews, orders, and payment outcomes are fictional. The local demo can persist form submissions and orders to ignored files under `.data/`. No real payment is processed. Never enter bank-card details or real personal data.

## Current state

The project targets three execution modes: hosted online, a central multi-user LAN server, and one-computer local use. The portable Windows path contains a standalone build, PostgreSQL/PostgREST runtime, same-origin gateway, first-admin flow, persistent account files, checksummed backup and controlled restore. Vercel is the current online host at <https://nodria-academico.vercel.app>; public GET routes and Supabase-backed search previously returned HTTP 200, but authenticated workflows and current remote schema compatibility remain unverified. The former Netlify project was deleted on 2026-12-12. Candidate ZIP v78 and its exact report/checksum are in `dist/`; its isolated local suite passed, but the WSL2 storefront request timed out when the Windows firewall had a matching Caddy `Block` rule. ZIP v77 passed the full WSL2 virtual-client flow; neither result is physical LAN acceptance. The firewall was not changed. Physical LAN, clean Windows, blocked-Internet and production acceptance remain pending. NODRIA is an academic demo: products, stock, customers, orders, reviews and payment outcomes are fictional; no money is processed. The current source branch has not been deployed to Vercel Production. See [current status](./docs/STATUS.md), [production runbook](./docs/PRODUCTION_RUNBOOK.md), [portable status](./docs/PORTABLE_EDITION.md) and [mode audit log](./docs/LAN_MODE_EXECUTION.md).

## Local setup

Requirements: Node.js supported by Next.js 16 and pnpm 10.32.1. Docker Desktop is needed only for Supabase local.

```powershell
corepack enable
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
pnpm dev
```

Open <http://localhost:3000>. For the file-backed local Demo Mode, leave the two Supabase variables empty and keep `DEMO_MODE=true`. It uses fictional records under ignored `.data/` files and does not create an Auth session. For Supabase local with Auth, migrations, seed, environment keys and reset steps, follow [the setup guide](./docs/SETUP.md). Never put a secret/service-role key in a `NEXT_PUBLIC_*` variable.

Follow the [10–15 minute academic demo script](./docs/DEMO_SCRIPT.md) for the approved/rejected checkout, public B2B request and support intake. It labels file Demo Mode separately from workflows that require Supabase local and Auth.

## Commands

```powershell
pnpm dev
pnpm lint
pnpm build
pnpm start
pnpm portable:runtime
pnpm portable:build
pnpm portable:package
pnpm portable:test
```

On 2026-12-14, current source checks passed: TypeScript, ESLint, 389 Vitest cases in 52 files, 35 Node tests, the full dependency audit, a Next.js 16.5.1 production build (42 routes), and demo Playwright (19/19). PowerShell parsing passed for 13 files; Node syntax passed for 19 scripts. Playwright still reports the B2B hydration mismatch `caret-color: transparent`, not found in application source and not yet attributed. ZIP v78 is [NODRIA-Portable-LAN-20261214-v78.zip](./dist/NODRIA-Portable-LAN-20261214-v78.zip), 195,235,511 bytes, SHA-256 `13eb822dd94baab40a0b6a9855485d6b52a4d801aecd7e6a100dad97dda53753`. Its local exact-ZIP suite passed; the WSL2 request timed out because the test host had an inbound Caddy `Block` rule. ZIP v77 passed a full WSL2 virtual-client flow, but this does not substitute for an external device. No firewall setting changed. Windows-clean, physical LAN/mobile, Internet-disabled, real SCM, load and authenticated online acceptance remain unverified. NODRIA is not certified for production. See [functional parity matrix](./docs/FUNCTIONAL_PARITY_MATRIX.md), [execution log](./docs/LAN_MODE_EXECUTION.md) and [production runbook](./docs/PRODUCTION_RUNBOOK.md).

For Windows portable setup, see [server administration](./docs/portable/MANUAL-SERVIDOR.md), [user access](./docs/portable/MANUAL-USUARIO.md), [security limits](./docs/portable/SEGURIDAD.md), [requirements](./docs/portable/REQUISITOS.md) and [troubleshooting](./docs/portable/SOLUCION-DE-PROBLEMAS.md).

## Shared context for contributors

- [Project brief](./docs/PROJECT_BRIEF.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Decisions](./docs/DECISIONS.md)
- [Status](./docs/STATUS.md)
- [Workstreams](./docs/WORKSTREAMS.md)
- [Agent handoff](./docs/AGENT_HANDOFF.md)
- [Agent rules](./AGENTS.md)

The repository and reviewed migrations are the source of truth when docs become stale. Before modifying Next.js code, read the relevant guide under `node_modules/next/dist/docs/` as directed by `AGENTS.md`.
