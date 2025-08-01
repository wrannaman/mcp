// Centralized tool definitions for MCP server
// This file defines all tools once - used by both HTTP and stdio transports
import testTool from "./test.tool.js";
export const tools = [
  testTool,
  // Add more tools here as you build your SaaS
  // {
  //   name: "another_tool",
  //   description: "Another tool example",
  //   inputSchema: { ... },
  //   handler: async (params) => { ... }
  // }
];

// Helper function to register all tools on an MCP server instance
export function registerTools(mcpServer) {
  for (const tool of tools) {
    mcpServer.tool(
      tool.name,
      tool.description,
      tool.inputSchema.properties, // MCP expects properties directly, not full schema
      tool.handler
    );
  }
  return mcpServer;
}