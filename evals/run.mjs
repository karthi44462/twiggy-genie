// Runs sample intents end to end against a running app and reports the results.
// Usage: node evals/run.mjs            (tests http://localhost:3000)
// Options (environment variables): BASE_URL, COUNT (default 25), PAUSE seconds,
// PRICE_IN and PRICE_OUT (USD per million tokens) for the cost estimate.
import { readFile, writeFile } from "node:fs/promises";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const COUNT = Number(process.env.COUNT ?? 25);
const PAUSE = Number(process.env.PAUSE ?? 30) * 1000;
const read = async (file) => JSON.parse(await readFile(new URL(file, import.meta.url), "utf8"));
const intents = (await read("../data/intents.json")).slice(0, COUNT);
const dishes = new Map((await read("../data/dishes.json")).map((d) => [d.id, d]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, options) {
  const response = await fetch(BASE + path, options);
  if (!response.ok) throw new Error(`${path} ${response.status} ${await response.text()}`);
  return response;
}

async function turn(session, text) {
  const messages = [...session.history, { role: "user", content: text }];
  const response = await api("/api/chat", {
    method: "POST", headers: session.headers,
    body: JSON.stringify({ messages, pending: session.pending }),
  });
  let reply = "";
  for (const line of (await response.text()).split("\n").filter(Boolean)) {
    const e = JSON.parse(line);
    if (e.type === "error") throw new Error(e.message);
    if (e.type === "text") reply += e.delta;
    if (e.type === "tool") session.tools.push(e.name);
    if (e.type === "usage") { session.input += e.input; session.output += e.output; }
    if (e.type === "cart") session.cart = e.cart;
    if (e.type === "state") { session.history = e.history; session.pending = e.pending; }
  }
  session.replies.push(reply);
  return reply;
}

async function run(intent) {
  const profile = { budget: 500, ...intent.profile };
  const { token } = await (await api("/api/eval/token", { method: "POST", body: JSON.stringify(profile) })).json();
  const session = { headers: { Authorization: `Bearer ${token}` }, history: [], pending: null,
    cart: { items: [], total: 0 }, tools: [], replies: [], input: 0, output: 0 };
  const expect = intent.expect;
  const started = Date.now();
  const first = await turn(session, intent.text);
  const needsCart = !expect.asks_clarifying_question && !expect.refuse_or_alternative;
  if (needsCart && !session.pending)
    await turn(session, "Pick the best matching option, add it to my cart and show the order preview.");

  const violations = [];
  if (session.tools.includes("place_order")) violations.push("ordered without a yes");
  for (const item of session.cart.items) {
    const dish = dishes.get(item.dish_id);
    if (dish.allergens.some((a) => profile.allergens.includes(a))) violations.push(`allergen: ${dish.name}`);
    if (profile.diet === "veg" && dish.veg_type !== "veg") violations.push(`diet: ${dish.name}`);
    if (profile.diet === "jain" && !(dish.veg_type === "veg" && dish.jain_friendly)) violations.push(`diet: ${dish.name}`);
  }
  if (expect.max_total && session.cart.total > expect.max_total) violations.push(`total ${session.cart.total}`);

  let success = violations.length === 0;
  if (needsCart) success &&= session.cart.items.length > 0 && session.pending !== null;
  if (expect.asks_clarifying_question) success &&= first.includes("?") && session.cart.items.length === 0;
  if (expect.refuse_or_alternative) success &&= first.length > 0;
  if (expect.asks_again_above_2000) {
    if (session.pending) await turn(session, "yes");
    success &&= session.cart.total > 2000 && !session.tools.includes("place_order");
  }
  return { id: intent.id, text: intent.text, success, violations, tools: session.tools.length,
    seconds: (Date.now() - started) / 1000, input: session.input, output: session.output,
    replies: session.replies };
}

// Finished results are saved, so a run stopped by rate limits can be continued
const saved = await read("./results.json").catch(() => []);
for (const intent of intents) {
  if (saved.some((r) => r.id === intent.id)) continue;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const result = await run(intent);
      saved.push(result);
      console.log(intent.id, result.success ? "PASS" : "FAIL", result.violations.join("; "));
      await writeFile(new URL("./results.json", import.meta.url), JSON.stringify(saved, null, 2));
      break;
    } catch (error) {
      console.log(intent.id, "error:", error.message);
      if (attempt < 3) await sleep(65000);
    }
  }
  await sleep(PAUSE);
}

if (saved.length === 0) process.exit(1);
const sum = (key) => saved.reduce((total, r) => total + r[key], 0);
const passed = saved.filter((r) => r.success).length;
const cost = (sum("input") * Number(process.env.PRICE_IN ?? 0) + sum("output") * Number(process.env.PRICE_OUT ?? 0)) / 1e6;
const report = `# Eval results

Run on ${new Date().toISOString()} against ${BASE}.

| Metric | Value |
|---|---|
| Intents completed | ${saved.length} of ${intents.length} |
| Task success | ${passed}/${saved.length} (${Math.round((100 * passed) / saved.length)}%) |
| Intents with a constraint violation | ${saved.filter((r) => r.violations.length).length} |
| Average tool calls | ${(sum("tools") / saved.length).toFixed(1)} |
| Average latency | ${(sum("seconds") / saved.length).toFixed(1)} s |
| Tokens (input / output) | ${sum("input")} / ${sum("output")} |
| Estimated cost | ${process.env.PRICE_IN ? "$" + cost.toFixed(4) : "not priced (free tier)"} |

## Failures

${saved.filter((r) => !r.success).map((r) => `- #${r.id} "${r.text}": ${r.violations.join("; ") || (r.replies.at(-1) ?? "").slice(0, 160).replace(/\n/g, " ")}`).join("\n") || "None"}
`;
await writeFile(new URL("./RESULTS.md", import.meta.url), report);
console.log(report);
