FROM node:24.22.1-bookworm@sha256:d862bb5d082c5ae0210ac07e8c0344cb8cf7bef6d78e9b8c50c179da923108ea
LABEL org.canvas-ide.proof="ARCH-01"
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ pkg-config libsecret-1-dev libx11-dev libxkbfile-dev && rm -rf /var/lib/apt/lists/*
ENV npm_config_cache=/tmp/canvas-npm-cache
ENV NODE_OPTIONS=--max-old-space-size=8192
ENV PUPPETEER_SKIP_DOWNLOAD=true
WORKDIR /opt/canvas/theia
COPY apps/theia/package.json apps/theia/package-lock.json ./
RUN npm ci --strict-ssl=true --no-audit --no-fund
RUN npm run rebuild && npm run build
COPY proofs/workspace-routing /opt/canvas/proof
RUN python3 /opt/canvas/proof/fetch-extensions.py /opt/canvas/plugins && cp -R /opt/canvas/proof/proof-extension /opt/canvas/plugins/canvas-ide.workspace-routing-proof && chmod -R a+rX /opt/canvas && mkdir -p /workspace/repo && chown -R node:node /workspace /home/node
USER node
ENV HOME=/home/node
EXPOSE 3001 3000
ENTRYPOINT ["node", "/opt/canvas/proof/entrypoint.mjs"]
