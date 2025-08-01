// Shared MCP server creation logic
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTools } from "./tools/index.js";

export function createMcpServer(name = "api2mcp", version = "1.0.0") {
  const server = new McpServer({
    name,
    version,
    capabilities: {
      resources: {},
      tools: {},
    },
  });

  // Register all tools from the centralized tools module
  registerTools(server);

  return server;
}