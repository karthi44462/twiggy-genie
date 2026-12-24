import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getUser } from "../../lib/api";
import { createServer } from "../../lib/mcp";

// Stateless: each request gets its own server, tied to the user of its token
export async function POST(request: Request) {
  const user = await getUser(request);
  if (!user)
    return Response.json(
      { error: "Missing or invalid bearer token" },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } }
    );

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await createServer(user).connect(transport);
  return transport.handleRequest(request);
}

const notAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
