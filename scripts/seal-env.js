#!/usr/bin/env node
// Encrypts .env → .env.enc using AES-256-GCM, then deletes .env.
//
// Usage:
//   MASTER_KEY=<64 hex chars> node scripts/seal-env.js
//
// Generate a key:
//   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

'use strict';

const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');

const ROOT     = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT, '.env');
const ENC_PATH = path.join(ROOT, '.env.enc');

function main() {
  const masterKeyHex = process.env['MASTER_KEY'];

  if (!masterKeyHex || masterKeyHex.length !== 64) {
    console.error('ERROR: MASTER_KEY must be set to exactly 64 hex characters (32 bytes).');
    console.error('');
    console.error('Generate one with:');
    console.error("  node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"");
    process.exit(1);
  }

  if (!fs.existsSync(ENV_PATH)) {
    console.error(`ERROR: ${ENV_PATH} not found. Nothing to seal.`);
    process.exit(1);
  }

  const key      = Buffer.from(masterKeyHex, 'hex');
  const iv       = crypto.randomBytes(12);          // 12 bytes — NIST recommended for GCM
  const plaintext = fs.readFileSync(ENV_PATH);       // raw Buffer

  const cipher     = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag        = cipher.getAuthTag();            // 16 bytes (GCM default)

  const payload = {
    iv:   iv.toString('base64'),
    tag:  tag.toString('base64'),
    data: ciphertext.toString('base64'),
  };

  fs.writeFileSync(ENC_PATH, JSON.stringify(payload, null, 2), 'utf8');
  fs.unlinkSync(ENV_PATH);

  console.log('✅  .env sealed → .env.enc');
  console.log('');
  console.log('   Keep MASTER_KEY somewhere safe — without it .env.enc cannot be decrypted.');
  console.log('   .env.enc is safe to commit; .env has been deleted.');
  console.log('');
  console.log('   To unseal for editing:  npm run unseal');
}

main();
