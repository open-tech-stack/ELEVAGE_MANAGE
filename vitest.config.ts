import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const alias = Object.fromEntries(
  ['common', 'contracts', 'messaging', 'discovery', 'security'].map((n) => [`@elevage/${n}`, resolve(__dirname, `libs/${n}/src`)]),
);

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' }, jsc: { target: 'es2022', parser: { syntax: 'typescript', decorators: true }, transform: { legacyDecorator: true, decoratorMetadata: true } } })],
  resolve: { alias },
  test: { globals: true, environment: 'node', include: ['{apps,libs}/**/*.spec.ts'], exclude: ['**/node_modules/**', '**/dist/**'] },
});
