FROM golang:1.24-alpine AS build
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/vilacraft .

FROM alpine:3.22
RUN apk add --no-cache ca-certificates && adduser -D -H -u 10001 vilacraft
WORKDIR /app
COPY --from=build /out/vilacraft /usr/local/bin/vilacraft
COPY frontend/ ./frontend/
# Refresh the service worker automatically whenever any public frontend file changes.
RUN version="$(find frontend -type f | sort | xargs sha256sum | sha256sum | cut -c1-24)" && \
    sed -i "s/__BUILD_ID__/$version/g" frontend/index.html && \
    find frontend -type f -name '*.js' -exec sed -i "s/__BUILD_ID__/$version/g" {} +
USER vilacraft
ENV PORT=80 FRONTEND_DIR=/app/frontend
EXPOSE 80
ENTRYPOINT ["/usr/local/bin/vilacraft"]
