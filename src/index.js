import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { config } from "./config.js";
import { createMcpServer } from "./mcp.js";

// Extract configuration
const { PORT, JWT_SECRET, SESSION_EXPIRY, RATE_LIMIT, OAUTH } = config;

// In-memory stores (use Redis/database in production)
const sessions = new Map();
const clients = new Map();
const authCodes = new Map();
const accessTokens = new Map();
const apiKeys = new Map();
const transports = new Map(); // Store MCP transports by session ID

// Initialize some demo API keys for testing
apiKeys.set('mcp_key_test_das54', {
  id: 'demo-key-1',
  name: 'Demo API Key',
  user_id: 'test-user',
  created_at: Date.now(),
  last_used: null,
  scopes: ['mcp']
});

apiKeys.set('mcp_key_claude_desktop', {
  id: 'claude-desktop-key',
  name: 'Claude Desktop Integration',
  user_id: 'claude-desktop-user',
  created_at: Date.now(),
  last_used: null,
  scopes: ['mcp']
});

// Security middleware configuration
const limiter = rateLimit({
  windowMs: RATE_LIMIT.windowMs,
  max: RATE_LIMIT.max,
  message: "Too many requests from this IP, please try again later."
});

// OAuth 2.1 Authorization Server Metadata
const authServerMetadata = {
  issuer: `http://localhost:${PORT}`,
  authorization_endpoint: `http://localhost:${PORT}/authorize`,
  token_endpoint: `http://localhost:${PORT}/token`,
  registration_endpoint: `http://localhost:${PORT}/register`,
  ...OAUTH
};

// Create Express app for OAuth endpoints
const app = express();

// Security middleware
app.use(helmet({
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
}));
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(limiter);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Utility functions
function generateSecureToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function generateSessionId() {
  return uuidv4();
}

function validatePKCE(codeVerifier, codeChallenge) {
  const hash = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return hash === codeChallenge;
}

function createAccessToken(clientId, sessionId, scopes = ['mcp']) {
  return jwt.sign(
    {
      client_id: clientId,
      session_id: sessionId,
      scope: scopes.join(' '),
      type: 'access_token'
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function createRefreshToken(clientId, sessionId) {
  return jwt.sign(
    {
      client_id: clientId,
      session_id: sessionId,
      type: 'refresh_token'
    },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

// OAuth 2.0 Authorization Server Metadata Discovery
app.get('/.well-known/oauth-authorization-server', (req, res) => {
  res.json(authServerMetadata);
});

// Dynamic Client Registration (RFC 7591)
app.post('/register', (req, res) => {
  try {
    const { redirect_uris, client_name, grant_types = ['authorization_code'] } = req.body;

    if (!redirect_uris || !Array.isArray(redirect_uris) || redirect_uris.length === 0) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'redirect_uris is required and must be an array'
      });
    }

    // Validate redirect URIs (must be localhost or HTTPS)
    for (const uri of redirect_uris) {
      const url = new URL(uri);
      if (!(url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1')) {
        return res.status(400).json({
          error: 'invalid_redirect_uri',
          error_description: 'Redirect URIs must be HTTPS or localhost'
        });
      }
    }

    const clientId = uuidv4();
    const clientSecret = generateSecureToken(); // For confidential clients

    const client = {
      client_id: clientId,
      client_secret: clientSecret,
      client_name: client_name || 'MCP Client',
      redirect_uris,
      grant_types,
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_basic',
      created_at: Date.now()
    };

    clients.set(clientId, client);

    res.status(201).json({
      client_id: clientId,
      client_secret: clientSecret,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      redirect_uris,
      grant_types,
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_basic'
    });
  } catch (error) {
    res.status(400).json({
      error: 'invalid_request',
      error_description: error.message
    });
  }
});

// Authorization endpoint
app.get('/authorize', (req, res) => {
  try {
    const {
      response_type,
      client_id,
      redirect_uri,
      scope = 'mcp',
      state,
      code_challenge,
      code_challenge_method
    } = req.query;

    // Validate request parameters
    if (response_type !== 'code') {
      return res.status(400).json({
        error: 'unsupported_response_type',
        error_description: 'Only authorization code flow is supported'
      });
    }

    if (!client_id || !redirect_uri) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'client_id and redirect_uri are required'
      });
    }

    const client = clients.get(client_id);
    if (!client) {
      return res.status(400).json({
        error: 'invalid_client',
        error_description: 'Client not found'
      });
    }

    if (!client.redirect_uris.includes(redirect_uri)) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Invalid redirect_uri'
      });
    }

    if (code_challenge_method && code_challenge_method !== 'S256') {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Only S256 code challenge method is supported'
      });
    }

    // For demo purposes, auto-approve the authorization
    // In production, show user consent screen
    const authCode = generateSecureToken();
    const codeData = {
      client_id,
      redirect_uri,
      scope,
      code_challenge,
      code_challenge_method,
      created_at: Date.now(),
      expires_at: Date.now() + (10 * 60 * 1000) // 10 minutes
    };

    authCodes.set(authCode, codeData);

    // Build redirect URL
    const redirectUrl = new URL(redirect_uri);
    redirectUrl.searchParams.set('code', authCode);
    if (state) redirectUrl.searchParams.set('state', state);

    res.redirect(redirectUrl.toString());
  } catch (error) {
    res.status(400).json({
      error: 'invalid_request',
      error_description: error.message
    });
  }
});

