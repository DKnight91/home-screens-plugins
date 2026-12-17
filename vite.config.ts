import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// One config for every plugin: `PLUGIN=todoist-plus vite build`.
const plugin = process.env.PLUGIN;
if (!plugin && !process.env.VITEST) throw new Error('Set PLUGIN to a folder name under plugins/');
const root = resolve(__dirname, 'plugins', plugin ?? '');

export default defineConfig({
  resolve: {
    // '@/...' points at small stand-ins for the host files these modules were
    // copied from, so the module code stays close to Home Screens' own.
    alias: { '@': resolve(__dirname, 'shared/hs') },
  },
  esbuild: {
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    jsxInject: "import React from 'react'",
  },
  build: {
    lib: {
      entry: resolve(root, 'src/index.tsx'),
      formats: ['iife'],
      name: '__HS_PLUGIN__',
      fileName: () => 'bundle.js',
    },
    sourcemap: true,
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      external: ['react', 'react-dom'],
      output: {
        exports: 'named',
        globals: { react: 'React', 'react-dom': 'ReactDOM' },
      },
    },
  },
  test: {
    root: __dirname,
    include: ['plugins/*/src/**/__tests__/**/*.test.ts'],
    environment: 'jsdom',
  },
});
