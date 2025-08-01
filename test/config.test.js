// Tests for configuration
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { config } from '../src/config.js';

describe('Configuration', () => {
  it('should export config object', () => {
    assert(typeof config === 'object');
  });

  it('should have required properties', () => {
    assert(typeof config.PORT === 'number');
    assert(typeof config.JWT_SECRET === 'string');
    assert(typeof config.SESSION_EXPIRY === 'number');
    assert(typeof config.SERVER_NAME === 'string');
    assert(typeof config.SERVER_VERSION === 'string');
  });

  it('should have rate limit configuration', () => {
    assert(typeof config.RATE_LIMIT === 'object');
    assert(typeof config.RATE_LIMIT.windowMs === 'number');
    assert(typeof config.RATE_LIMIT.max === 'number');
  });

  it('should have OAuth configuration', () => {
    assert(typeof config.OAUTH === 'object');
    assert(Array.isArray(config.OAUTH.scopes_supported));
    assert(config.OAUTH.scopes_supported.includes('mcp'));
  });

  it('should have secure defaults', () => {
    assert(config.JWT_SECRET.length >= 32, 'JWT secret should be sufficiently long');
    assert(config.SESSION_EXPIRY > 0, 'Session expiry should be positive');
    assert(config.RATE_LIMIT.max > 0, 'Rate limit should be positive');
  });
});