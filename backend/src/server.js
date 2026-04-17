const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');

async function bootstrap() {
  app.listen(config.port, () => {
    logger.info('Server started', {
      port: config.port,
      environment: config.nodeEnv
    });
  });
}

bootstrap().catch((error) => {
  logger.error('Failed to bootstrap server', { error: error.message });
  process.exit(1);
});