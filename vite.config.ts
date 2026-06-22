import { vitePlugin as remix } from "@remix-run/dev";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import path from "path";

export default defineConfig({
  plugins: [remix(), tsconfigPaths()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '~': path.resolve(__dirname, 'app'), // Define "~" como a pasta "app"
    },
  },
  server: {
    port: 3000,
    host: 'localhost',
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      '@radix-ui/react-dialog',
      '@radix-ui/react-alert-dialog',
    ],
  },
  ssr: {
    noExternal: [
      '@radix-ui/react-dialog',
      '@radix-ui/react-alert-dialog',
    ],
  },
});
