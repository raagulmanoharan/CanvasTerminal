FROM node:24.22.1-bookworm@sha256:d862bb5d082c5ae0210ac07e8c0344cb8cf7bef6d78e9b8c50c179da923108ea
LABEL org.canvas-ide.proof="ARCH-01"
ENV npm_config_cache=/tmp/canvas-npm-cache
ENV npm_config_nodedir=/usr/local
ENV NODE_OPTIONS=--max-old-space-size=8192
ENV PUPPETEER_SKIP_DOWNLOAD=true
WORKDIR /opt/canvas
# The Dockerfile-specific allowlist contains only these app and proof sources.
COPY . /opt/canvas
# Keep dependency expansion/build/fetch in one layer: VFS copies full layers.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ pkg-config libsecret-1-dev libx11-dev libxkbfile-dev \
    && ln -s apps/theia /opt/canvas/theia \
    && ln -s proofs/workspace-routing /opt/canvas/proof \
    && cd /opt/canvas/apps/theia \
    && npm ci --strict-ssl=true --no-audit --no-fund \
    && npm run rebuild \
    && npm run build \
    && python3 /opt/canvas/proof/fetch-extensions.py /opt/canvas/plugins \
    && cp -R /opt/canvas/proof/proof-extension /opt/canvas/plugins/canvas-ide.workspace-routing-proof \
    && cp -R /opt/canvas/proofs/source-collaboration/adapter/proof-extension /opt/canvas/plugins/canvas-ide.source-collaboration-proof \
    && chmod -R a+rX /opt/canvas \
    && mkdir -p /workspace/repo \
    && chown -R node:node /workspace /home/node \
    && rm -rf /var/lib/apt/lists/* /tmp/canvas-npm-cache
WORKDIR /opt/canvas/apps/theia
USER node
ENV HOME=/home/node
EXPOSE 3001 3000
ENTRYPOINT ["node", "/opt/canvas/theia/source-entrypoint.mjs"]
