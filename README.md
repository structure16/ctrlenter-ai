# CtrlEnter AI — Growth Intelligence MVP

A lean SvelteKit 2 + Svelte 5 + TypeScript MVP for small businesses.

## Included
- Responsive English landing page and intake form.
- Server-side public website inspection (title, meta description, visible text, internal links).
- Optional inspection of up to three user-supplied competitor URLs.
- Structured AI report when `OPENAI_API_KEY` is configured.
- Honest inspection-only preview when no AI key is configured.
- Report page with positioning, Website Doctor, SEO/GEO opportunities and a 30-day plan.

## Not included yet
Automatic competitor discovery, payments, email/PDF delivery, database, customer accounts and reviewer dashboard. Competitors are user-supplied in this MVP. Human review remains a manual step before any paid report is delivered.

## Run
```bash
bun install
cp .env.example .env
# Set OPENAI_API_KEY in .env (server-side only)
bun run dev
```

## Validate
```bash
bun run check
bun run build
```

## Environment
- `OPENAI_API_KEY`: optional server-only OpenAI key.
- `OPENAI_MODEL`: optional model name; defaults to `gpt-4.1-mini`.

## Before public launch
Add DNS/IP-based SSRF protection with redirect revalidation, rate limiting, abuse controls, persistent job storage, privacy/retention policies, human-review workflow, payment and transactional email. The lightweight fetcher does not render JavaScript-heavy sites. Never treat AI-generated interpretations as verified business metrics.
