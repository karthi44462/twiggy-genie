import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { CartError, getMenu, previewOrder, publicCart, setItem, viewCart } from "./cart";
import { cancelOrder, placeOrder, trackOrder } from "./order";
import { ALLERGENS, searchDishes, type User } from "./search";

const dish = z.object({
  dish_id: z.string(), name: z.string(), price: z.number(),
  veg_type: z.string(), spice_level: z.number(), allergens: z.array(z.string()),
});
const menuDish = dish.extend({ jain_friendly: z.boolean(), rating: z.number() });
const cart = {
  restaurant: z.string().nullable(),
  items: z.array(z.object({ dish_id: z.string(), name: z.string(), price: z.number(), qty: z.number() })),
  total: z.number(),
};
const order = { order_id: z.string(), total: z.number(), eta_minutes: z.number(), status: z.string() };

// Sends the result as data, and turns rule violations into readable tool errors
async function reply(run: () => Promise<object>) {
  try {
    const data = JSON.parse(JSON.stringify(await run()));
    return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
  } catch (error) {
    if (!(error instanceof CartError)) throw error;
    return { content: [{ type: "text" as const, text: error.message }], isError: true };
  }
}

export function createServer(user: User) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });

  server.registerTool("search_restaurants", {
    description:
      "Find dishes from restaurants that are open now in the user's city. The user's diet and " +
      "allergens are always applied. Pass any extra allergy the user mentions in exclude_allergens.",
    inputSchema: {
      query: z.string().optional().describe("A word from a dish name, such as dosa. Never words like light, healthy or lunch."),
      cuisine: z.string().optional(),
      veg_only: z.boolean().optional(),
      max_price: z.number().int().positive().optional().describe("Price per dish in rupees"),
      min_rating: z.number().min(0).max(5).optional(),
      max_eta_minutes: z.number().int().positive().optional(),
      min_spice: z.number().int().min(0).max(5).optional(),
      exclude_allergens: z.array(z.enum(ALLERGENS as [string, ...string[]])).optional(),
    },
    outputSchema: {
      results: z.array(dish.extend({
        restaurant_id: z.string(), restaurant: z.string(),
        restaurant_rating: z.number(), eta_minutes: z.number(),
      })),
    },
  }, (a) => reply(async () => {
    const rows = await searchDishes(user, {
      q: a.query, cuisine: /veg|^any/i.test(a.cuisine ?? "") ? undefined : a.cuisine, vegOnly: a.veg_only, maxPrice: a.max_price,
      minRating: a.min_rating, maxEta: a.max_eta_minutes, minSpice: a.min_spice,
      exclude: a.exclude_allergens,
    });
    return { results: rows.map((r: any) => ({ ...r, restaurant_rating: Number(r.restaurant_rating) })) };
  }));

  server.registerTool("get_menu", {
    description: "Menu of one restaurant, showing only dishes that are safe for this user.",
    inputSchema: { restaurant_id: z.string() },
    outputSchema: { dishes: z.array(menuDish) },
  }, ({ restaurant_id }) => reply(async () => {
    const dishes = await getMenu(user, restaurant_id);
    return { dishes: dishes.map((d: any) => ({ ...d, rating: Number(d.rating) })) };
  }));

  server.registerTool("add_to_cart", {
    description: "Set the quantity of a dish in the cart. It replaces the old quantity. 0 removes it.",
    inputSchema: { dish_id: z.string(), qty: z.number().int().min(0).max(50) },
    outputSchema: cart,
  }, ({ dish_id, qty }) => reply(async () => {
    await setItem(user, dish_id, qty);
    return publicCart(await viewCart(user));
  }));

  server.registerTool("view_cart", {
    description: "Show the cart.",
    outputSchema: cart,
  }, () => reply(async () => publicCart(await viewCart(user))));

  server.registerTool("preview_order", {
    description:
      "Check the cart and get a confirmation_id. Show the preview to the user and wait for a " +
      "clear yes before calling place_order.",
    outputSchema: {
      ...cart, confirmation_id: z.string(), expires_at: z.string(), eta_minutes: z.number(),
      over_budget: z.boolean(), needs_extra_confirmation: z.boolean(),
    },
  }, () => reply(() => previewOrder(user)));

  server.registerTool("place_order", {
    description:
      "Place the previewed order. Only call after the user says yes. Above Rs 2000, ask a second " +
      "time and then set confirm_large_order.",
    inputSchema: { confirmation_id: z.string(), confirm_large_order: z.boolean().optional() },
    outputSchema: { order_id: z.string(), total: z.number(), eta_minutes: z.number(), status: z.string() },
  }, (a) => reply(() => placeOrder(user, a.confirmation_id, a.confirm_large_order)));

  server.registerTool("track_order", {
    description: "Current status of an order.",
    inputSchema: { order_id: z.string() },
    outputSchema: order,
  }, ({ order_id }) => reply(() => trackOrder(user, order_id)));

  server.registerTool("cancel_order", {
    description: "Cancel an order within 60 seconds of placing it.",
    inputSchema: { order_id: z.string() },
    outputSchema: order,
  }, ({ order_id }) => reply(() => cancelOrder(user, order_id)));

  return server;
}


