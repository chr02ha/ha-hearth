default:
    @just --list

# fresh anonymous volumes, so node_modules always matches the image's lockfile
up *args:
    docker compose --env-file .env.docker -f docker-compose.dev.yml up --build --renew-anon-volumes {{args}}

backup-hearth:
    @mkdir -p data/backups
    @cp data/hearth.yaml "data/backups/hearth-$(date +%Y%m%d-%H%M%S).yaml"
    @echo "Backed up Hearth configuration to data/backups/"

translations-check *args:
    node scripts/check-translations.mjs {{args}}

translations-missing *args:
    node scripts/translations-missing.mjs {{args}}

translations-apply *args:
    node scripts/translations-apply.mjs {{args}}

hooks:
    git config core.hooksPath .githooks
    @echo "Git hooks now run from .githooks/"
