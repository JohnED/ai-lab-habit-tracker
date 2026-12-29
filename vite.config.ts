import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  test: {
    globals: true,
    testTimeout: 30_000,
    exclude: ['node_modules', 'dist', 'e2e_tests/**'],
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'src/domain/**/*.test.ts',
            'src/architecture.test.ts',
            'src/hooks/cloudSyncMachine.test.ts',
          ],
          exclude: ['src/domain/journal.test.ts', 'src/domain/backup.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
          include: [
            'src/**/*.test.tsx',
            'src/storage/**/*.test.ts',
            'src/hooks/**/*.test.ts',
            'src/domain/journal.test.ts',
            'src/domain/backup.test.ts',
            'src/dataIntegrity.test.ts',
          ],
          exclude: ['src/hooks/cloudSyncMachine.test.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**/*.ts', 'src/storage/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.test.tsx',
        'src/domain/habits.ts',
        'src/domain/types.ts',
      ],
      thresholds: {
        lines: 90,
        branches: 85,
      },
    },
  },
});
