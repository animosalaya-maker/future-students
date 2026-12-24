# --- stage 1: the app (parents, students, teachers) built for the browser -> served at /app
FROM debian:bookworm-slim AS webapp
RUN apt-get update && apt-get install -y --no-install-recommends git curl unzip xz-utils ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ARG FLUTTER_VERSION=3.50.4
RUN git clone --depth 1 -b ${FLUTTER_VERSION} https://github.com/flutter/flutter.git /opt/flutter
ENV PATH=/opt/flutter/bin:$PATH FLUTTER_SUPPRESS_ANALYTICS=true
RUN flutter config --no-analytics && flutter precache --web
WORKDIR /src
COPY mobile/pubspec.yaml mobile/pubspec.lock ./
RUN flutter pub get
COPY mobile/ ./
# build.json changes with every build: open apps see it and reload to the new version
RUN flutter build web --release --base-href /app/ --no-web-resources-cdn \
  && echo "{\"id\":\"$(date -u +%Y%m%d%H%M%S)\"}" > build/web/build.json

# --- stage 2: API + dashboard + the built app
FROM node:22-alpine
WORKDIR /app/backend
ENV NODE_ENV=production
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY backend/ ./
COPY dashboard/ /app/dashboard/
COPY --from=webapp /src/build/web /app/webapp/
ENV WEB_APP_DIR=/app/webapp
RUN mkdir -p /data/storage && chown -R node:node /data
USER node
ENV STORAGE_DIR=/data/storage PORT=4000
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:4000/health || exit 1
CMD ["node", "scripts/start.js"]