// Token endpoint
app.post('/token', (req, res) => {
  try {
    const { grant_type, code, redirect_uri, client_id, code_verifier, refresh_token } = req.body;

    if (grant_type === 'authorization_code') {
      // Authorization code grant
      if (!code || !redirect_uri || !client_id) {
        return res.status(400).json({
          error: 'invalid_request',
          error_description: 'Missing required parameters'
        });
      }

      const codeData = authCodes.get(code);
      if (!codeData) {
        return res.status(400).json({
          error: 'invalid_grant',
          error_description: 'Invalid authorization code'
        });
      }

      if (Date.now() > codeData.expires_at) {
        authCodes.delete(code);
        return res.status(400).json({
          error: 'invalid_grant',
          error_description: 'Authorization code expired'
        });
      }

      if (codeData.client_id !== client_id || codeData.redirect_uri !== redirect_uri) {
        return res.status(400).json({
          error: 'invalid_grant',
          error_description: 'Authorization code mismatch'
        });
      }

      // Validate PKCE if present
      if (codeData.code_challenge) {
        if (!code_verifier) {
          return res.status(400).json({
            error: 'invalid_request',
            error_description: 'code_verifier required for PKCE'
          });
        }
        if (!validatePKCE(code_verifier, codeData.code_challenge)) {
          return res.status(400).json({
            error: 'invalid_grant',
            error_description: 'PKCE validation failed'
          });
        }
      }

      // Generate tokens
      const sessionId = generateSessionId();
      const accessToken = createAccessToken(client_id, sessionId);
      const refreshToken = createRefreshToken(client_id, sessionId);

      // Store token info
      accessTokens.set(accessToken, {
        client_id,
        session_id: sessionId,
        scope: codeData.scope,
        created_at: Date.now()
      });

      // Clean up authorization code
      authCodes.delete(code);

      res.json({
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: 3600,
        refresh_token: refreshToken,
        scope: codeData.scope
      });

    } else if (grant_type === 'refresh_token') {
      // Refresh token grant
      if (!refresh_token) {
        return res.status(400).json({
          error: 'invalid_request',
          error_description: 'refresh_token is required'
        });
      }

      try {
        const decoded = jwt.verify(refresh_token, JWT_SECRET);
        if (decoded.type !== 'refresh_token') {
          throw new Error('Invalid token type');
        }

        const sessionId = decoded.session_id;
        const accessToken = createAccessToken(decoded.client_id, sessionId);
        const newRefreshToken = createRefreshToken(decoded.client_id, sessionId);

        accessTokens.set(accessToken, {
          client_id: decoded.client_id,
          session_id: sessionId,
          scope: 'mcp',
          created_at: Date.now()
        });

        res.json({
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 3600,
          refresh_token: newRefreshToken,
          scope: 'mcp'
        });
      } catch (error) {
        return res.status(400).json({
          error: 'invalid_grant',
          error_description: 'Invalid refresh token'
        });
      }
    } else {
      res.status(400).json({
        error: 'unsupported_grant_type',
        error_description: 'Only authorization_code and refresh_token grants are supported'
      });
    }
  } catch (error) {
    res.status(400).json({
      error: 'invalid_request',
      error_description: error.message
    });
  }
});



