FROM node:24-bookworm-slim AS frontend
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/tsconfig.json ./
COPY web/src ./src
COPY web/assets/visitor-boundary.json ./assets/visitor-boundary.json
RUN npm run typecheck && npm run build

FROM rust:bookworm AS backend
WORKDIR /build
COPY Cargo.toml Cargo.lock ./
COPY src ./src
COPY data ./data
COPY web/index.html ./web/index.html
COPY web/assets ./web/assets
RUN cargo build --locked --release

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=backend /build/target/release/joulutori-flow /app/joulutori-flow
COPY --from=frontend /build/web/dist /app/web/dist
ENV WEB_DIST=/app/web/dist BIND_ADDR=0.0.0.0 PORT=7878
USER 65534:65534
EXPOSE 7878
CMD ["/app/joulutori-flow"]
