// Shared configuration for both transport types
import crypto from "crypto";
import dotenv from "dotenv";

dotenv.config();

export const config = {
  // Server configuration
  PORT: process.env.PORT || 3000,
  JWT_SECRET: process.env.JWT_SECRET || crypto.randomBytes(64).toString('hex'),
  SESSION_EXPIRY: 24 * 60 * 60 * 1000, // 24 hours

  // MCP Server info
  SERVER_NAME: "api2mcp",
  SERVER_VERSION: "1.0.0",

  // Security configuration
  RATE_LIMIT: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // requests per window
  },

  // OAuth configuration
  OAUTH: {
    scopes_supported: ["mcp"],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_basic"]
  }
};