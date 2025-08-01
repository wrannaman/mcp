const testTool = {
  name: "test_tool",
  description: "A test tool for demonstrating MCP server functionality",
  inputSchema: {
    type: "object",
    properties: {
      message: {
        type: "string",
        description: "Message to echo back"
      }
    }
  },
  handler: async (params) => {
    console.log('🔍 Tool received params:', JSON.stringify(params, null, 2));
    const message = params?.message || "Hello from MCP!";
    return {
      result: `Test tool executed successfully! Message: ${message}`,
      timestamp: new Date().toISOString(),
      server: "api2mcp v1.0.0",
      debug_params: params // Include what we received for debugging
    };
  }
}

export default testTool;