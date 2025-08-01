# MCP Server

## Quick Start

```bash
npm install
npm run dev
```

Server runs on `http://localhost:3000`

## Desktop Setup

**HTTP Mode (recommended):**
```json
{
  "mcpServers": {
    "api2mcp": {
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer mcp_key_claude_desktop"
      }
    }
  }
}
```

**Stdio Mode:** (use for claude desktop)
```json
{
  "mcpServers": {
    "api2mcp": {
      "command": "node",
      "args": ["/path/to/your/project/src/stdio.js"]
    }
  }
}
```

## Docker

```bash
docker build -t api2mcp .
docker run -p 3000:3000 api2mcp
```