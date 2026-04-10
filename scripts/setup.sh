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
