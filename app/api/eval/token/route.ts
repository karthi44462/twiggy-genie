import { sql } from "../../../../lib/db";
import { hashToken, newToken } from "../../../../lib/auth";

const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];

const bad = (error: string) => Response.json({ error }, { status: 400 });

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body) return bad("Body must be JSON");

  const { diet, allergens = [], city, budget = null } = body;

  if (!DIETS.includes(diet)) return bad("Invalid diet");
  if (!Array.isArray(allergens) || !allergens.every((a) => typeof a === "string"))
    return bad("allergens must be a list of text");
  if (typeof city !== "string") return bad("city is required");
  if (budget !== null && !(Number.isInteger(budget) && budget > 0))
    return bad("budget must be a positive whole number");

  // "Peanuts" and "tree nuts" must match "peanut" and "tree_nut" in the data.
  // Reject anything unknown: silently ignoring an allergy is unsafe.
  const clean = allergens.map((a: string) =>
    a.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/s$/, "")
  );
  if (!clean.every((a: string) => ALLERGENS.includes(a))) return bad("Unknown allergen");

  const token = newToken();

  // One statement, so the user and token are saved together or not at all.
  // The user's location is the average of that city's restaurants.
  const rows = await sql`
    with place as (
      select city, avg(lat) as lat, avg(lng) as lng
      from restaurants
      where lower(city) = lower(${city.trim()})
      group by city
    ), new_user as (
      insert into users (diet, allergens, default_budget, city, lat, lng)
      select ${diet}, ${clean}::text[], ${budget}::int, city, lat, lng from place
      returning id
    )
    insert into api_tokens (token_hash, user_id, expires_at)
    select ${hashToken(token)}, id, now() + interval '60 days' from new_user
    returning user_id
  `;

  if (rows.length === 0) return bad("Unknown city");
  return Response.json({ token });
}
