FROM node:22-slim

WORKDIR /app

# Install openssl for Prisma
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Copy package files and prisma schema
COPY backend/package*.json ./
COPY backend/prisma ./prisma/

# Install dependencies and generate Prisma client
RUN npm install
RUN npx prisma generate

# Copy source code, config, and public assets
COPY backend/tsconfig.json ./
COPY backend/src ./src
COPY backend/public ./public

# Compile TypeScript
RUN npm run build

EXPOSE 3000

ENV PORT=3000
ENV NODE_ENV=production
ENV SWIGGY_MCP_MODE=mock

CMD ["node", "dist/server.js"]
