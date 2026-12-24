import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

export default mergeConfig(base, defineConfig({ test: { include: ['{apps,libs}/**/*.e2e-spec.ts'], testTimeout: 30000, hookTimeout: 60000, fileParallelism: false } }));
