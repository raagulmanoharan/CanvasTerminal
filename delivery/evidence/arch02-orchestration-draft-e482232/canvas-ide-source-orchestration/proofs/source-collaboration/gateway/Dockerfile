FROM node:24.22.1-bookworm-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c
LABEL org.canvas-ide.proof="ARCH-02"
WORKDIR /opt/canvas/packages/source-runtime
COPY packages/contracts /opt/canvas/packages/contracts
COPY packages/source-runtime/package.json packages/source-runtime/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund --strict-ssl=true
COPY packages/source-runtime/index.js ./
COPY --chmod=0444 proofs/source-collaboration/gateway/gateway.mjs /opt/canvas/proofs/source-collaboration/gateway/gateway.mjs
RUN chmod -R a+rX /opt/canvas
USER node
EXPOSE 4312
ENTRYPOINT ["node", "/opt/canvas/proofs/source-collaboration/gateway/gateway.mjs"]
