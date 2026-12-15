/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' damit die gebaute Seite auch unter einem Unterpfad
// (z. B. GitHub Pages: /heatcircuit/) funktioniert.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
