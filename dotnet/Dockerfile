FROM node:24-bookworm-slim AS frontend
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/tsconfig.json ./
COPY web/src ./src
COPY web/assets/*.json ./assets/
RUN npm run typecheck && npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /build
COPY dotnet/JoulutoriFlow.csproj dotnet/packages.lock.json ./dotnet/
RUN dotnet restore dotnet/JoulutoriFlow.csproj --locked-mode
COPY dotnet ./dotnet
COPY data ./data
COPY web/index.html ./web/index.html
COPY web/assets ./web/assets
RUN dotnet publish dotnet/JoulutoriFlow.csproj -c Release --no-restore -o /publish

FROM nginx:1.30.9-alpine AS comparison
COPY infra/nginx-compare.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend /build/web/dist /usr/share/nginx/html/assets/
COPY web/assets/joulutori-2026.webp /usr/share/nginx/html/assets/
COPY web/index.html /usr/share/nginx/html/index.html
RUN sed -i 's|<head>|<head><meta name="joulutori-compare" content="enabled">|' /usr/share/nginx/html/index.html

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS dotnet
WORKDIR /app
COPY --from=build /publish ./
COPY --from=frontend /build/web/dist /app/web/dist
ENV WEB_DIST=/app/web/dist BIND_ADDR=0.0.0.0 PORT=7879
USER $APP_UID
EXPOSE 7879
ENTRYPOINT ["dotnet", "JoulutoriFlow.dll"]
