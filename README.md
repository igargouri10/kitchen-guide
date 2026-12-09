# Kitchen Guide

Kitchen Guide helps people cook and shop with less waste: it tracks U.S. grocery prices from the Kroger Public API and user-confirmed receipts, groups recipes by cuisine with a step-by-step cooking view, and ranks recipes by what is already in the pantry. The price tracker is a real data pipeline (Python ingestion, dbt models, data-quality checks) on Supabase Postgres with a Next.js front end.

Status: public demo slice. Done: M0 (scaffold, security baseline, CI), M1 (daily Kroger prices, dbt models, data-quality checks), M2 (50 recipes, step player, units), plus a no-login "cook from what I have" page and a state-by-state price explorer. Done: M3 barcode scanning (camera via BarcodeDetector with a lazy-loaded zxing fallback, or typed UPC/EAN; Open Food Facts lookup shown live and never stored, USDA FoodData Central fallback; the user confirms the ingredient and quantity). Done: M5 live recipe discovery (a "Find more recipes online" search on the recipes page, backed by a server-side Spoonacular proxy that keeps only id, title and image URL, links every result to its spoonacular.com page, is rate limited, cached for a day and stopped by a daily call cap). Not started: receipts, accounts.

UI: React 19 + Next.js with the Astryx design system (`@astryxdesign/core`, neutral theme).

## Architecture

```mermaid
flowchart LR
  subgraph Client["Browser (Next.js app)"]
    UI[Pages and components]
    BC[Barcode scanner<br/>BarcodeDetector → zxing-js]
    TTS[Web Speech API]
  end

  subgraph Edge["Vercel (Next.js server)"]
    API[Route handlers / server actions<br/>auth, validation, rate limits]
  end

  subgraph Data["Postgres (Supabase)"]
    RAW[(raw schema)]
    STG[(staging, dbt)]
    MART[(marts, dbt)]
    APP[(app schema<br/>users, pantry, recipes)]
    OBJ[[Private storage<br/>receipt images, TTL 24h]]
  end

  subgraph Jobs["GitHub Actions cron"]
    ING[ingest_kroger.py]
    DBT[dbt build + tests]
    DQ[price anomaly checks]
  end

  subgraph Ext["External APIs (server-side only)"]
    KR[Kroger Public API]
    SP[Spoonacular]
    FDC[USDA FDC]
    OFF[Open Food Facts]
    GEM[Gemini Flash-Lite vision]
    YT[YouTube iframe embed]
  end

  UI --> API
  BC --> API
  API --> APP
  API --> OBJ
  API --> SP
  API --> OFF
  API --> GEM
  API --> FDC
  KR --> ING --> RAW
  API -- receipt lines --> RAW
  DBT --> STG --> MART
  DQ --> MART
  UI -. embed .-> YT
  MART --> API
```

## Setup

Requirements: Node 22+, Python 3.11+, Supabase CLI, Docker (for the local database), gitleaks (optional locally).

```bash
# web app
npm ci
cp .env.example .env.local        # fill in values; never commit this file
npm run dev

# database (needs Docker)
supabase start                    # applies supabase/migrations
supabase test db                  # runs the pgTAP tests in supabase/tests

# ingestion skeleton
python -m venv .venv && source .venv/bin/activate
pip install -e "pipeline[dev]"
pytest pipeline
python pipeline/ingest_kroger.py  # --dry-run is the default

# dbt (M1 onward)
pip install -r dbt/requirements.txt
cp dbt/profiles.yml.example ~/.dbt/profiles.yml
cd dbt && dbt parse
```

Optional secret-scan pre-commit hook:

```bash
ln -sf ../../scripts/pre-commit .git/hooks/pre-commit
```

Checks that run in CI: lint, typecheck, build, axe accessibility scan (`web`); database tests (`db`); pipeline tests (`python`); gitleaks (`secrets`).

## Security model

- **Row-level security everywhere.** Every table in the `app`, `raw`, `staging`, `marts` and `dq` schemas has RLS enabled and forced. User-owned tables allow access only where `(select auth.uid()) = user_id`; reference tables (cuisines, recipes) are select-only for everyone.
- **RLS guard in CI.** A pgTAP test fails the build if any table in those schemas has RLS disabled or not forced, and an anon-role smoke test confirms the anon key reads zero rows from every table.
- **Minimal API surface.** Only the `app` schema is exposed through the Data API. `raw`, `staging`, `marts` and `dq` are not reachable by API roles, and default privileges for `anon` and `authenticated` are revoked.
- **Database constraints mirror validation.** Positive bounded quantities and prices, allow-listed enums, and mandatory alt text for any step photo are enforced by `CHECK` constraints.
- **Cost and call caps.** `app.try_consume_api_call(provider, daily_cap)` is a `SECURITY DEFINER` kill switch backed by a daily counter, callable only by the service role. `app.try_consume_spoonacular_call()` caps live recipe search at 38 calls a day, under Spoonacular's free 50 points. The Kroger job has hard `MAX_CALLS_PER_RUN` and `MAX_PAGES` ceilings, no recursion, and defaults to `--dry-run`.
- **Browser hardening.** Strict Content-Security-Policy, `frame-ancestors 'none'`, `nosniff`, a restrictive Referrer-Policy and Permissions-Policy, self-hosted fonts, and no analytics.
- **Secrets.** Keys live in server environment variables only; `.env*` is ignored (except `.env.example`) and gitleaks runs in CI and as an optional pre-commit hook.

## Data sources

Kroger Public API, Spoonacular, USDA FoodData Central (CC0), Open Food Facts (ODbL; shown live, never merged). Attribution text is finalized before launch.

Owner: Ismail Gargouri.
