import { sql } from "../../../lib/db";
import { hashToken } from "../../../lib/auth";
import { ALLERGENS, cleanAllergen, searchDishes, type User } from "../../../lib/search";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return fail("Missing token", 401);

  const users = await sql`
    select u.id, u.diet, u.allergens, u.default_budget, u.city, u.lat, u.lng
    from api_tokens t join users u on u.id = t.user_id
    where t.token_hash = ${hashToken(token)} and t.expires_at > now()
  `;
  if (users.length === 0) return fail("Invalid token", 401);

  const p = new URL(request.url).searchParams;
  const numbers: Record<string, number | undefined> = {};
  for (const key of ["max_price", "min_rating", "max_eta", "min_spice"]) {
    const raw = p.get(key);
    if (raw === null) continue;
    const n = Number(raw);
    const whole = key === "min_rating" || Number.isInteger(n);
    if (raw === "" || !Number.isFinite(n) || n < 0 || !whole) return fail(`Invalid ${key}`, 400);
    numbers[key] = n;
  }

  const exclude = (p.get("exclude")?.split(",") ?? []).map(cleanAllergen);
  if (!exclude.every((a) => ALLERGENS.includes(a))) return fail("Unknown allergen", 400);

  const results = await searchDishes(users[0] as User, {
    q: p.get("q") ?? undefined,
    cuisine: p.get("cuisine") ?? undefined,
    vegOnly: p.get("veg") === "true",
    maxPrice: numbers.max_price,
    minRating: numbers.min_rating,
    maxEta: numbers.max_eta,
    minSpice: numbers.min_spice,
    exclude,
  });
  return Response.json({ results });
}
