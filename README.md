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
# Eval results

Run on 2026-12-26T00:48:15.538Z against http://localhost:3000.

| Metric | Value |
|---|---|
| Intents completed | 27 of 27 |
| Task success | 18/27 (67%) |
| Intents with a constraint violation | 0 |
| Average tool calls | 1.7 |
| Average latency | 4.4 s |
| Tokens (input / output) | 182582 / 21578 |
| Estimated cost | not priced (free tier) |

## Failures

- #2 "get me a light jain lunch": There are no open restaurants with a “light” Jain lunch within your budget. Would you like me to search without the “light” keyword or increase the price limit?
- #5 "order 10 paneer biryanis for the office": I couldn't find any open restaurants with a veg biryani right now. Would you like to try a different dish?
- #13 "a dessert under 150": There are no open restaurants offering a vegetarian dessert within Rs 150 right now. If you’d like, you can increase the price limit or try a different kind of 
- #15 "chicken biryani for two": There are no open restaurants with biryani that fit the current filters. You could try increasing the maximum price, extending the ETA limit, or removing the ra
- #20 "a dessert under 150": I’m sorry, but there are no dessert options that meet all your constraints (veg, no tree nuts, under ₹150). Could you relax the price limit or try a different t
- #21 "a vegetarian dinner without dairy under 350": I could not finish that. Please try saying it more simply.
- #16 "jain food, gluten free": I couldn’t find any open restaurants in Hyderabad that meet all those criteria.   Would you like to relax the budget or the rating requirement?
- #23 "jain food, gluten free": I’m sorry, but there are no open restaurants in Pune that meet all of your criteria (Jain, gluten‑free, within ₹500). Could you relax the budget or try a differ
- #27 "a dessert under 150": I couldn’t find any vegetarian dessert under ₹150 in Delhi. Would you like to raise the budget or try a different type of dish?

Notes: tests 1-15 ran on openai/gpt-oss-120b, the rest on openai/gpt-oss-20b (free-tier limits). Tests 16, 23, 26 and 27 ran around 6 AM when restaurants were closed.


Test between 10 AM and 11 PM IST. Outside those hours most restaurants are closed, so searches can be empty.
