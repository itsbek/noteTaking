# Encryption

Three independent layers protect data at rest:

1. **Secrets** — `.env` encrypted with AES-256-GCM; decrypted in-memory at startup.
2. **Vault** — Obsidian vault on an encrypted partition (LUKS on Linux, APFS on macOS).
3. **Logs** — message content is never written to log files; only command names and user IDs.

---

## Layer 1 — Secret Management (`.env` encryption)

### How it works

`npm run seal` encrypts `.env` → `.env.enc` using AES-256-GCM and then deletes `.env`.
At startup the app reads `MASTER_KEY` from the OS environment, decrypts `.env.enc` in memory,
and populates `process.env` without ever writing plaintext to disk.

`.env.enc` format:
```json
{
  "iv":   "<base64, 12 bytes — random per seal>",
  "tag":  "<base64, 16 bytes — GCM auth tag>",
  "data": "<base64 — AES-256-GCM ciphertext of .env content>"
}
```

`.env.enc` is **safe to commit**. Without `MASTER_KEY` it is unreadable.

### Generate a key

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Store the output (64 hex chars). This is your `MASTER_KEY`.

### Store the key safely

**Raspberry Pi** (persistent across reboots, root-only):
```bash
echo 'MASTER_KEY=<your-64-hex-key>' | sudo tee -a /etc/environment
sudo chmod 600 /etc/environment
```
Verify: `grep MASTER_KEY /etc/environment`

**macOS** — add to your shell profile or use Keychain:
```bash
# ~/.zshrc or ~/.zprofile
export MASTER_KEY=<your-64-hex-key>
```
Or store in Keychain and retrieve in your shell profile:
```bash
security add-generic-password -a "$USER" -s MASTER_KEY -w '<your-64-hex-key>'
export MASTER_KEY=$(security find-generic-password -a "$USER" -s MASTER_KEY -w)
```

### Daily workflow

```bash
# Edit secrets
MASTER_KEY=<key> npm run unseal   # .env.enc → .env
$EDITOR .env
MASTER_KEY=<key> npm run seal     # .env → .env.enc (deletes .env)

# Start the app (sealed mode)
MASTER_KEY=<key> npm run dev

# Docker (MASTER_KEY comes from the host shell)
export MASTER_KEY=<key>
docker compose up
```

`npm run unseal` refuses to run if `.env` already exists — preventing accidental overwrites.

---

## Layer 2 — Vault Encryption

### Raspberry Pi — LUKS encrypted partition

LUKS encrypts an entire block device. The vault is mounted only after the key is supplied.

**One-time setup** (replaces any existing data on the device):

```bash
# 1. Identify the device — e.g. /dev/sda1 for a USB drive
lsblk

# 2. Format with LUKS (WARNING: destroys all existing data)
sudo cryptsetup luksFormat /dev/sda1
# Enter and confirm a strong passphrase when prompted

# 3. Open the encrypted volume
sudo cryptsetup luksOpen /dev/sda1 vault
# This creates a mapper device at /dev/mapper/vault

# 4. Create a filesystem
sudo mkfs.ext4 /dev/mapper/vault

# 5. Mount it
sudo mkdir -p /mnt/vault
sudo mount /dev/mapper/vault /mnt/vault
sudo chown $USER:$USER /mnt/vault
```

**Set `HOST_VAULT_PATH`** so Docker mounts the decrypted vault:
```bash
export HOST_VAULT_PATH=/mnt/vault
docker compose up
```

**Each reboot** — the vault must be unlocked before starting the container:
```bash
sudo cryptsetup luksOpen /dev/sda1 vault
sudo mount /dev/mapper/vault /mnt/vault
export HOST_VAULT_PATH=/mnt/vault
export MASTER_KEY=<key>
docker compose up -d
```

**Shutdown** — lock the vault after stopping the container:
```bash
docker compose down
sudo umount /mnt/vault
sudo cryptsetup luksClose vault
```

### macOS — APFS encrypted volume

macOS Disk Utility handles this with a GUI:

1. Open **Disk Utility** (`⌘ Space` → Disk Utility)
2. Click **+** (Add Volume) on your APFS container
3. Set Format: **APFS (Encrypted)**
4. Set a strong passphrase and add it to Keychain if desired
5. The volume mounts automatically at login; point `HOST_VAULT_PATH` to it

Or via CLI:
```bash
diskutil apfs addVolume diskX APFS_Encrypted "Vault" -passphrase <passphrase>
```

---

## Layer 3 — Log redaction

The logger middleware logs only the command name (e.g. `/capture`) and numeric user ID.
Message content, usernames, and query text are never written to log files.

---

## Docker integration

`docker-compose.yml` is configured so:

- `env_file: .env` is `required: false` — the build succeeds even when `.env` is deleted after sealing.
- `MASTER_KEY:` (bare, no value) — Docker Compose forwards it from the host shell at runtime.
- `.env.enc` is bind-mounted read-only into the container: `./.env.enc:/app/.env.enc:ro`.

The app decrypts secrets in-memory on startup. No plaintext secrets exist inside the image or container filesystem.
