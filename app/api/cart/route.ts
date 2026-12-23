import { withUser } from "../../../lib/api";
import { CartError, publicCart, setItem, viewCart } from "../../../lib/cart";

export const GET = (request: Request) =>
  withUser(request, async (user) => publicCart(await viewCart(user)));

export const POST = (request: Request) =>
  withUser(request, async (user) => {
    const body = await request.json().catch(() => null);
    if (typeof body?.dish_id !== "string") throw new CartError("dish_id is required");
    await setItem(user, body.dish_id, body.qty ?? 1);
    return publicCart(await viewCart(user));
  });
