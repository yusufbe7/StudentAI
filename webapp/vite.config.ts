import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Bot serveri (Express) public/leaderboard/ papkasidan beradi: https://<server>/leaderboard/
export default defineConfig({
  base: '/leaderboard/',
  plugins: [react()],
  build: { outDir: '../public/leaderboard', emptyOutDir: true },
  server: { port: 5174, proxy: { '/api': 'http://localhost:3000' } },
});
