FROM golang:1.24-alpine AS build
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/vilacraft .

FROM node:22-alpine AS frontend-build
WORKDIR /src
COPY frontend/ ./frontend/
COPY scripts/build-frontend.mjs ./scripts/build-frontend.mjs
RUN node scripts/build-frontend.mjs frontend /out/frontend

FROM alpine:3.22
RUN apk add --no-cache ca-certificates && adduser -D -H -u 10001 vilacraft
WORKDIR /app
COPY --from=build /out/vilacraft /usr/local/bin/vilacraft
COPY --from=frontend-build /out/frontend/ ./frontend/
USER vilacraft
ENV PORT=80 FRONTEND_DIR=/app/frontend
EXPOSE 80
ENTRYPOINT ["/usr/local/bin/vilacraft"]
