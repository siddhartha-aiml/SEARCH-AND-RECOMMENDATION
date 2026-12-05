# Builds the browser UI, then serves it with the uv-managed Python app.
FROM node:22-bookworm-slim AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json ./
COPY public ./public
COPY src ./src
COPY docs ./docs
RUN npm run build

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/app/.venv/bin:$PATH"
COPY pyproject.toml uv.lock README.md ./
COPY mini_netflix ./mini_netflix
RUN uv sync --frozen --no-dev
COPY --from=web /src/dist ./dist
EXPOSE 8000
CMD ["mini-netflix", "--host", "0.0.0.0", "--port", "8000"]
