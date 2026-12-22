const { OAuth2Client } = require('google-auth-library');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../../config/env');
const logger = require('../../utils/logger');

const googleClient = new OAuth2Client(
  config.GOOGLE_CLIENT_ID,
  config.GOOGLE_CLIENT_SECRET,
  config.GOOGLE_REDIRECT_URI
);

const JWT_ISSUER = 'flash-chat';
const JWT_AUDIENCE = 'flash-chat-api';

class AuthService {
  /**
   * Generate short-lived Access Token (15 minutes)
   * @param {string} userId
   * @returns {string}
   */
  generateAccessToken(userId, sessionId = null) {
    const payload = { id: userId, type: 'access' };
    if (sessionId) payload.sid = sessionId;
    return jwt.sign(payload, config.JWT_ACCESS_SECRET, {
      expiresIn: '15m',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      jwtid: crypto.randomUUID()
    });
  }

  /**
   * Generate long-lived Refresh Token (7 days)
   * @param {string} userId
   * @returns {string}
   */
  generateRefreshToken(userId, sessionId = null) {
    const payload = { id: userId, type: 'refresh' };
    if (sessionId) payload.sid = sessionId;
    return jwt.sign(payload, config.JWT_REFRESH_SECRET, {
      expiresIn: '7d',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      jwtid: crypto.randomUUID()
    });
  }

  /**
   * Verify Access Token strictly (secret, issuer, audience, and type)
   * @param {string} token
   * @returns {object}
   */
  verifyAccessToken(token) {
    const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    });
    if (decoded?.type !== 'access') {
      const err = new Error('Invalid token type: access token required.');
      err.name = 'JsonWebTokenError';
      throw err;
    }
    return decoded;
  }

  /**
   * Verify Refresh Token strictly (secret, issuer, audience, and type)
   * @param {string} token
   * @returns {object}
   */
  verifyRefreshToken(token) {
    const decoded = jwt.verify(token, config.JWT_REFRESH_SECRET, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    });
    if (decoded?.type !== 'refresh') {
      const err = new Error('Invalid token type: refresh token required.');
      err.name = 'JsonWebTokenError';
      throw err;
    }
    return decoded;
  }

  /**
   * Backward-compatible token generator
   * @param {string} userId
   * @returns {string}
   */
  generateToken(userId) {
    return this.generateAccessToken(userId);
  }

  /**
   * Cookie options for Refresh Token storage
   */
  getRefreshCookieOptions() {
    const isProd = config.NODE_ENV === 'production';
    return {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    };
  }

  /**
   * Legacy cookie options
   */
  getCookieOptions() {
    return this.getRefreshCookieOptions();
  }

  /**
   * Hash plain-text password using bcrypt
   * @param {string} password
   * @returns {Promise<string>}
   */
  async hashPassword(password) {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  /**
   * Compare plain-text password with stored hash
   * @param {string} password
   * @param {string} hash
   * @returns {Promise<boolean>}
   */
  async comparePassword(password, hash) {
    return bcrypt.compare(password, hash);
  }

  /**
   * Verify Google ID token from frontend Google OAuth credential
   * @param {string} idToken
   */
  async verifyGoogleIdToken(idToken) {
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: config.GOOGLE_CLIENT_ID
      });
      const payload = ticket.getPayload();
      return {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name,
        avatar: payload.picture,
        isVerified: payload.email_verified
      };
    } catch (error) {
      logger.error({ error: error.message }, 'Google ID Token verification failed');
      throw new Error('Invalid Google credential');
    }
  }

  /**
   * Generate 6-digit numeric OTP
   */
  generateOtp() {
    return crypto.randomInt(100000, 999999).toString();
  }

  /**
   * Generate random crypto token for password resets
   */
  generateResetToken() {
    return crypto.randomBytes(32).toString('hex');
  }
}

module.exports = new AuthService();
