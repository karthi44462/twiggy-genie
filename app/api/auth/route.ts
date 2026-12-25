import { sql } from "../../../lib/db";
import { hashToken, newToken } from "../../../lib/auth";
import { checkPassword, hashPassword } from "../../../lib/password";
import { readProfile } from "../../../lib/profile";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

async function session(userId: string) {
  const token = newToken();
  await sql`insert into api_tokens (token_hash, user_id, expires_at)
            values (${hashToken(token)}, ${userId}, now() + interval '30 days')`;
  return Response.json({ token });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email");

  if (body.action === "signup") {
    if (password.length < 8 || password.length > 100) return fail("Password needs 8 to 100 characters");
    const { value: p, error } = await readProfile(body);
    if (!p) return fail(error!);
    const [user] = await sql`
      insert into users (email, password_hash, diet, allergens, default_budget, city, address, lat, lng)
      values (${email}, ${hashPassword(password)}, ${p.diet}, ${p.allergens}::text[], ${p.budget},
              ${p.city}, ${p.address}, ${p.lat}, ${p.lng})
      on conflict (email) do nothing returning id`;
    return user ? session(user.id) : fail("This email is already registered");
  }

  const [user] = await sql`select id, password_hash from users where email = ${email}`;
  if (!user || password.length > 100 || !checkPassword(password, user.password_hash))
    return fail("Wrong email or password", 401);
  return session(user.id);
}
