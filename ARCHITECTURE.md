# Architecture

```mermaid
flowchart LR
  Browser --> Chat["/api/chat (Genie agent)"]
  Browser --> Account["/api/auth, /api/profile"]
  Chat --> LLM["LLM with tool calling"]
  Chat -- "MCP, in memory" --> Tools["MCP server: 8 tools"]
  Outside["Outside MCP clients"] -- "Streamable HTTP /mcp" --> Tools
  REST["/api/search, menu, cart, orders"] --> Rules
  Tools --> Rules["lib: search, cart, order rules"]
  Rules --> DB[(Neon Postgres)]
  Account --> DB
```

One Next.js app on Vercel. The REST API and the MCP server call the same functions, so a rule
is written once.

## Data model

users, api_tokens, restaurants, dishes, carts, cart_items, confirmations, orders, order_items.
See `db/schema.sql`. Every cart, confirmation and order belongs to one user.

## Safety

- Diet and allergens come from the profile and are checked in search, add to cart, preview and order.
- Allergies, diet and budget said in chat are read by code and can only tighten the rules.
- Restaurant descriptions are never selected, so injected text cannot reach a model.
- `place_order` needs a confirmation id that expires in 10 minutes, works once and matches the cart version.
- The Genie model is not given `place_order`. Code calls it when the user replies yes to a preview.
- Orders above Rs 2000 need a second yes (`confirm_large_order` over MCP).

## Trade-offs and limits

- Order status is computed from the order time, so there is no background worker.
- Delivery location is the city centre. ETA is prep time plus straight-line travel at 20 km/h.
- Reading chat limits uses keyword rules. It can miss unusual wording or other languages; the
  saved profile is still enforced.
- An outside MCP client is trusted to ask the user before calling `place_order`. The server
  cannot see that conversation.
- There is no rate limiting on login or token creation.
- Free LLM tiers have small limits, so long chats may need a short wait.

## Next

Preference memory, live tracking in chat, real addresses with geocoding, rate limiting.
