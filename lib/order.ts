import { sql } from "./db";
import { CartError, etaMinutes, viewCart, blocked, isOpen } from "./cart";
import type { User } from "./search";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAD_ID = "Invalid or expired confirmation id. Preview the order again.";

export async function placeOrder(user: User, id: unknown, confirmLarge: unknown, now = new Date()) {
  if (typeof id !== "string" || !UUID.test(id)) throw new CartError(BAD_ID);

  // Safety is checked again at the moment of ordering
  const cart = await viewCart(user);
  for (const row of cart.rows) {
    if (!row.is_open || !isOpen(row.open_hours, now)) throw new CartError("Restaurant is closed");
    const reason = blocked(user, row);
    if (reason) throw new CartError(reason);
  }
  if (cart.total > 2000 && confirmLarge !== true)
    throw new CartError("Order is above Rs 2000. Ask the user again, then set confirm_large_order.");

  if (cart.rows.length === 0) throw new CartError(BAD_ID);
  const eta_minutes = etaMinutes(user, cart.rows);

  // One statement: the id is used once, and only if the cart has not changed
  const [order] = await sql`
    with cart as (
      update carts set version = carts.version + 1
      from confirmations f
      where f.id = ${id}::uuid and f.user_id = ${user.id} and carts.user_id = f.user_id
        and f.used_at is null and f.expires_at > now() and carts.version = f.cart_version
      returning f.id, f.total, carts.restaurant_id
    ), used as (
      update confirmations set used_at = now() where id in (select id from cart)
    ), placed as (
      insert into orders (user_id, restaurant_id, confirmation_id, total, eta_minutes)
      select ${user.id}::uuid, restaurant_id, id, total, ${eta_minutes}::int from cart
      returning id, total, eta_minutes
    ), lines as (
      insert into order_items (order_id, dish_id, qty, price)
      select placed.id, i.dish_id, i.qty, d.price
      from placed, cart_items i join dishes d on d.id = i.dish_id
      where i.user_id = ${user.id}
    ), emptied as (
      delete from cart_items where user_id = ${user.id} and exists (select 1 from placed)
    )
    select id as order_id, total, eta_minutes from placed`;
  if (!order) throw new CartError(BAD_ID);
  return { ...order, status: "PLACED" };
}

// The simulator is sped up so that the whole lifecycle takes 5 minutes
export function statusAt(seconds: number, cancelled: boolean) {
  if (cancelled) return "CANCELLED";
  if (seconds < 30) return "PLACED";
  if (seconds < 60) return "ACCEPTED";
  if (seconds < 180) return "PREPARING";
  if (seconds < 300) return "OUT_FOR_DELIVERY";
  return "DELIVERED";
}

export async function trackOrder(user: User, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw new CartError("Order not found");
  const [o] = await sql`
    select id as order_id, total, eta_minutes, cancelled_at,
           extract(epoch from now() - placed_at)::float8 as age
    from orders where id = ${id}::uuid and user_id = ${user.id}`;
  if (!o) throw new CartError("Order not found");
  const { age, cancelled_at, ...order } = o;
  return { ...order, status: statusAt(age, cancelled_at !== null) };
}

export async function cancelOrder(user: User, id: unknown) {
  await trackOrder(user, id); // proves the order belongs to this user
  const rows = await sql`
    update orders set cancelled_at = now()
    where id = ${id as string}::uuid and user_id = ${user.id} and cancelled_at is null
      and placed_at > now() - interval '60 seconds'
    returning id`;
  if (rows.length === 0) throw new CartError("Too late to cancel this order");
  return trackOrder(user, id);
}
