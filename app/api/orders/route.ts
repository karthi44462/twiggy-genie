import { withUser } from "../../../lib/api";
import { cancelOrder, placeOrder, trackOrder } from "../../../lib/order";

const orderId = (request: Request) => new URL(request.url).searchParams.get("order_id");

export const POST = (request: Request) =>
  withUser(request, async (user) => {
    const body = await request.json().catch(() => null);
    return placeOrder(user, body?.confirmation_id, body?.confirm_large_order);
  });

export const GET = (request: Request) =>
  withUser(request, (user) => trackOrder(user, orderId(request)));

export const DELETE = (request: Request) =>
  withUser(request, (user) => cancelOrder(user, orderId(request)));
