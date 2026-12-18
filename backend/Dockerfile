# Build context is the repository root, so the image can include database/migrations and database/queries.
FROM node:22-alpine AS build
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
# The server runs as "node", so that user must own the files: copied files keep
# the permissions they had on the computer that built the image.
COPY --chown=node:node --from=build /app/backend/node_modules ./node_modules
COPY --chown=node:node --from=build /app/backend/dist ./dist
COPY --chown=node:node --from=build /app/backend/package.json ./
COPY --chown=node:node database/migrations /app/database/migrations
COPY --chown=node:node database/queries /app/database/queries
USER node
EXPOSE 4000
# Apply pending migrations, then start the API.
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/server.js"]
