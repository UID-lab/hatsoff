#!/usr/bin/env bash
# Single-command bootstrap and launcher for HATSOFF on macOS (also works on Linux if Docker is installed).
# - If Docker is missing on macOS: installs Homebrew (if needed), Colima, Docker CLI, Compose, and Buildx, then starts Colima.
# - Creates .env from .env.example if missing.
# - Downloads missing media assets into server/public/media.
# - Builds and starts PostgreSQL (auto-seeded), the React+Express app, and Caddy reverse proxy.
#
# Usage: bash scripts/start.sh [--fetch-media]
set -euo pipefail

cd "$(dirname "$0")/.."

FORCE_MEDIA=0
for arg in "$@"; do
  case "$arg" in
    --fetch-media) FORCE_MEDIA=1 ;;
    -h|--help)
      echo "Usage: bash scripts/start.sh [--fetch-media]"
      exit 0
      ;;
  esac
done

log()  { printf '[hatsoff] %s\n' "$*"; }
warn() { printf '[hatsoff] WARNING: %s\n' "$*" >&2; }
die()  { printf '[hatsoff] ERROR: %s\n' "$*" >&2; exit 1; }

load_brew_env() {
  if command -v brew >/dev/null 2>&1; then
    eval "$(brew shellenv)"
  elif [ -x /opt/homebrew/bin/brew ]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
  elif [ -x /usr/local/bin/brew ]; then
    eval "$(/usr/local/bin/brew shellenv)"
  fi
}

ensure_brew() {
  load_brew_env
  if ! command -v brew >/dev/null 2>&1; then
    log "Homebrew not found. Installing Homebrew..."
    NONINTERACTIVE=1 /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    load_brew_env
    command -v brew >/dev/null 2>&1 || die "Homebrew installed, but 'brew' is still not on PATH."
  fi
}

link_docker_cli_plugins() {
  local brew_prefix
  brew_prefix="$(brew --prefix)"
  mkdir -p "$HOME/.docker/cli-plugins"

  local plugin candidate
  for plugin in docker-compose docker-buildx; do
    for candidate in \
      "$brew_prefix/lib/docker/cli-plugins/$plugin" \
      "$brew_prefix/opt/$plugin/bin/$plugin" \
      "$brew_prefix/bin/$plugin"
    do
      if [ -x "$candidate" ]; then
        ln -sfn "$candidate" "$HOME/.docker/cli-plugins/$plugin"
        break
      fi
    done
  done
}

start_colima() {
  if ! colima status >/dev/null 2>&1; then
    log "Starting Colima container runtime (2 CPU, 4 GiB RAM, 20 GiB disk)..."
    colima start --cpu 2 --memory 4 --disk 20
  fi
  docker context use colima >/dev/null 2>&1 || true
}

wait_for_docker() {
  local attempts="${1:-30}"
  local i
  for i in $(seq 1 "$attempts"); do
    if docker info >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}

ensure_docker() {
  local os
  os="$(uname -s)"

  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    log "Docker daemon is already running."
  elif [ "$os" = "Darwin" ]; then
    if command -v colima >/dev/null 2>&1; then
      log "Docker daemon is not running; starting existing Colima runtime..."
      start_colima
    elif [ -d "/Applications/Docker.app" ] && command -v docker >/dev/null 2>&1; then
      log "Docker Desktop is installed but not running; starting Docker Desktop..."
      open -a Docker
      wait_for_docker 45 || die "Docker Desktop did not become ready in time. Please check Docker Desktop and re-run."
    else
      log "Docker for Mac not found. Installing Colima + Docker CLI + Compose via Homebrew..."
      ensure_brew
      brew install colima docker docker-compose docker-buildx
      link_docker_cli_plugins
      start_colima
    fi
  else
    die "Docker is not running or not installed. Install Docker Engine + Compose plugin and start the daemon, then re-run."
  fi

  wait_for_docker 15 || die "Docker daemon is still unreachable after startup."

  # Ensure `docker compose` plugin is available (common Homebrew/Colima setup step).
  if [ "$os" = "Darwin" ] && command -v brew >/dev/null 2>&1; then
    link_docker_cli_plugins
  fi

  if ! docker compose version >/dev/null 2>&1; then
    if [ "$os" = "Darwin" ]; then
      log "Docker Compose plugin not wired; installing/linking via Homebrew..."
      ensure_brew
      brew install docker-compose docker-buildx
      link_docker_cli_plugins
    fi
  fi

  docker compose version >/dev/null 2>&1 || die "'docker compose' is not available. Please install the Docker Compose v2 plugin."
}

