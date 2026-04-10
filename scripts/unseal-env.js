#!/usr/bin/env node
// Decrypts .env.enc → .env for editing.
// After editing, re-seal with: npm run seal
//
// Usage:
//   MASTER_KEY=<64 hex chars> node scripts/unseal-env.js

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
    console.error('ERROR: MASTER_KEY must be set to exactly 64 hex characters.');
    process.exit(1);
  }

  if (!fs.existsSync(ENC_PATH)) {
    console.error(`ERROR: ${ENC_PATH} not found. Nothing to unseal.`);
    process.exit(1);
  }

  if (fs.existsSync(ENV_PATH)) {
    console.error('ERROR: .env already exists. Remove it first before unsealing.');
    process.exit(1);
  }

  const key = Buffer.from(masterKeyHex, 'hex');

  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(ENC_PATH, 'utf8'));
  } catch {
    console.error('ERROR: .env.enc is not valid JSON — file may be corrupt.');
    process.exit(1);
  }

  const iv         = Buffer.from(payload.iv,   'base64');
  const tag        = Buffer.from(payload.tag,  'base64');
  const ciphertext = Buffer.from(payload.data, 'base64');

  let plaintext;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    console.error('ERROR: Decryption failed — wrong MASTER_KEY or corrupted .env.enc.');
    process.exit(1);
  }

  fs.writeFileSync(ENV_PATH, plaintext);
  console.log('✅  .env.enc unsealed → .env');
  console.log('');
  console.log('   Edit .env, then re-seal with: npm run seal');
  console.log('   WARNING: .env is now on disk in plaintext — seal it again before deploying.');
}

main();
