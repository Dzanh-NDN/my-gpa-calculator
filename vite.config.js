import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' giúp web chạy đúng ở https://<user>.github.io/<ten-repo>/
export default defineConfig({ base: './', plugins: [react()] });
