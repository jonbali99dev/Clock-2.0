import { defineConfig, loadEnv } from 'vite';
import { instanceHandler } from './api/instances.ts';
import { clockHandler } from './api/clocks.ts';
import { authHandler } from './api/auth.ts';
import weatherHandler from './api/weather.ts';
import { transitHandler } from './api/transit.ts';
import flightsHandler from './api/flights.ts';

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  const config = {
    databaseUrl: env.DATABASE_URL, authUrl: env.NEON_AUTH_URL, appOrigin: env.CLOCK_APP_ORIGIN,
    s3Endpoint: env.CLOCK_S3_ENDPOINT, s3Region: env.CLOCK_S3_REGION,
    s3Key: env.CLOCK_S3_KEY, s3Secret: env.CLOCK_S3_SECRET,
  };
  return {
    build: { target: ['chrome87', 'safari13.1'] },
    plugins: [{
      name: 'clock-api',
      configureServer(server) {
        server.middlewares.use('/api/instances', instanceHandler(config.databaseUrl, config));
        server.middlewares.use('/api/clocks', clockHandler(config));
        server.middlewares.use('/api/auth', authHandler(config));
        server.middlewares.use('/api/weather', weatherHandler);
        server.middlewares.use('/api/flights', flightsHandler);
        server.middlewares.use('/api/transit', transitHandler(config, env.CLOCK_TFNSW_API_KEY));
      },
    }],
  };
});
