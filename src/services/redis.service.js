const { createClient } = require('redis');
const config = require('../config');
const logger = require('../utils/logger');

let clientPromise;

async function getRedisClient() {
  if (!config.redis.url) {
    return null;
  }

  if (!clientPromise) {
    const client = createClient({ url: config.redis.url });

    client.on('error', (error) => {
      logger.error('Redis error', { error: error.message });
    });

    clientPromise = client.connect().then(() => client).catch((error) => {
      logger.error('Redis connection failed, falling back to in-memory store', {
        error: error.message
      });
      clientPromise = null;
      return null;
    });
  }

  return clientPromise;
}

module.exports = {
  getRedisClient
};