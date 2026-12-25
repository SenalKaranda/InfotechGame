import { defineConfig } from 'vitest/config';

// Balance probes are slow-ish simulations, kept out of the normal test run.
export default defineConfig({ test: { include: ['scripts/**/*.probe.ts'], environment: 'node', testTimeout: 900_000 } });
