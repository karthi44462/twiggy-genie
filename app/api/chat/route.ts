import { getUser } from "../../../lib/api";
import { runAgent, type Message } from "../../../lib/agent";

export const maxDuration = 60;

// Replies with one JSON event per line, so the page can show progress live
export async function POST(request: Request) {
  const user = await getUser(request);
  if (!user) return Response.json({ error: "Invalid token" }, { status: 401 });

  const body = await request.json().catch(() => null);
  let history: Message[] = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((m: Message) => ["user", "assistant", "tool"].includes(m?.role));
  // Keep the last 4 user turns, starting at a user message
  const turns = history.flatMap((m, i) => (m.role === "user" ? [i] : []));
  if (turns.length === 0) return Response.json({ error: "No message" }, { status: 400 });
  history = history.slice(turns.slice(-4)[0]);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        await runAgent(user, history, body.pending ?? null, send);
      } catch (error) {
        console.error(error);
        send({ type: "error", message: error instanceof Error ? error.message : "Something went wrong" });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson" } });
}
