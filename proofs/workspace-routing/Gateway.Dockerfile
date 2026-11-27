FROM node:24.22.1-bookworm-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c
LABEL org.canvas-ide.proof="ARCH-01"
COPY --chmod=0444 gateway.mjs /opt/canvas/gateway.mjs
RUN chmod 0755 /opt /opt/canvas
USER node
EXPOSE 4311
ENTRYPOINT ["node", "/opt/canvas/gateway.mjs"]
