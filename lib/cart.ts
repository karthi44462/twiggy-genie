import { sql } from "./db";
import type { User } from "./search";

export class CartError extends Error {}

// Hours are in India time and may cross midnight, e.g. 18:00-02:00
export function isOpen(hours: string, now = new Date()) {
  const time = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(11, 16);
  const [from, to] = hours.split("-");
  return from <= to ? time >= from && time < to : time >= from || time < to;
}

// Returns why this user must not get this dish, or null if it is safe
export function blocked(user: User, dish: any): string | null {
  const allergen = dish.allergens.find((a: string) => user.allergens.includes(a));
  if (allergen) return `${dish.name} contains ${allergen}`;
  const veg = dish.veg_type === "veg";
  if (user.diet === "veg" && !veg) return `${dish.name} is not veg`;
  if (user.diet === "jain" && !(veg && dish.jain_friendly)) return `${dish.name} is not Jain`;
  if (user.diet === "eggetarian" && dish.veg_type === "nonveg") return `${dish.name} has meat`;
  return null;
}

export async function getMenu(user: User, restaurantId: string) {
  const dishes = await sql`
    select d.id as dish_id, d.name, d.price, d.veg_type, d.jain_friendly,
           d.spice_level, d.allergens, d.rating
    from dishes d join restaurants r on r.id = d.restaurant_id
    where r.id = ${restaurantId} and r.city = ${user.city}
    order by d.name`;
  return dishes.filter((d: any) => !blocked(user, d));
}

// Sets the quantity, so "make it two" is qty 2. qty 0 removes the dish.
export async function setItem(user: User, dishId: string, qty: number, now = new Date()) {
  if (!Number.isInteger(qty) || qty < 0 || qty > 50) throw new CartError("qty must be 0 to 50");

  if (qty === 0) {
    await sql`
      with gone as (
        delete from cart_items where user_id = ${user.id} and dish_id = ${dishId} returning 1
      )
      update carts set version = version + 1
      where user_id = ${user.id} and exists (select 1 from gone)`;
    return;
  }

  const [dish] = await sql`
    select d.name, d.allergens, d.veg_type, d.jain_friendly, d.restaurant_id,
           r.city, r.is_open, r.open_hours
    from dishes d join restaurants r on r.id = d.restaurant_id
    where d.id = ${dishId}`;
  if (!dish || dish.city !== user.city) throw new CartError("Dish not found in your city");
  if (!dish.is_open || !isOpen(dish.open_hours, now)) throw new CartError("Restaurant is closed");
  const reason = blocked(user, dish);
  if (reason) throw new CartError(reason);

  const saved = await sql`
    with cart as (
      insert into carts (user_id, restaurant_id) values (${user.id}, ${dish.restaurant_id})
      on conflict (user_id) do update
        set restaurant_id = excluded.restaurant_id, version = carts.version + 1
        where carts.restaurant_id = excluded.restaurant_id
           or not exists (select 1 from cart_items i where i.user_id = carts.user_id)
      returning user_id
    )
    insert into cart_items (user_id, dish_id, qty)
    select user_id, ${dishId}::text, ${qty}::int from cart
    on conflict (user_id, dish_id) do update set qty = excluded.qty
    returning qty`;
  if (saved.length === 0)
    throw new CartError("Your cart has another restaurant. Remove those items first.");
}

export async function viewCart(user: User) {
  const rows = await sql`
    select c.version, i.qty, d.id as dish_id, d.name, d.price, d.allergens, d.veg_type,
           d.jain_friendly, d.prep_minutes, r.name as restaurant, r.is_open,
           r.open_hours, r.lat, r.lng
    from carts c
    join cart_items i on i.user_id = c.user_id
    join dishes d on d.id = i.dish_id
    join restaurants r on r.id = d.restaurant_id
    where c.user_id = ${user.id}
    order by d.id`;
  const total = rows.reduce((sum: number, r: any) => sum + r.price * r.qty, 0);
  return { rows, total };
}

export const publicCart = ({ rows, total }: { rows: any[]; total: number }) => ({
  restaurant: rows[0]?.restaurant ?? null,
  items: rows.map(({ dish_id, name, price, qty }) => ({ dish_id, name, price, qty })),
  total,
});

export function etaMinutes(user: User, rows: any[]) {
  const rad = (x: number) => (x * Math.PI) / 180;
  const { lat, lng } = rows[0];
  const a =
    Math.sin(rad(lat - user.lat) / 2) ** 2 +
    Math.cos(rad(user.lat)) * Math.cos(rad(lat)) * Math.sin(rad(lng - user.lng) / 2) ** 2;
  const km = 6371 * 2 * Math.asin(Math.sqrt(a));
  return Math.max(...rows.map((r) => r.prep_minutes)) + Math.ceil(km * 3);
}

// Creates the confirmation id that place_order will require
export async function previewOrder(user: User, now = new Date()) {
  const cart = await viewCart(user);
  if (cart.rows.length === 0) throw new CartError("Cart is empty");
  for (const row of cart.rows) {
    // Checked again: time has passed and the profile may have changed
    if (!row.is_open || !isOpen(row.open_hours, now)) throw new CartError("Restaurant is closed");
    const reason = blocked(user, row);
    if (reason) throw new CartError(reason);
  }
  const [confirmation] = await sql`
    insert into confirmations (user_id, cart_version, total, expires_at)
    values (${user.id}, ${cart.rows[0].version}, ${cart.total}, now() + interval '10 minutes')
    returning id, expires_at`;
  return {
    confirmation_id: confirmation.id,
    expires_at: confirmation.expires_at,
    ...publicCart(cart),
    eta_minutes: etaMinutes(user, cart.rows),
    over_budget: user.default_budget !== null && cart.total > user.default_budget,
    needs_extra_confirmation: cart.total > 2000,
  };
}