read_env_value() {
  local key="$1"
  local default_val="${2:-}"
  local val
  val="$(grep -E "^${key}=" .env 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d '\r' | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")"
  if [ -n "$val" ]; then
    printf '%s' "$val"
  else
    printf '%s' "$default_val"
  fi
}

generate_jwt_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    LC_ALL=C tr -dc 'a-f0-9' </dev/urandom | head -c 64
  fi
}

ensure_env() {
  if [ ! -f .env ]; then
    log "Creating .env from .env.example..."
    cp .env.example .env
  fi

  local jwt_secret
  jwt_secret="$(read_env_value JWT_SECRET "")"
  if [ -z "$jwt_secret" ]; then
    log "Generating JWT_SECRET in .env for the Admin Portal and Chat Assistant..."
    jwt_secret="$(generate_jwt_secret)"
    if grep -q '^JWT_SECRET=' .env; then
      # Portable in-place replace for both macOS (BSD sed) and GNU sed
      local tmp_env
      tmp_env="$(mktemp)"
      sed "s|^JWT_SECRET=.*|JWT_SECRET=${jwt_secret}|" .env > "$tmp_env"
      mv "$tmp_env" .env
    else
      printf '\nJWT_SECRET=%s\n' "$jwt_secret" >> .env
    fi
  fi
}

ensure_media() {
  mkdir -p server/public/media
  local needs_fetch="$FORCE_MEDIA"
  if [ ! -s "server/public/media/images/logo.jpg" ] || \
     [ ! -s "server/public/media/pdf/brochure_hatsoff.pdf" ] || \
     [ ! -s "server/public/media/video/tv-documentary.gif" ]; then
    needs_fetch=1
  fi

  if [ "$needs_fetch" -eq 1 ]; then
    log "Downloading missing media assets into server/public/media..."
    if ! bash scripts/fetch-media.sh; then
      warn "Some media downloads failed; continuing startup (you can retry later with: bash scripts/fetch-media.sh)."
    fi
  else
    log "Media assets already present in server/public/media."
  fi
}

wait_for_app() {
  local http_port="$1"
  local site_domain="$2"
  local url="http://127.0.0.1:${http_port}/api/health"
  local i

  log "Waiting for application health check through Caddy (${url})..."
  for i in $(seq 1 45); do
    if [ -n "$site_domain" ] && [ "${site_domain#:}" = "$site_domain" ]; then
      if docker compose exec -T app wget -qO- http://127.0.0.1:4000/api/health >/dev/null 2>&1; then
        return 0
      fi
    else
      if curl -fsS "$url" >/dev/null 2>&1; then
        return 0
      fi
    fi
    sleep 2
  done
  return 1
}

main() {
  ensure_docker
  ensure_env
  ensure_media

  log "Building and starting PostgreSQL, HATSOFF app (React + Express), and Caddy..."
  docker compose up -d --build

  local http_port site_domain
  http_port="$(read_env_value HTTP_PORT 80)"
  site_domain="$(read_env_value SITE_DOMAIN "")"

  if wait_for_app "$http_port" "$site_domain"; then
    log "HATSOFF stack is healthy and running!"
  else
    warn "Health check timed out. Check logs with: docker compose logs -f"
  fi

  local base_url
  if [ -n "$site_domain" ] && [ "${site_domain#:}" = "$site_domain" ]; then
    base_url="https://${site_domain}"
  elif [ "$http_port" = "80" ]; then
    base_url="http://localhost"
  else
    base_url="http://localhost:${http_port}"
  fi
  log "Site URL:  ${base_url}"
  log "Admin UI:  ${base_url}/admin"
  log "API Docs:  ${base_url}/api/docs"
  log "Health:    ${base_url}/api/health"
  log "Logs:      docker compose logs -f"
  log "Stop:      docker compose down"
}

main
