# Raspberry Pi 5 Deployment Guide

## Requirements

- Raspberry Pi 5 (4GB+ RAM recommended)
- Raspberry Pi OS or Ubuntu 24.04 LTS (ARM64)
- Internet connection
- SSH access or keyboard + monitor

## One-Command Install

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/YOUR_USERNAME/personal-os/main/scripts/setup.sh)
```

Or clone first and run locally:

```bash
git clone https://github.com/YOUR_USERNAME/personal-os ~/personal-os
bash ~/personal-os/scripts/setup.sh
```

The script will:
1. Update the system
2. Install Node.js 20 via nvm
3. Install pm2 globally
4. Clone/pull the repo
5. Run `npm install`
6. Prompt you to fill in `.env`
7. Build TypeScript (`npm run build`)
8. Start with pm2
9. Configure pm2 to start on boot

## Manual Setup

### 1. Install Node.js 20

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install 20 && nvm use 20
```

### 2. Install pm2

```bash
npm install -g pm2
```

### 3. Clone and configure

```bash
git clone https://github.com/YOUR_USERNAME/personal-os ~/personal-os
cd ~/personal-os
cp .env.example .env
nano .env   # fill in all values
```

### 4. Build and start

```bash
npm install
npm run build
pm2 start pm2.config.js
pm2 save
pm2 startup
# Run the command it outputs
```

## Obsidian Vault Sync (Syncthing)

Install Syncthing on both the Pi and your desktop/phone to keep the Obsidian vault in sync:

```bash
sudo apt-get install syncthing
```

Set `OBSIDIAN_VAULT_PATH` in `.env` to the local vault path on the Pi (e.g. `/home/pi/obsidian-vault`).

## Useful Commands

```bash
pm2 status                  # Check bot status
pm2 logs personal-os        # Live logs
pm2 restart personal-os     # Restart bot
pm2 stop personal-os        # Stop bot
```

## Updating

```bash
cd ~/personal-os
git pull
npm install
npm run build
pm2 restart personal-os
```

## Backups

```bash
bash scripts/backup.sh
```

Backs up the Obsidian vault to `~/backups/obsidian/`. Add to crontab for automation:

```bash
crontab -e
# Add: 0 2 * * * bash /home/pi/personal-os/scripts/backup.sh
```
