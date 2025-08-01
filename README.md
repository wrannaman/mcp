# A simple, useful MCP Server

## How to run

```bash
npm install
npm run dev
```

## How to test

```bash
npm run test
```



# Claude desktop setup 

```bash 
{
  "mcpServers": {
    "api2mcp-simple": {
      "command": "node",
      "args": [
        "/private/var/ap/api2mpc/src/simple-server.js"
      ]
    }
  }
}
```

# http setup with api key.

```bash
{
  "mcpServers": {
    "api2mcp": {
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer mcp_key_claude_desktop",
        "Accept": "application/json, text/event-stream"
      }
    }
  }
}
```



