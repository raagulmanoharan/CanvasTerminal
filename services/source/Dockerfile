# syntax=docker/dockerfile:1.7
FROM node:24.22.1-bookworm-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c
WORKDIR /app
COPY packages/contracts/package.json /app/packages/contracts/package.json
COPY packages/contracts/src /app/packages/contracts/src
COPY packages/source-runtime/package.json packages/source-runtime/index.js packages/source-runtime/index.d.ts /app/packages/source-runtime/
COPY services/source/package.json services/source/package-lock.json services/source/.npmrc /app/services/source/
WORKDIR /app/services/source
RUN --mount=type=secret,id=npm_ca,required=false \
    if [ -f /run/secrets/npm_ca ]; then NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca npm ci --ignore-scripts --no-audit --no-fund; else npm ci --ignore-scripts --no-audit --no-fund; fi
COPY services/source/src /app/services/source/src
RUN mkdir -p /data/cas /data/projection && chown -R node:node /app /data
USER 1000:1000
EXPOSE 8080
CMD ["node", "src/main.js"]
