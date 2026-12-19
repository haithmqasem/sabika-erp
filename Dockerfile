ARG BASE_IMAGE=node:22-bookworm-slim

# ───── 1) تثبيت الحزم ─────
FROM ${BASE_IMAGE} AS deps
# Prisma يحتاج مكتبة OpenSSL؛ تُثبَّت فقط إن لم تكن موجودة في الصورة الأساسية
RUN (ls /usr/lib/*-linux-gnu/libssl.so.3 >/dev/null 2>&1 && command -v curl >/dev/null) || \
    (apt-get update && apt-get install -y --no-install-recommends openssl curl ca-certificates && rm -rf /var/lib/apt/lists/*)
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

# ───── 2) البناء ─────
FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && node -p "require('prisma/package.json').version" > /prisma-version

# ───── 3) صورة التشغيل ─────
FROM ${BASE_IMAGE} AS runner
RUN (ls /usr/lib/*-linux-gnu/libssl.so.3 >/dev/null 2>&1 && command -v curl >/dev/null) || \
    (apt-get update && apt-get install -y --no-install-recommends openssl curl ca-certificates && rm -rf /var/lib/apt/lists/*)
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder /prisma-version /tmp/prisma-version
# أداة Prisma لتطبيق تحديثات قاعدة البيانات أثناء النشر
RUN npm install -g "prisma@$(cat /tmp/prisma-version)" && npm cache clean --force
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/bcryptjs ./node_modules/bcryptjs
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
