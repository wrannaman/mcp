// Simple tests for running MCP server
// Run your server first: npm run start
// Then run tests: npm test
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { TestMCPClient } from './mcp-client.js';

const SERVER_URL = process.env.MCP_SERVER_URL || 'http://localhost:3000';
const API_KEY = process.env.MCP_API_KEY || 'mcp_key_test_das54';

describe('MCP Server Tests', () => {
  let client;

  it('should connect and initialize', async () => {
    client = new TestMCPClient();
    await client.connectHTTP(SERVER_URL, API_KEY);

    const initResult = await client.initialize();

    assert(initResult, 'Should get initialization result');
    assert(initResult.protocolVersion === '2024-11-05', 'Should support MCP protocol version');
    assert(initResult.serverInfo, 'Should have server info');
    assert(initResult.serverInfo.name, 'Should have server name');
  });

  it('should list available tools', async () => {
    const tools = await client.listTools();

    assert(Array.isArray(tools), 'Tools should be an array');
    assert(tools.length > 0, 'Should have at least one tool');

    const testTool = tools.find(t => t.name === 'test_tool');
    assert(testTool, 'Should have test_tool');
    assert(testTool.description, 'Tool should have description');
    assert(testTool.inputSchema, 'Tool should have input schema');
  });

  it('should execute test_tool', async () => {
    const result = await client.callTool('test_tool', { message: 'Hello from test!' });
    assert(result, 'Should get tool result');
    assert(result.result, 'Should have result field');
    assert(result.result.includes('Test tool executed successfully!'), 'Should execute tool successfully');
    assert(result.timestamp, 'Should have timestamp');
    assert(result.server, 'Should have server info');
  });

  it('should handle tool with no arguments', async () => {
    const result = await client.callTool('test_tool');

    assert(result, 'Should get tool result');
    assert(result.result, 'Should have result field');
    assert(result.result.includes('Hello from MCP!'), 'Should use default message');
  });

  it('should cleanup connection', async () => {
    await client.close();
    assert(true, 'Should close without errors');
  });
});