import { sql } from "../../../lib/db";
import { getUser, withUser } from "../../../lib/api";
import { readProfile } from "../../../lib/profile";

export const GET = (request: Request) =>
  withUser(request, async (user) => {
    const [row] = await sql`
      select email, diet, allergens, default_budget as budget, city, address
      from users where id = ${user.id}`;
    return row;
  });

export async function PUT(request: Request) {
  const user = await getUser(request);
  if (!user) return Response.json({ error: "Invalid token" }, { status: 401 });
  const { value: p, error } = await readProfile(await request.json().catch(() => null));
  if (!p) return Response.json({ error }, { status: 400 });
  await sql`
    update users set diet = ${p.diet}, allergens = ${p.allergens}::text[],
      default_budget = ${p.budget}, city = ${p.city}, address = ${p.address},
      lat = ${p.lat}, lng = ${p.lng}
    where id = ${user.id}`;
  // A cart from another city can no longer be delivered
  if (p.city !== user.city) await sql`delete from carts where user_id = ${user.id}`;
  return Response.json({ ok: true });
}
