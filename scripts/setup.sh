#!/bin/bash
set -e

REPO_URL="https://github.com/YOUR_USERNAME/personal-os"
INSTALL_DIR="$HOME/personal-os"

echo "============================================"
echo "  Personal OS — Raspberry Pi Setup Script"
echo "============================================"
echo ""

# 1. Update system
echo "[1/10] Updating system packages..."
sudo apt-get update -qq && sudo apt-get upgrade -y -qq

# 2. Install nvm and Node.js 20
echo "[2/10] Installing Node.js 20 via nvm..."
if [ ! -d "$HOME/.nvm" ]; then
  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
fi
export NVM_DIR="$HOME/.nvm"
# shellcheck source=/dev/null
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
nvm install 20
nvm use 20
nvm alias default 20
echo "Node $(node -v) installed"

# 3. Install pm2
echo "[3/10] Installing pm2..."
npm install -g pm2

# 4. Clone the repository
echo "[4/10] Cloning repository..."
if [ -d "$INSTALL_DIR" ]; then
  echo "Directory $INSTALL_DIR already exists. Pulling latest changes..."
  git -C "$INSTALL_DIR" pull
else
  git clone "$REPO_URL" "$INSTALL_DIR"
fi
cd "$INSTALL_DIR"

# 5. Install dependencies
echo "[5/10] Installing npm dependencies..."
npm install --production=false

# 6. Setup .env
echo "[6/10] Setting up environment file..."
if [ ! -f ".env" ]; then
  cp .env.example .env
  echo ""
  echo "⚠️  Please edit .env with your credentials before continuing."
  echo "    Run: nano $INSTALL_DIR/.env"
  echo ""
  read -rp "Press Enter once you have filled in .env..."
else
  echo ".env already exists, skipping"
fi

# 6b. Optional — set up LUKS encrypted vault partition
echo ""
read -rp "Do you want to set up a LUKS encrypted vault partition for Obsidian? [y/N] " luks_choice
if [[ "$luks_choice" =~ ^[Yy]$ ]]; then
  echo ""
  echo "Available block devices:"
  lsblk -o NAME,SIZE,TYPE,MOUNTPOINT
  echo ""
  read -rp "Enter device to encrypt (e.g. /dev/sda1): " luks_device

  if [ -z "$luks_device" ] || [ ! -b "$luks_device" ]; then
    echo "ERROR: '$luks_device' is not a valid block device. Skipping LUKS setup."
  else
    echo ""
    echo "⚠️  WARNING: ALL DATA on $luks_device will be permanently destroyed."
    read -rp "Type 'yes' to confirm: " luks_confirm
    if [ "$luks_confirm" = "yes" ]; then
      echo "[LUKS] Formatting $luks_device with LUKS (you will be prompted for a passphrase)..."
      sudo cryptsetup luksFormat "$luks_device"

      echo "[LUKS] Opening encrypted volume as 'vault'..."
      sudo cryptsetup luksOpen "$luks_device" vault

      echo "[LUKS] Creating ext4 filesystem..."
      sudo mkfs.ext4 /dev/mapper/vault

      sudo mkdir -p /mnt/vault
      sudo mount /dev/mapper/vault /mnt/vault
      sudo chown "$USER":"$USER" /mnt/vault

      echo ""
      echo "✅  LUKS vault mounted at /mnt/vault"
      echo "   Set HOST_VAULT_PATH=/mnt/vault in your environment before running Docker."
      echo "   Each reboot: cryptsetup luksOpen $luks_device vault && mount /dev/mapper/vault /mnt/vault"
    else
      echo "Skipping LUKS setup."
    fi
  fi
fi
echo ""

# 7. Build TypeScript
echo "[7/10] Building TypeScript..."
npm run build

# 8. Start with pm2
echo "[8/10] Starting application with pm2..."
pm2 delete personal-os 2>/dev/null || true
pm2 start pm2.config.js

# 9. Enable pm2 startup
echo "[9/10] Configuring pm2 startup on boot..."
pm2 save
pm2 startup systemd -u "$USER" --hp "$HOME" | tail -1 | bash || true

# 10. Done
echo ""
echo "[10/10] Setup complete!"
echo ""
pm2 status
echo ""
echo "✅ Personal OS is running!"
echo "   Logs: pm2 logs personal-os"
echo "   Stop: pm2 stop personal-os"
echo "   Restart: pm2 restart personal-os"
