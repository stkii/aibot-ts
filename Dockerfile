FROM node:24-bookworm-slim

# Same version as "packageManager" in package.json
RUN npm install --global pnpm@12.25.1

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# devDependencies are needed too: the bot runs the TypeScript sources with tsx
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts

# Writable by the unprivileged user for the SQLite database and log files
RUN mkdir data logs && chown node:node data logs

USER node

# Run node directly (not through pnpm) so SIGTERM reaches the bot and it shuts down cleanly
CMD ["node", "--import", "tsx", "src/main.ts"]
