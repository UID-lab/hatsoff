# Production image: builds the React app, then runs Express which serves
# the website, the JSON API and /media on one port.
#
#   docker build -t hatsoff-web .
#   docker run -p 4000:4000 --env-file server/.env \
#     -v "$PWD/server/public/media:/app/server/public/media" hatsoff-web
#
# The media folder must be writable by user id 1000 (the admin portal saves uploads there):
#   sudo chown -R 1000:1000 server/public/media

# ---- 1. build the client ----
FROM node:22-alpine AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- 2. server runtime ----
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server/src ./src
COPY db /app/db
COPY --from=client /app/client/dist /app/client/dist
# Media files are large; mount them as a volume (see above) or bake them in with:
# COPY server/public/media ./public/media
RUN mkdir -p public/media && chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:${PORT:-4000}/api/health || exit 1
CMD ["node", "src/index.js"]
