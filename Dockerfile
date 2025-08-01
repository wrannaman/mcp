FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY src/ ./src/

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001

# Change ownership
RUN chown -R nextjs:nodejs /app
USER nextjs

# Build argument to determine mode
ARG MODE=http

# Conditionally expose port (only for HTTP mode)
EXPOSE 3000

# Health check (only makes sense for HTTP mode)
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD if [ "$MODE" = "http" ]; then curl -f http://localhost:3000/.well-known/oauth-authorization-server || exit 1; else exit 0; fi

# Start appropriate server based on mode
CMD sh -c 'if [ "$MODE" = "stdio" ]; then exec node src/stdio.js; else exec node src/index.js; fi'