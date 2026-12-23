# syntax=docker/dockerfile:1

# TransMi in a container. It keeps shared trips, trip alerts and the push keys in
# /data, and follows trips in memory: run a single one, with that folder in a volume.
#
#   docker build -t transmi --build-arg NEXT_PUBLIC_MAPBOX_TOKEN=pk.… .
#   docker run -d -p 3000:3000 --env-file .env -v transmi-data:/data transmi

FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY . .
# These two end up in the pages the browser downloads, so they're chosen here and not when it starts
ARG NEXT_PUBLIC_MAPBOX_TOKEN
ARG NEXT_PUBLIC_MAP_PROVIDER
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 DATA_DIR=/data
# The link: an .env with an empty DATA_DIR means the default folder, and it has to be this one too
RUN mkdir /data && chown node:node /data && ln -s /data .data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO /dev/null http://127.0.0.1:3000/manifest.json || exit 1
CMD ["node", "server.js"]
