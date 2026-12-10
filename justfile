# Host sharehtml at share.trifold.app with Alchemy.
# Run `just` to list recipes. Nothing here touches Cloudflare except `plan`, `deploy` and `destroy`.

set shell := ["bash", "-euo", "pipefail", "-c"]

profile := env("ALCHEMY_PROFILE", "trifold")
stage := env("ALCHEMY_STAGE", "prod")
alchemy := "npx alchemy"

default:
    @just --list

# Install the worker workspace and the infra package.
setup:
    pnpm install --frozen-lockfile
    cd infra && npm install --no-audit --no-fund

# Create infra/.env with a generated viewer secret. Fill in ALLOWED_EMAILS and ACCESS_TEAM by hand.
env:
    #!/usr/bin/env bash
    set -euo pipefail
    f=infra/.env
    if [ -e "$f" ]; then echo "$f exists, leaving it alone"; exit 0; fi
    umask 077
    {
      echo "# Comma-separated emails Cloudflare Access lets in."
      echo "ALLOWED_EMAILS="
      echo "# Zero Trust team name: the part before .cloudflareaccess.com."
      echo "ACCESS_TEAM="
      echo "VIEWER_CAPABILITY_SECRET=$(openssl rand -hex 32)"
    } > "$f"
    echo "wrote $f, now set ALLOWED_EMAILS and ACCESS_TEAM"

# Build the worker with its own Vite config (production env). Output: apps/worker/dist.
build:
    cd apps/worker && CLOUDFLARE_ENV=production pnpm exec vite build

# Typecheck the worker and the stack.
check:
    pnpm typecheck
    cd infra && npm run typecheck

# Run the worker tests.
test:
    pnpm test

# Dry run: show what deploy would change. Changes nothing.
plan: build
    cd infra && {{alchemy}} plan --profile {{profile}} --stage {{stage}}

# Create or update the R2 bucket, Access application and Worker at share.trifold.app.
deploy: build
    cd infra && {{alchemy}} deploy --profile {{profile}} --stage {{stage}}

# Tail the deployed worker's logs.
logs:
    cd infra && {{alchemy}} logs --tail --profile {{profile}} --stage {{stage}}

# Delete everything deploy created (the R2 bucket keeps its documents unless emptied first).
destroy:
    cd infra && {{alchemy}} destroy --profile {{profile}} --stage {{stage}}

# Point the sharehtml CLI at the deployed worker.
cli-config:
    pnpm sharehtml config set-url https://share.trifold.app
