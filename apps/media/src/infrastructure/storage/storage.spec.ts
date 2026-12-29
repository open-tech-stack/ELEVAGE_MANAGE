import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '@elevage/common';
import { mediaEnvSchema } from '../../config/media.config';
import { sniff } from '../../domain/file-sniffer';
import { createStorage } from './storage.factory';
import { LocalStorage } from './local.storage';
import { S3Storage } from './s3.storage';
import { PrefixedStorage } from './prefixed.storage';
import { VercelBlobStorage } from './vercel-blob.storage';

const base = { NODE_ENV: 'test', MEDIA_DATABASE_URL: 'postgresql://x/y?schema=media', JWT_PUBLIC_KEY: 'a', INTERNAL_API_KEY: 'cle-de-test-interne-0123456789' };

describe('stockage des fichiers', () => {
  it('choisit le pilote selon la configuration', () => {
    expect(createStorage(loadConfig(mediaEnvSchema, base))).toBeInstanceOf(LocalStorage);
    expect(createStorage(loadConfig(mediaEnvSchema, { ...base, STORAGE_DRIVER: 'vercel-blob', BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_x' }))).toBeInstanceOf(VercelBlobStorage);
    expect(createStorage(loadConfig(mediaEnvSchema, { ...base, STORAGE_DRIVER: 's3', S3_ENDPOINT: 'https://s3.example', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's' }))).toBeInstanceOf(S3Storage);
  });
  it('refuse de démarrer avec un pilote mal configuré', () => {
    expect(() => loadConfig(mediaEnvSchema, { ...base, STORAGE_DRIVER: 'vercel-blob' })).toThrow(/BLOB_READ_WRITE_TOKEN/);
    expect(() => loadConfig(mediaEnvSchema, { ...base, STORAGE_DRIVER: 's3' })).toThrow(/S3_/);
  });
  it('le disque écrit, relit, supprime et refuse de sortir de son dossier', async () => {
    const s = new LocalStorage(mkdtempSync(join(tmpdir(), 'st-')));
    await s.put('f/2026/a.bin', Buffer.from('abc'));
    const r = await s.get('f/2026/a.bin');
    expect(r?.size).toBe(3);
    r?.stream.destroy();
    await s.delete('f/2026/a.bin');
    expect(await s.get('f/2026/a.bin')).toBeNull();
    await expect(s.put('../evasion', Buffer.from('x'))).rejects.toThrow();
  });
  it('reconnaît les formats et refuse le reste', () => {
    const b = (...bytes: number[]) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(32)]);
    expect(sniff(b(0xff, 0xd8, 0xff), 'a.bin')?.contentType).toBe('image/jpeg');
    expect(sniff(Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP'), Buffer.alloc(8)]), 'a.webp')?.contentType).toBe('image/webp');
    expect(sniff(b(0x50, 0x4b, 0x03, 0x04), 'releve.xlsx')?.ext).toBe('xlsx');
    expect(sniff(b(0x50, 0x4b, 0x03, 0x04), 'archive.zip')).toBeNull();
    expect(sniff(Buffer.from('date,montant\n2026-12-01,5000\n'), 'ventes.csv')?.contentType).toBe('text/csv');
    expect(sniff(Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff'), 'virus.exe')).toBeNull();
    expect(sniff(Buffer.from('petit'), 'a.png')).toBeNull();
  });
});

describe('PrefixedStorage', () => {
  it('range les fichiers sous le dossier configuré', async () => {
    const calls: string[] = [];
    const inner = { put: async (k: string) => { calls.push('put:' + k); }, get: async (k: string) => { calls.push('get:' + k); return null; }, delete: async (k: string) => { calls.push('del:' + k); } } as never;
    const s = new PrefixedStorage(inner, '/elevage-manager/');
    await s.put('farm/a.png', Buffer.from('x'), 'image/png'); await s.get('farm/a.png'); await s.delete('farm/a.png');
    expect(calls).toEqual(['put:elevage-manager/farm/a.png', 'get:elevage-manager/farm/a.png', 'del:elevage-manager/farm/a.png']);
  });
});
