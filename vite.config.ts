import { defineConfig, loadEnv } from 'vite';
import { instanceHandler } from './api/instances.ts';

export default defineConfig(({ mode }) => {
  const databaseUrl = process.env.DATABASE_URL ?? loadEnv(mode, process.cwd(), 'DATABASE_URL').DATABASE_URL;
  return {
    build: { target: ['chrome87', 'safari13.1'] },
    plugins: [{
      name: 'clock-instance-api',
      configureServer(server) {
        server.middlewares.use('/api/instances', instanceHandler(databaseUrl, false));
      },
    }],
  };
});
