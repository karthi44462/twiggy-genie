# Twiggy Genie

Order food by chat, or from any MCP client, with diet, allergy and budget rules enforced in code.

Live: https://twiggy-genie-pi-liard.vercel.app

## Setup

1. `npm install`
2. Create a Postgres database on Neon and run `db/schema.sql` in its SQL Editor.
3. Copy `.env.example` to `.env.local` and fill it in.
4. `node --env-file=.env.local scripts/seed.mjs`
5. `npm run dev`

## Test login

Sign up on the live page, or use `demo@twiggy.test` / `demo-pass-123`.

## Test token and MCP

```
POST /api/eval/token
{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}
```

Use the returned token as `Authorization: Bearer <token>` with the Streamable HTTP endpoint
`/mcp` (for example in MCP Inspector).

Tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order,
track_order, cancel_order.

Restaurants follow their opening hours in India time (most are 10:00-23:00), so searches
outside those hours return little or nothing.

## Feature status

| Item | Status |
|---|---|
| M1 Sign up, log in, profile | Done |
| M2 Commerce API and order lifecycle (sped up to 5 minutes) | Done |
| M3 MCP server | Done |
| M4 Genie chat | Done |
| M5 Guardrails | Done, see ARCHITECTURE.md for limits |
| M6 Evals | `node evals/run.mjs`, results in `evals/RESULTS.md` |
| G1 Streaming and tool trace | Done |
| G2 Preference memory, G3 live tracking, bonuses | Not built |

## Tests

`npx tsx --test tests/rules.test.ts`

## AI usage

Claude (claude.ai) wrote most of the code and documents in this repository, and helped with
setup and debugging. I ran the setup, database, deployment and testing.
