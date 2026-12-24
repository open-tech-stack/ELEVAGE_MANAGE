#!/usr/bin/env node
// Génère une paire de clés RS256 (base64) à coller dans .env : JWT_PRIVATE_KEY pour auth, JWT_PUBLIC_KEY pour tous les services.
import { generateKeyPairSync } from 'node:crypto';
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const b64 = (s) => Buffer.from(s).toString('base64');
console.log(`JWT_PRIVATE_KEY=${b64(privateKey)}\nJWT_PUBLIC_KEY=${b64(publicKey)}`);
