#!/usr/bin/env node

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./mcp.js";

// Create a simple MCP server for Claude Desktop using shared tool definitions
const server = createMcpServer("api2mcp-stdio", "1.0.0");

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("✅ Simple MCP Server running on stdio (no authentication)");
}

main().catch((error) => {
  console.error("❌ Fatal error in simple server:", error);
  process.exit(1);
});