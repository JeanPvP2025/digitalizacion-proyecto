# NODRIA — Project Brief

## Product

NODRIA is a fictional Spanish technology retailer and services company for an academic full-stack demonstration. The product is one modular platform connecting a public B2C storefront, B2B entry point, customer self-service, and internal operations. It is not a real business, payment processor, shipping provider, or source of commercial or legal advice.

## Mission

Build a coherent product that demonstrates workflows across catalogue, discovery, commerce, B2B, CRM, inventory, support, operations, analytics, and staff access. Prefer integrated capabilities over disconnected screens. Every visible action must work, be visibly disabled, or be labeled as a deliberate demo limit.

## Market and identity

- Market: Spain first, with future international expansion in mind.
- Language and currency: Spanish (`es-ES`) and EUR.
- Brand: NODRIA — “Tecnología con sentido.”
- Visual direction: editorial commerce; deep forest green, warm paper, lime accent; Sora display, DM Sans body, IBM Plex Mono technical metadata.
- NODRIA is an academic demonstration brand. The public store uses real manufacturer models, MPNs, observed EUR prices, specifications, and distinct product photos; it presents them as NODRIA's own catalog and provides no outbound retailer purchase links.
- Accounts, organizations, stock, customer orders, payment attempts, and reviews created by the demo are not commercial records. Example review content is labeled as example material; published customer reviews must come from eligible delivered orders.

## Technical baseline

- Next.js App Router, React, strict TypeScript and Tailwind CSS.
- Supabase Auth, PostgreSQL, RLS and Storage for connected deployments.
- Zod request validation; Server Components by default; Client Components only for browser interaction.
- Hosting migration (2026-12-12): Vercel project `nodria-academico` in the `lopezjuarezespacio` account's `prueba` team is connected to `JeanPvP2025/digitalizacion-proyecto`. Production deployment `dpl_8j3av8XsnmeGaT8upD9QCU7nsW8F` from `main` commit `b44de1c632a3bd15688e87a9fe49ed850d3afe8c` is `READY` and serves `https://nodria-academico.vercel.app`. Public smoke checks returned HTTP 200 for storefront, catalogue, sign-in, builder, checkout, business landing, search (Supabase source, 4 results), robots and sitemap. The previous Netlify project was deleted from the authenticated account; its former URL now shows “Site not found”. No Supabase writes were made. Remote authenticated workflows, Storage and schema compatibility remain unverified. NODRIA remains a fictional demonstration, not a real retailer or payment service.
- Hosting and public-route smoke checks are live. Remote Supabase Auth email delivery, catalog migration state, RLS and authenticated workflows still require verification from an account with access to the configured Supabase project; see `STATUS.md` and `PRODUCTION_RUNBOOK.md`.

## Demo and security rules

- The storefront checkout is an in-site simulation: it automatically approves a payment outcome and records an order in the configured database. It never moves money, requests or stores card data, or causes real shipping/refunds.
- Do not present demo stock, orders, customers, or reviews as verified commercial activity. Quote and support intake may use local files only during local development.
- Supabase values are `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never put service-role/secret keys in browser code or `NEXT_PUBLIC_*` variables.
- State clearly when data is local demo data. Do not claim Supabase persistence unless the configured code path is integrated and verified.
- Do not run the local filesystem demo fallback in production.

## Shared project context

Read [Architecture](ARCHITECTURE.md), [Decisions](DECISIONS.md), [Status](STATUS.md), [Workstreams](WORKSTREAMS.md), and [Agent handoff](AGENT_HANDOFF.md) before beginning a delegated task.
