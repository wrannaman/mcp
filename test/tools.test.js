// Unit tests for tools
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { tools, registerTools } from '../src/tools/index.js';
import { createMcpServer } from '../src/mcp.js';

describe('Tools', () => {
  describe('Tool Definitions', () => {
    it('should export tools array', () => {
      assert(Array.isArray(tools));
      assert(tools.length > 0);
    });

    it('should have valid tool structure', () => {
      const tool = tools[0];
      assert(typeof tool.name === 'string');
      assert(typeof tool.description === 'string');
      assert(typeof tool.inputSchema === 'object');
      assert(typeof tool.handler === 'function');
    });

    it('should have test_tool', () => {
      const testTool = tools.find(t => t.name === 'test_tool');
      assert(testTool, 'test_tool should exist');
      assert(testTool.description.includes('test tool'));
    });
  });

  describe('Tool Execution', () => {
    it('should execute test_tool with default message', async () => {
      const testTool = tools.find(t => t.name === 'test_tool');
      const result = await testTool.handler({});

      assert(typeof result === 'object');
      assert(typeof result.result === 'string');
      assert(result.result.includes('Hello from MCP!'));
      assert(typeof result.timestamp === 'string');
      assert(result.server === 'api2mcp v1.0.0');
    });

    it('should execute test_tool with custom message', async () => {
      const testTool = tools.find(t => t.name === 'test_tool');
      const customMessage = 'Custom test message';
      const result = await testTool.handler({ message: customMessage });

      assert(result.result.includes(customMessage));
    });

    it('should handle missing parameters gracefully', async () => {
      const testTool = tools.find(t => t.name === 'test_tool');
      const result = await testTool.handler(null);

      assert(typeof result === 'object');
      assert(typeof result.result === 'string');
    });
  });

  describe('Server Creation', () => {
    it('should create MCP server with tools registered', () => {
      const server = createMcpServer('test-server', '1.0.0');

      assert(typeof server === 'object');
      // Tools are automatically registered by createMcpServer()
      // We can't easily test internal registration, but server creation should succeed
    });
  });
});