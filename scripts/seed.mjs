// Loads the dataset into Postgres. Safe to run again.
// Run: node --env-file=.env.local scripts/seed.mjs
import { readFile } from "node:fs/promises";
import { Client } from "@neondatabase/serverless";

const load = async (name) =>
  readFile(new URL(`../data/${name}.json`, import.meta.url), "utf8");

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
  await client.query("begin");

  // Restaurants first, because dishes refer to them
  await client.query(
    `insert into restaurants
     select * from jsonb_populate_recordset(null::restaurants, $1::jsonb)
     on conflict (id) do nothing`,
    [await load("restaurants")]
  );

  await client.query(
    `insert into dishes
     select * from jsonb_populate_recordset(null::dishes, $1::jsonb)
     on conflict (id) do nothing`,
    [await load("dishes")]
  );

  await client.query("commit");

  const { rows } = await client.query(
    `select (select count(*) from restaurants) as restaurants,
            (select count(*) from dishes) as dishes`
  );
  console.log(rows[0]);
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
