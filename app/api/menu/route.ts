import { withUser } from "../../../lib/api";
import { getMenu } from "../../../lib/cart";

export const GET = (request: Request) =>
  withUser(request, async (user) => ({
    dishes: await getMenu(user, new URL(request.url).searchParams.get("restaurant_id") ?? ""),
  }));
