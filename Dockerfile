FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

# All that it needs is in the build.
FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/build build
# Pages and uploads are kept in /data, so mount something there that lasts.
ENV NODE_ENV=production DATA_DIR=/data BODY_SIZE_LIMIT=51M SHUTDOWN_TIMEOUT=2
CMD ["node", "build"]
