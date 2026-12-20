const config = require('./env');

const LOCAL_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5000'
];

/**
 * Parse allowed client origins from environment, including local dev defaults only outside production.
 * @param {object} [envConfig]
 * @returns {string[]}
 */
const getAllowedOrigins = (envConfig = config) => {
  const configured = (envConfig.CLIENT_URL || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  if (envConfig.NODE_ENV === 'production') {
    return Array.from(new Set(configured));
  }

  return Array.from(new Set([...configured, ...LOCAL_DEV_ORIGINS]));
};

/**
 * Strictly check whether a request/WebSocket Origin is in the exact allowlist.
 * @param {string | undefined} origin
 * @param {object} [envConfig]
 * @returns {boolean}
 */
const isOriginAllowed = (origin, envConfig = config) => {
  if (!origin) return true; // Allow mobile apps, curl, server-to-server health checks

  const allowed = getAllowedOrigins(envConfig).map((u) => {
    try {
      return new URL(u).origin;
    } catch (_) {
      return u;
    }
  });

  try {
    const originUrl = new URL(origin);
    return allowed.includes(originUrl.origin);
  } catch (_) {
    return false;
  }
};

module.exports = {
  getAllowedOrigins,
  isOriginAllowed,
  LOCAL_DEV_ORIGINS
};
