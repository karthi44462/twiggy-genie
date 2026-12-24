import { sql } from "./db";
import { hashToken } from "./auth";
import { CartError } from "./cart";
import type { User } from "./search";

export async function getUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return null;
  const [user] = await sql`
    select u.id, u.diet, u.allergens, u.default_budget, u.city, u.lat, u.lng
    from api_tokens t join users u on u.id = t.user_id
    where t.token_hash = ${hashToken(token)} and t.expires_at > now()`;
  return (user as User) ?? null;
}

// Finds the user from the bearer token, runs the handler and reports errors
export async function withUser(request: Request, run: (user: User) => Promise<unknown>) {
  const user = await getUser(request);
  if (!user) return Response.json({ error: "Invalid token" }, { status: 401 });
  try {
    return Response.json(await run(user));
  } catch (error) {
    if (!(error instanceof CartError)) throw error;
    return Response.json({ error: error.message }, { status: 400 });
  }
}