// API Key Management Endpoints

// List API keys (for future SaaS UI)
app.get('/api/keys', (req, res) => {
  // In production, add proper authentication for this endpoint
  const keyList = Array.from(apiKeys.entries()).map(([key, data]) => ({
    id: data.id,
    name: data.name,
    key: key.substring(0, 12) + '...',
    created_at: new Date(data.created_at).toISOString(),
    last_used: data.last_used ? new Date(data.last_used).toISOString() : null,
    scopes: data.scopes
  }));

  res.json({ keys: keyList });
});

// Create new API key (for future SaaS UI)
app.post('/api/keys', (req, res) => {
  // In production, add proper authentication and validation
  const { name, user_id = 'default-user', scopes = ['mcp'] } = req.body;

  if (!name) {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: 'API key name is required'
    });
  }

  const keyId = uuidv4();
  const apiKey = `mcp_key_${crypto.randomBytes(16).toString('hex')}`;

  const keyData = {
    id: keyId,
    name,
    user_id,
    created_at: Date.now(),
    last_used: null,
    scopes
  };

  apiKeys.set(apiKey, keyData);

  res.status(201).json({
    id: keyId,
    name,
    api_key: apiKey,
    scopes,
    created_at: new Date(keyData.created_at).toISOString()
  });
});

// Delete API key
app.delete('/api/keys/:keyId', (req, res) => {
  // In production, add proper authentication and authorization
  const { keyId } = req.params;

  let keyToDelete = null;
  for (const [key, data] of apiKeys.entries()) {
    if (data.id === keyId) {
      keyToDelete = key;
      break;
    }
  }

  if (!keyToDelete) {
    return res.status(404).json({
      error: 'key_not_found',
      error_description: 'API key not found'
    });
  }

  apiKeys.delete(keyToDelete);
  res.json({ message: 'API key deleted successfully' });
});




// MCP Authentication middleware that follows MCP specification
function mcpAuthMiddleware(req, res, next) {
  // Skip auth for OPTIONS requests (CORS preflight)
  if (req.method === 'OPTIONS') {
    return next();
  }

  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    // MCP spec: servers MUST respond with HTTP 401 Unauthorized when authorization is required
    return res.status(401).json({
      error: 'unauthorized',
      error_description: 'Authorization required. Include Bearer token in Authorization header.'
    });
  }

  // Check if it's an API key (starts with mcp_key_)
  if (token.startsWith('mcp_key_')) {
    const apiKeyData = apiKeys.get(token);
    if (!apiKeyData) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Invalid API key'
      });
    }

    // Update last used timestamp
    apiKeyData.last_used = Date.now();

    req.user = {
      user_id: apiKeyData.user_id,
      client_id: apiKeyData.id,
      scope: apiKeyData.scopes.join(' '),
      type: 'api_key'
    };
    req.sessionId = `api_key_session_${apiKeyData.id}`;
    return next();
  }

  // Handle OAuth JWT tokens
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.type !== 'access_token') {
      throw new Error('Invalid token type');
    }

    const tokenData = accessTokens.get(token);
    if (!tokenData) {
      throw new Error('Token not found');
    }

    req.user = decoded;
    req.sessionId = decoded.session_id;
    next();
  } catch (error) {
    return res.status(401).json({
      error: 'invalid_token',
      error_description: 'Invalid or expired access token'
    });
  }
}




