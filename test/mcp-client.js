// Simple MCP client for testing running servers
export class TestMCPClient {
  constructor() {
    this.client = null;
    this.transport = null;
  }

  async connectHTTP(baseUrl = 'http://localhost:3000', apiKey = 'mcp_key_test_das54') {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.sessionId = null;

    // Helper to make HTTP requests
    this.makeRequest = async (method, body, useSessionId = true) => {
      const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Authorization': `Bearer ${this.apiKey}`
      };

      // Only add session ID if we have one and it's requested
      if (this.sessionId && useSessionId) {
        headers['mcp-session-id'] = this.sessionId;
      }



      const response = await fetch(`${this.baseUrl}/mcp`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });

      const text = await response.text();

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${text}`);
      }

      let result;
      try {
        // Handle both plain JSON and SSE format
        if (text.startsWith('event:')) {
          // Parse SSE format - extract JSON from data: line
          const dataLine = text.split('\n').find(line => line.startsWith('data: '));
          if (dataLine) {
            const jsonStr = dataLine.substring(6); // Remove "data: " prefix
            result = JSON.parse(jsonStr);
          } else {
            result = text;
          }
        } else {
          // Plain JSON
          result = JSON.parse(text);
        }
      } catch (parseError) {
        result = text;
      }

      // Extract session ID from response headers if available
      const sessionHeader = response.headers.get('mcp-session-id');
      if (sessionHeader) {
        this.sessionId = sessionHeader;
      }

      return result;
    };

    return this;
  }

  async initialize() {
    const initRequest = {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: {
          name: 'test-client',
          version: '1.0.0'
        }
      }
    };

    // Don't use session ID for initialize request
    const response = await this.makeRequest('POST', initRequest, false);

    if (response.error) {
      throw new Error(`Initialize failed: ${response.error.message}`);
    }

    return response.result;
  }

  async listTools() {
    const toolsRequest = {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {}
    };

    const response = await this.makeRequest('POST', toolsRequest);

    if (response.error) {
      throw new Error(`List tools failed: ${response.error.message}`);
    }

    return response.result?.tools || [];
  }

  async callTool(name, args = {}) {
    const toolRequest = {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name,
        arguments: args
      }
    };

    const response = await this.makeRequest('POST', toolRequest);

    if (response.error) {
      throw new Error(`Tool call failed: ${response.error.message}`);
    }

    return response.result;
  }

  async close() {
    // For HTTP, just clear the session
    this.sessionId = null;
  }
}