FROM node:22-alpine
WORKDIR /app/backend
ENV NODE_ENV=production
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY backend/ ./
COPY dashboard/ /app/dashboard/
# the browser app is built beforehand (deploy/build-webapp.sh), never on the server
COPY webapp/ /app/webapp/
ENV WEB_APP_DIR=/app/webapp
RUN mkdir -p /data/storage && chown -R node:node /data
USER node
ENV STORAGE_DIR=/data/storage PORT=4000
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:4000/health || exit 1
CMD ["node", "scripts/start.js"]
