# Tellio

**Your voice, your terms.**  
*A product of Erasong Technologies (`mitellio.com`)*

Tellio is a privacy-first progressive web app (PWA) where publicly known owners and organizations receive messages, run Q&A feeds, and hold two-way conversations with respondents who choose how they appear: **Anonymous** (under a persistent device-scoped alias like *Blue Fox*), **Chosen name**, or **Real name** — with zero account required for respondents.

## Architecture Overview

- **Full-Stack Framework:** TanStack Start (SSR + Typed Server Functions + CSRF Middleware) on Vite & Nitro
- **UI & Brand System:** React 19, Tailwind CSS v4 (`oklch` brand tokens), Radix / shadcn/ui, Lucide icons, Recharts
- **Database & Realtime:** PostgreSQL + Supabase (Row-Level Security, column-level hash isolation, Realtime subscriptions) with automatic local JSON persistence fallback for zero-key local development
- **Product Tiers Included:**
  - **Personal:** Public profile (`/@handle`), shareable link (`/@handle/slug`), 1-on-1 private threads, persistent anonymous aliases, recovery codes (`TL-XXXX-XXXX`), owner-only group feed, dice prompts, watermarked reply cards
  - **Pro:** Multiple links, `approval_first` and `named_only` link modes, curated group feed publishing, keyword moderation & auto-pause, custom themes, branded share cards, and QR codes
  - **Business Suite:** Multi-tenant organizations (`/app/org/:orgSlug`), role-based team inbox (`admin`, `responder`, `viewer`), workflow statuses & assignment, categories & tags, structured JSONB feedback forms, urgent keyword escalation rules, analytics dashboard, audited CSV export, and audit trail
  - **Platform Admin:** Role-gated moderation report queue (`/app/admin`) with preserved message snapshots

## Local Development

1. Copy `.env.example` to `.env` and fill in your Supabase credentials (or run immediately in local development mode with persistent `.data/` storage):
   ```sh
   cp .env.example .env
   ```
2. Install dependencies and start the development server:
   ```sh
   npm install
   npm run dev
   ```
3. Run tests and type checks:
   ```sh
   npm run typecheck
   npm test
   npm run build
   ```
