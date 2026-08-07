# ── Stage 1: Install dependencies ──────────────
FROM node:22-alpine AS deps

WORKDIR /app

# Copy only package files first (better layer caching)
COPY package.json package-lock.json* ./

# Install production-only dependencies
# --no-fund and --no-audit suppress advisory output; suppress npm version warnings
RUN npm config set update-notifier false \
 && npm ci --omit=dev --no-fund --no-audit

# ── Stage 2: Production image ──────────────────
FROM node:22-alpine

WORKDIR /app

# Add non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

# Install wget for health check (not included in Alpine by default)
RUN apk add --no-cache wget

# Copy dependencies from build stage
COPY --from=deps /app/node_modules ./node_modules

# Copy application source
COPY . .

# Set ownership
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Expose port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:5000/ || exit 1

# Start server (NODE_ENV is passed at runtime via --env-file or -e)
CMD ["node", "server.js"]
