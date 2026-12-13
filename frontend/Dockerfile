# Requires `output: "standalone"` in next.config.js/ts
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* values are inlined into the JS at build time, so changing
# one means rebuilding the image. Empty branding args use the defaults.
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ARG NEXT_PUBLIC_ACCENT_COLOR=
ARG NEXT_PUBLIC_INSTITUTION_NAME=
ARG NEXT_PUBLIC_INSTITUTION_LOGO_URL=
ARG NEXT_PUBLIC_ANALYTICS_URL=
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_ACCENT_COLOR=$NEXT_PUBLIC_ACCENT_COLOR \
    NEXT_PUBLIC_INSTITUTION_NAME=$NEXT_PUBLIC_INSTITUTION_NAME \
    NEXT_PUBLIC_INSTITUTION_LOGO_URL=$NEXT_PUBLIC_INSTITUTION_LOGO_URL \
    NEXT_PUBLIC_ANALYTICS_URL=$NEXT_PUBLIC_ANALYTICS_URL
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
