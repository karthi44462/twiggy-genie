import { sql } from "./db";
import { ALLERGENS, cleanAllergen } from "./search";

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"];

// Checks profile input. The location is the centre of the chosen city.
export async function readProfile(body: any) {
  const { diet, city, address = "", budget, allergens = [] } = body ?? {};
  if (!DIETS.includes(diet)) return { error: "Choose a diet" };
  if (!Array.isArray(allergens)) return { error: "allergens must be a list" };
  const clean: string[] = allergens.map((a) => cleanAllergen(String(a)));
  if (!clean.every((a) => ALLERGENS.includes(a))) return { error: "Unknown allergen" };
  const money = Number(budget);
  if (!Number.isInteger(money) || money <= 0 || money > 100000) return { error: "Enter a budget" };
  if (typeof address !== "string" || !address.trim() || address.length > 200)
    return { error: "Enter your address" };
  const [place] = await sql`
    select city, avg(lat) as lat, avg(lng) as lng from restaurants
    where city = ${String(city)} group by city`;
  if (!place) return { error: "Choose a city" };
  return {
    value: { diet, allergens: clean, budget: money, address: address.trim(),
             city: place.city as string, lat: place.lat as number, lng: place.lng as number },
  };
}
