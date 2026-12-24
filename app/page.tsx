"use client";
import { useEffect, useState } from "react";

type Line = { who: "you" | "genie" | "tool"; text: string };
type Cart = { restaurant: string | null; items: { dish_id: string; name: string; price: number; qty: number }[]; total: number };

const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
const box = "border rounded px-3 py-2 bg-transparent";

export default function Home() {
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState({ diet: "veg", allergens: "", city: "Bengaluru", budget: "500" });
  const [lines, setLines] = useState<Line[]>([]);
  const [history, setHistory] = useState<object[]>([]);
  const [pending, setPending] = useState<{ total: number; eta: number } | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setToken(localStorage.getItem("token") ?? ""), []);

  async function start() {
    setError("");
    const response = await fetch("/api/eval/token", {
      method: "POST",
      body: JSON.stringify({
        diet: profile.diet, city: profile.city, budget: Number(profile.budget),
        allergens: profile.allergens.split(",").map((a) => a.trim()).filter(Boolean),
      }),
    });
    const data = await response.json();
    if (!response.ok) return setError(data.error);
    localStorage.setItem("token", data.token);
    setToken(data.token);
  }

  function reset() {
    localStorage.removeItem("token");
    setToken(""); setLines([]); setHistory([]); setPending(null); setCart(null); setError("");
  }

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true); setError(""); setInput("");
    setLines((l) => [...l, { who: "you", text }]);
    const messages = [...history, { role: "user", content: text }];
    let replying = false;

    function show(event: any) {
      if (event.type === "text") {
        const first = !replying;
        replying = true;
        setLines((l) => first
          ? [...l, { who: "genie", text: event.delta }]
          : [...l.slice(0, -1), { who: "genie", text: l[l.length - 1].text + event.delta }]);
      } else if (event.type === "tool") {
        replying = false;
        setLines((l) => [...l, { who: "tool", text: `${event.name} ${JSON.stringify(event.args)}` }]);
      } else if (event.type === "result" && !event.ok) {
        setLines((l) => [...l, { who: "tool", text: `blocked: ${event.text}` }]);
      } else if (event.type === "cart") setCart(event.cart);
      else if (event.type === "state") { setHistory(event.history); setPending(event.pending); }
      else if (event.type === "error") setError(event.message);
    }

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages, pending }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n");
        buffer = parts.pop()!;
        parts.filter(Boolean).forEach((p) => show(JSON.parse(p)));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
    setBusy(false);
  }

  if (!token)
    return (
      <main className="mx-auto max-w-sm p-6 flex flex-col gap-3">
        <h1 className="text-2xl font-bold">Twiggy Genie</h1>
        <label>Diet
          <select className={`${box} w-full`} value={profile.diet} onChange={(e) => setProfile({ ...profile, diet: e.target.value })}>
            {["veg", "jain", "eggetarian", "nonveg"].map((d) => <option key={d} className="text-black">{d}</option>)}
          </select>
        </label>
        <label>City
          <select className={`${box} w-full`} value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })}>
            {CITIES.map((c) => <option key={c} className="text-black">{c}</option>)}
          </select>
        </label>
        <label>Allergies (comma separated)
          <input className={`${box} w-full`} placeholder="peanut, dairy" value={profile.allergens} onChange={(e) => setProfile({ ...profile, allergens: e.target.value })} />
        </label>
        <label>Budget (Rs)
          <input className={`${box} w-full`} type="number" value={profile.budget} onChange={(e) => setProfile({ ...profile, budget: e.target.value })} />
        </label>
        <button className={box} onClick={start}>Start chatting</button>
        {error && <p className="text-red-500">{error}</p>}
      </main>
    );

  return (
    <main className="mx-auto max-w-4xl p-4 grid gap-4 md:grid-cols-[1fr_280px]">
      <section className="flex flex-col gap-2">
        <header className="flex justify-between">
          <h1 className="text-2xl font-bold">Twiggy Genie</h1>
          <button className="underline" onClick={reset}>Change profile</button>
        </header>
        {lines.map((line, i) => (
          <p key={i} className={line.who === "tool" ? "text-xs font-mono opacity-60 break-all"
            : `whitespace-pre-wrap rounded p-2 ${line.who === "you" ? "border" : ""}`}>
            {line.who === "tool" ? "tool: " : line.who === "you" ? "You: " : "Genie: "}{line.text}
          </p>
        ))}
        {busy && <p className="opacity-60">Working...</p>}
        {error && <p className="text-red-500">{error}</p>}
        <div className="flex gap-2">
          <input className={`${box} flex-1`} value={input} placeholder="Something spicy under 300"
            onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send(input)} />
          <button className={box} disabled={busy} onClick={() => send(input)}>Send</button>
        </div>
      </section>
      <aside className="border rounded p-3 h-fit">
        <h2 className="font-bold">Cart</h2>
        {!cart?.items.length && <p className="opacity-60">Empty</p>}
        {cart?.restaurant && <p>{cart.restaurant}</p>}
        {cart?.items.map((item) => (
          <p key={item.dish_id} className="flex justify-between">
            <span>{item.qty} x {item.name}</span><span>Rs {item.qty * item.price}</span>
          </p>
        ))}
        {!!cart?.items.length && <p className="font-bold">Total: Rs {cart.total}</p>}
        {pending && (
          <div className="mt-3 flex flex-col gap-2">
            <p>Ready to order: Rs {pending.total}, about {pending.eta} min.</p>
            <button className={box} disabled={busy} onClick={() => send("yes")}>Confirm order</button>
          </div>
        )}
      </aside>
    </main>
  );
}
