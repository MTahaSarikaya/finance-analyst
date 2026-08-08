const mcpUrl = process.env.EXPO_PUBLIC_MCP_URL || 'http://localhost:8797/mcp';
let requestId = 0;

export async function callMcpTool<T>(name: string, args: Record<string, unknown>, timeoutMs = 30000): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(mcpUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method: 'tools/call', params: { name, arguments: args } }), signal: controller.signal });
  } catch (error) {
    console.warn(`[MCP] ${name} failed`, error instanceof Error ? error.message : String(error));
    throw error;
  } finally { clearTimeout(timeout); }
  const payload = await response.json() as { result?: { structuredContent?: T }; error?: { message?: string } };
  if (!response.ok || payload.error || !payload.result?.structuredContent) {
    const error = new Error(payload.error?.message || `MCP request failed with ${response.status}`);
    console.warn(`[MCP] ${name} returned an error`, error.message);
    throw error;
  }
  return payload.result.structuredContent;
}
