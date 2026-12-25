"use client";
import { useEffect, useState } from "react";

const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];
export const box = "border rounded px-3 py-2 bg-transparent";

// Sign up and log in, or edit the profile when a token is given
export default function Account({ token, onDone }: { token?: string; onDone: (token?: string) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [form, setForm] = useState({ email: "", password: "", diet: "veg", city: "Bengaluru",
    address: "", budget: "500", allergens: [] as string[] });
  const [error, setError] = useState("");
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const profile = token || mode === "signup";

  useEffect(() => {
    if (!token) return;
    fetch("/api/profile", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((p) => set({ diet: p.diet, city: p.city, address: p.address ?? "",
        budget: String(p.budget ?? 500), allergens: p.allergens ?? [] }));
  }, [token]);

  async function submit() {
    setError("");
    const response = await fetch(token ? "/api/profile" : "/api/auth", {
      method: token ? "PUT" : "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ ...form, action: mode, budget: Number(form.budget) }),
    });
    const data = await response.json();
    if (!response.ok) return setError(data.error);
    onDone(data.token);
  }

  return (
    <main className="mx-auto w-full max-w-sm p-6 flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Twiggy Genie</h1>
      {!token && (
        <>
          <input className={box} type="email" placeholder="Email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
          <input className={box} type="password" placeholder="Password (8+ characters)" value={form.password} onChange={(e) => set({ password: e.target.value })} />
        </>
      )}
      {profile && (
        <>
          <label>Diet
            <select className={`${box} w-full`} value={form.diet} onChange={(e) => set({ diet: e.target.value })}>
              {["veg", "jain", "eggetarian", "nonveg"].map((d) => <option key={d} className="text-black">{d}</option>)}
            </select>
          </label>
          <label>City
            <select className={`${box} w-full`} value={form.city} onChange={(e) => set({ city: e.target.value })}>
              {CITIES.map((c) => <option key={c} className="text-black">{c}</option>)}
            </select>
          </label>
          <input className={box} placeholder="Delivery address" value={form.address} onChange={(e) => set({ address: e.target.value })} />
          <fieldset className="flex flex-wrap gap-3">
            <legend>Allergies</legend>
            {ALLERGENS.map((a) => (
              <label key={a}>
                <input type="checkbox" checked={form.allergens.includes(a)}
                  onChange={(e) => set({ allergens: e.target.checked ? [...form.allergens, a] : form.allergens.filter((x) => x !== a) })} /> {a.replace("_", " ")}
              </label>
            ))}
          </fieldset>
          <label>Default budget (Rs)
            <input className={`${box} w-full`} type="number" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
          </label>
        </>
      )}
      <button className={box} onClick={submit}>{token ? "Save profile" : mode === "login" ? "Log in" : "Sign up"}</button>
      {!token && (
        <button className="underline" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "New here? Sign up" : "Have an account? Log in"}
        </button>
      )}
      {token && <button className="underline" onClick={() => onDone()}>Cancel</button>}
      {error && <p className="text-red-500">{error}</p>}
    </main>
  );
}
