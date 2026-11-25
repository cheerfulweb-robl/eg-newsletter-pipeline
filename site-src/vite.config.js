import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@supabase/')) return 'vendor-supabase';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('node_modules/leaflet/') || id.includes('node_modules\\leaflet\\')) return 'vendor-leaflet';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true
  },
  server: {
    port: 3000,
    open: false
  }
});