const crypto = require('crypto');
const { validateSafeUrl } = require('../utils/ssrfFilter');
const redisService = require('./redisService');
const logger = require('../utils/logger');

/**
 * Extracts a regex match group or returns fallback
 */
const extractMatch = (html, regex) => {
  const match = html.match(regex);
  return match && match[1] ? match[1].trim() : '';
};

/**
 * Normalizes relative URLs into absolute URLs
 */
const resolveUrl = (relative, base) => {
  if (!relative) return '';
  try {
    return new URL(relative, base).toString();
  } catch (e) {
    return relative;
  }
};

/**
 * HTML unescape helper for title / description
 */
const unescapeHtml = (str) => {
  if (!str) return '';
  const entities = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#039;': "'",
    '&#39;': "'",
    '&nbsp;': ' '
  };
  return str.replace(/&(?:amp|lt|gt|quot|#0?39|nbsp);/g, (entity) => entities[entity] || entity);
};

const linkPreviewService = {
  /**
   * Fetches OpenGraph and metadata preview with strict SSRF protection,
   * 5s timeout, 1MB max body limit, and Redis caching.
   *
   * @param {string} rawUrl
   * @returns {Promise<Object>}
   */
  async getPreview(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') {
      throw new Error('Valid URL is required for preview.');
    }

    // 1. SSRF validation
    const parsedUrl = await validateSafeUrl(rawUrl);
    const validUrl = parsedUrl.toString();

    // 2. Check Redis cache (24 hours TTL)
    const urlHash = crypto.createHash('sha256').update(validUrl).digest('hex');
    const cacheKey = `pocket:preview:${urlHash}`;

    try {
      const cached = await redisService.get(cacheKey);
      if (cached) {
        return typeof cached === 'string' ? JSON.parse(cached) : cached;
      }
    } catch (e) {
      logger.warn({ err: e.message }, 'Failed reading preview from Redis cache');
    }

    // 3. Fetch with 5-second timeout, manual redirect validation (max 5 hops), & streaming 1MB cap
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const MAX_REDIRECTS = 5;
    const MAX_BYTES = 1024 * 1024; // 1 MB

    let html = '';
    try {
      let currentUrl = parsedUrl;
      let response = null;

      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        response = await fetch(currentUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (FlashChat LinkPreviewBot/1.0; +https://flashchat.app)',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
          },
          redirect: 'manual'
        });

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (response.body && typeof response.body.cancel === 'function') {
            await response.body.cancel().catch(() => {});
          }
          if (!location) {
            break;
          }
          if (hop === MAX_REDIRECTS) {
            throw new Error('Too many redirects while fetching link preview.');
          }
          const nextUrl = new URL(location, currentUrl).toString();
          currentUrl = await validateSafeUrl(nextUrl);
          continue;
        }
        break;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
        clearTimeout(timeoutId);
        if (response.body && typeof response.body.cancel === 'function') {
          await response.body.cancel().catch(() => {});
        }
        // Not HTML, return generic info
        const simpleResult = {
          title: currentUrl.hostname,
          description: '',
          image: '',
          favicon: `${currentUrl.origin}/favicon.ico`,
          siteName: currentUrl.hostname,
          url: validUrl
        };
        await redisService.set(cacheKey, simpleResult, 'EX', 86400);
        return simpleResult;
      }

      // Stream response body and abort once MAX_BYTES is reached (overall deadline stays active)
      const chunks = [];
      let receivedBytes = 0;
      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        while (receivedBytes < MAX_BYTES) {
          const { done, value } = await reader.read();
          if (done) break;
          const remaining = MAX_BYTES - receivedBytes;
          const chunk = value.byteLength > remaining ? value.subarray(0, remaining) : value;
          chunks.push(chunk);
          receivedBytes += chunk.byteLength;
          if (receivedBytes >= MAX_BYTES) {
            await reader.cancel().catch(() => {});
            break;
          }
        }
      } else {
        throw new Error('Streaming response body unavailable for link preview.');
      }

      const merged = new Uint8Array(receivedBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      html = new TextDecoder('utf-8').decode(merged);
    } catch (fetchErr) {
      if (fetchErr.name === 'AbortError') {
        throw new Error('Link preview request timed out (5s limit).');
      }
      throw fetchErr;
    } finally {
      clearTimeout(timeoutId);
    }

    // 4. Extract OpenGraph & HTML meta tags
    const ogTitle = extractMatch(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
                    extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
    const twitterTitle = extractMatch(html, /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i) ||
                         extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:title["']/i);
    const htmlTitle = extractMatch(html, /<title[^>]*>([^<]+)<\/title>/i);

    const title = unescapeHtml(ogTitle || twitterTitle || htmlTitle || parsedUrl.hostname);

    const ogDesc = extractMatch(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
                   extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i);
    const twitterDesc = extractMatch(html, /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["']/i) ||
                        extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:description["']/i);
    const metaDesc = extractMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
                     extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);

    const description = unescapeHtml(ogDesc || twitterDesc || metaDesc || '');

    const ogImage = extractMatch(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
                    extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    const twitterImage = extractMatch(html, /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i) ||
                         extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);

    const rawImage = ogImage || twitterImage || '';
    const image = resolveUrl(rawImage, validUrl);

    const ogSiteName = extractMatch(html, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i) ||
                       extractMatch(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i);
    const siteName = unescapeHtml(ogSiteName || parsedUrl.hostname);

    const iconMatch = extractMatch(html, /<link[^>]+rel=["'](?:shortcut )?icon["'][^>]+href=["']([^"']+)["']/i) ||
                      extractMatch(html, /<link[^>]+href=["']([^"']+)["'][^>]+rel=["'](?:shortcut )?icon["']/i);
    const favicon = resolveUrl(iconMatch || '/favicon.ico', validUrl);

    const previewResult = {
      title: title.slice(0, 200),
      description: description.slice(0, 500),
      image,
      favicon,
      siteName: siteName.slice(0, 100),
      url: validUrl
    };

    // 5. Cache preview in Redis
    try {
      await redisService.set(cacheKey, previewResult, 'EX', 86400);
    } catch (e) {
      logger.warn({ err: e.message }, 'Failed to save preview to Redis');
    }

    return previewResult;
  }
};

module.exports = linkPreviewService;
