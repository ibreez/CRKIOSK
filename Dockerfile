FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json bun.lock* ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src ./src
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=builder /app/tsconfig.json ./tsconfig.json

RUN mkdir -p /app/storage && chown -R node:node /app
USER node

EXPOSE 3000
CMD ["npx", "tsx", "server.ts"]
