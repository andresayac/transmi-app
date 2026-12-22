import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createMcpServer } from '@/lib/server/mcp';
import { rateLimit, tooManyText } from '@/lib/server/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Roomy: Claude, ChatGPT and Gemini call from their servers, so many people share an IP
const limit = rateLimit('mcp', 600);
const balanceLimit = rateLimit('mcp-saldo', 30);

/** Public origin for links back to the app, as the client reached us (through the reverse proxy). */
function publicOrigin(request: Request): string {
    const url = new URL(request.url);
    const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || url.host;
    const proto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || url.protocol.slice(0, -1);
    return `${proto}://${host}`;
}

// POST /api/mcp — MCP server (Streamable HTTP) with the assistant's tools, for Claude, ChatGPT, Gemini
// and other MCP clients. Stateless with JSON responses: no sessions, every request gets its own server.
export async function POST(request: Request) {
    const wait = limit(request);
    if (wait) return rpcError(429, tooManyText('Demasiadas consultas seguidas.', wait), { 'Retry-After': String(wait) });

    const server = createMcpServer(publicOrigin(request), (tool) => {
        const busy = tool === 'consultar_saldo' ? balanceLimit(request) : 0;
        return busy ? tooManyText('Se consultaron muchos saldos seguidos.', busy) : null;
    });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    try {
        // In JSON mode this resolves once every response is in the body
        return await transport.handleRequest(request);
    } finally {
        await server.close();
    }
}

function rpcError(status: number, message: string, headers: Record<string, string>) {
    return Response.json({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }, { status, headers });
}

// Stateless: no server-to-client stream to open (GET) and no session to end (DELETE)
const methodNotAllowed = () => rpcError(405, 'Method not allowed.', { Allow: 'POST' });

export { methodNotAllowed as GET, methodNotAllowed as DELETE };
