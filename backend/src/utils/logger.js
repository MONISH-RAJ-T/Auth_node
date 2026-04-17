const levels = {
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
  debug: 'DEBUG'
};

function log(level, message, meta = {}) {
  const payload = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...meta
  };

  const output = JSON.stringify(payload);

  if (level === levels.error) {
    console.error(output);
    return;
  }

  console.log(output);
}

module.exports = {
  info: (message, meta) => log(levels.info, message, meta),
  warn: (message, meta) => log(levels.warn, message, meta),
  error: (message, meta) => log(levels.error, message, meta),
  debug: (message, meta) => log(levels.debug, message, meta)
};