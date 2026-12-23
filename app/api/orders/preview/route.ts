import { withUser } from "../../../../lib/api";
import { previewOrder } from "../../../../lib/cart";

export const POST = (request: Request) => withUser(request, (user) => previewOrder(user));
