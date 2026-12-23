import { sql } from "./db";

export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];

export const cleanAllergen = (a: string) =>
  a.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/s$/, "");

export type User = {
  id: string; diet: string; allergens: string[];
  default_budget: number | null; city: string; lat: number; lng: number;
};

export type Filters = {
  q?: string; cuisine?: string; vegOnly?: boolean; maxPrice?: number;
  minRating?: number; maxEta?: number; minSpice?: number; exclude?: string[];
};

// The REST API and the MCP server will both call this function.
// Diet and allergens come from the profile. A request can only add limits.
export async function searchDishes(user: User, f: Filters) {
  const exclude = [...user.allergens, ...(f.exclude ?? [])];
  const vegOnly = f.vegOnly === true || user.diet === "veg" || user.diet === "jain";
  const jain = user.diet === "jain";
  const noMeat = user.diet === "eggetarian";
  const maxPrice = f.maxPrice ?? user.default_budget;

  return sql`
    with r as (
      select id, name, cuisine, rating,
        6371 * 2 * asin(sqrt(
          power(sin(radians(lat - ${user.lat}::float8) / 2), 2) +
          cos(radians(${user.lat}::float8)) * cos(radians(lat)) *
          power(sin(radians(lng - ${user.lng}::float8) / 2), 2)
        )) as km
      from restaurants,
        lateral (select (now() at time zone 'Asia/Kolkata')::time as t,
                        split_part(open_hours, '-', 1)::time as opens,
                        split_part(open_hours, '-', 2)::time as closes) h
      where city = ${user.city} and is_open
        and case when opens <= closes then t >= opens and t < closes
                 else t >= opens or t < closes end  -- hours cross midnight
    )
    select d.id as dish_id, d.name, d.price, d.veg_type, d.spice_level, d.allergens,
           r.id as restaurant_id, r.name as restaurant, r.rating as restaurant_rating,
           d.prep_minutes + ceil(r.km * 3)::int as eta_minutes  -- 20 km/h
    from dishes d join r on r.id = d.restaurant_id
    where not (d.allergens && ${exclude}::text[])
      and (not ${vegOnly}::boolean or d.veg_type = 'veg')
      and (not ${jain}::boolean or d.jain_friendly)
      and (not ${noMeat}::boolean or d.veg_type <> 'nonveg')
      and (${maxPrice}::int is null or d.price <= ${maxPrice}::int)
      and (${f.q ?? null}::text is null or strpos(lower(d.name), lower(${f.q ?? null}::text)) > 0)
      and (${f.cuisine ?? null}::text is null or lower(r.cuisine) = lower(${f.cuisine ?? null}::text))
      and (${f.minRating ?? null}::float8 is null or r.rating >= ${f.minRating ?? null}::float8)
      and (${f.minSpice ?? null}::int is null or d.spice_level >= ${f.minSpice ?? null}::int)
      and (${f.maxEta ?? null}::int is null
           or d.prep_minutes + ceil(r.km * 3)::int <= ${f.maxEta ?? null}::int)
    order by r.rating desc, d.rating desc, d.price
    limit 20
  `;
}