// Handle POST requests for client-to-server communication
app.post('/mcp', mcpAuthMiddleware, async (req, res) => {
  try {
    // Check for existing session ID
    const sessionId = req.headers['mcp-session-id'];
    let transport;

    console.log(`🔍 DEBUG: Received request body:`, JSON.stringify(req.body));
    console.log(`🔍 DEBUG: isInitializeRequest result:`, isInitializeRequest(req.body));

    if (!sessionId) {
      // Initialize new session for first request
      console.log(`🆕 Creating new transport (no existing session)`);
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => generateSessionId(),
        onsessioninitialized: (newSessionId) => {
          console.log(`✅ Session initialized: ${newSessionId}`);
          transports.set(newSessionId, transport);
          const session = {
            id: newSessionId,
            created_at: Date.now(),
            expires_at: Date.now() + SESSION_EXPIRY,
            user_id: req.user?.client_id,
            last_activity: Date.now()
          };
          sessions.set(newSessionId, session);
        },
        enableDnsRebindingProtection: true,
        allowedHosts: process.env.ALLOWED_HOSTS ? process.env.ALLOWED_HOSTS.split(',') : ['127.0.0.1', 'localhost', 'localhost:3000', 'localhost:3002'],
      });

      const mcpServer = createMcpServer("api2mcp-http", "1.0.0");
      await mcpServer.connect(transport);
    } else if (transports.has(sessionId)) {
      // Reuse existing transport
      transport = transports.get(sessionId);
      console.log(`🔄 Reusing transport for session: ${sessionId}`);
    } else {
      console.log(`❌ Invalid request: sessionId=${sessionId}, method=${req.body?.method}`);
      return res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Bad Request: No valid session ID provided for non-initialize request',
        },
        id: req.body?.id || null,
      });
    }

    // Handle the request through the transport
    await transport.handleRequest(req, res, req.body);

  } catch (error) {
    console.error('Error handling MCP request:', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error',
        },
        id: req.body?.id || null,
      });
    }
  }
});

// Handle GET requests for server-to-client notifications via SSE
app.get('/mcp', mcpAuthMiddleware, async (req, res) => {
  const sessionId = req.headers['mcp-session-id'];
  if (!sessionId || !transports.has(sessionId)) {
    return res.status(400).json({
      error: 'session_not_found',
      error_description: 'Invalid or missing session ID'
    });
  }

  const transport = transports.get(sessionId);
  await transport.handleRequest(req, res);
});

// Handle DELETE requests for session termination  
app.delete('/mcp', mcpAuthMiddleware, async (req, res) => {
  const sessionId = req.headers['mcp-session-id'];
  if (!sessionId || !transports.has(sessionId)) {
    return res.status(404).json({
      error: 'session_not_found',
      error_description: 'Session not found'
    });
  }

  const transport = transports.get(sessionId);

  // Close the transport (this will trigger cleanup)
  transport.close();

  res.status(200).json({ message: 'Session terminated' });
});

async function main() {
  try {
    // Start the Express server
    app.listen(PORT, () => {
      console.log(`🚀 MCP Authorization Server running on http://localhost:${PORT}`);
      console.log(`📋 OAuth 2.0 Metadata: http://localhost:${PORT}/.well-known/oauth-authorization-server`);
      console.log(`🔐 Register clients at: http://localhost:${PORT}/register`);
      console.log(`⚡ MCP endpoint: http://localhost:${PORT}/mcp`);
      console.log(`🔑 Demo API keys: mcp_key_demo_12345, mcp_key_claude_desktop`);
      console.log("✅ MCP Server with session management ready");
    });

  } catch (error) {
    console.error("❌ Fatal error in main():", error);
    process.exit(1);
  }
}

main();