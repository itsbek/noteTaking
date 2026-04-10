#!/bin/bash
set -e

# Load env vars for vault path
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"
if [ -f "$ENV_FILE" ]; then
  # shellcheck source=/dev/null
  set -a; source "$ENV_FILE"; set +a
fi

VAULT_PATH="${OBSIDIAN_VAULT_PATH:-$HOME/obsidian-vault}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/obsidian}"
TIMESTAMP=$(date +%Y-%m-%d_%H-%M-%S)
BACKUP_FILE="$BACKUP_DIR/obsidian-vault-$TIMESTAMP.tar.gz"

echo "🗄  Backing up Obsidian vault..."
echo "   Source : $VAULT_PATH"
echo "   Destination: $BACKUP_FILE"

mkdir -p "$BACKUP_DIR"

if [ ! -d "$VAULT_PATH" ]; then
  echo "❌ Vault path not found: $VAULT_PATH"
  exit 1
fi

tar -czf "$BACKUP_FILE" -C "$(dirname "$VAULT_PATH")" "$(basename "$VAULT_PATH")"

SIZE=$(du -sh "$BACKUP_FILE" | cut -f1)
echo "✅ Backup complete: $BACKUP_FILE ($SIZE)"

# Retain only the last 7 backups
echo "🧹 Cleaning up old backups (keeping last 7)..."
ls -t "$BACKUP_DIR"/obsidian-vault-*.tar.gz | tail -n +8 | xargs -r rm --
echo "Done."
