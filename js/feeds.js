/**
 * Motor de sincronización automática de feeds (YouTube Atom + Medium RSS)
 * Estrategia resiliente:
 *  1) Endpoint propio `/api/feeds?type=...` (Vercel / Cloudflare Pages en producción)
 *  2) Fallback CORS XML vía AllOrigins + DOMParser nativo
 *  3) Fallback CORS JSON vía rss2json
 */
(function () {
  'use strict';

  function isSafeHttpUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }

  function stripHtml(html) {
    if (!html) return '';
    const spaced = html.replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, ' ').replace(/<br\s*\/?>/gi, ' ');
    const doc = new DOMParser().parseFromString(spaced, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function extractFirstImage(html) {
    if (!html) return '';
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const imgs = doc.querySelectorAll('img[src]');
    for (const img of imgs) {
      const src = img.getAttribute('src') || '';
      // Ignorar píxeles de tracking de Medium (stat?event=post.clientViewed)
      if (isSafeHttpUrl(src) && !src.includes('/_/stat?')) {
        return src;
      }
    }
    return '';
  }

  function extractYouTubeId(rawId, link) {
    if (rawId && rawId.includes('yt:video:')) {
      return rawId.split('yt:video:').pop().trim();
    }
    if (link) {
      try {
        const u = new URL(link);
        const v = u.searchParams.get('v');
        if (v) return v;
        const shortsMatch = u.pathname.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
        if (shortsMatch) return shortsMatch[1];
      } catch {
        // ignorar
      }
    }
    return '';
  }

  function parseYouTubeXml(xmlText, maxItems) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('XML de YouTube inválido');
    }

    const entries = Array.from(doc.getElementsByTagName('entry')).slice(0, maxItems);
    return entries
      .map((entry) => {
        const title = entry.getElementsByTagName('title')[0]?.textContent?.trim() || 'Sin título';
        const published = entry.getElementsByTagName('published')[0]?.textContent?.trim() || '';
        const linkEl = entry.getElementsByTagName('link')[0];
        const link = linkEl?.getAttribute('href') || '';
        const ytVideoIdEl =
          entry.getElementsByTagName('yt:videoId')[0] ||
          entry.getElementsByTagNameNS('http://www.youtube.com/xml/schemas/2015', 'videoId')[0];
        const rawId = entry.getElementsByTagName('id')[0]?.textContent?.trim() || '';
        const videoId = ytVideoIdEl?.textContent?.trim() || extractYouTubeId(rawId, link);

        const mediaDesc =
          entry.getElementsByTagName('media:description')[0] ||
          entry.getElementsByTagNameNS('http://search.yahoo.com/mrss/', 'description')[0];
        const description = mediaDesc?.textContent?.trim() || '';

        const mediaThumb =
          entry.getElementsByTagName('media:thumbnail')[0] ||
          entry.getElementsByTagNameNS('http://search.yahoo.com/mrss/', 'thumbnail')[0];
        const thumbnail =
          mediaThumb?.getAttribute('url') ||
          (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');

        return {
          id: videoId,
          title,
          published,
          link: isSafeHttpUrl(link)
            ? link
            : videoId
              ? `https://www.youtube.com/watch?v=${videoId}`
              : '',
          thumbnail: isSafeHttpUrl(thumbnail) ? thumbnail : '',
          description,
        };
      })
      .filter((item) => item.id || item.link);
  }

  function parseMediumXml(xmlText, maxItems) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('XML de Medium inválido');
    }

    const items = Array.from(doc.getElementsByTagName('item')).slice(0, maxItems);
    return items
      .map((item) => {
        const title = item.getElementsByTagName('title')[0]?.textContent?.trim() || 'Artículo sin título';
        const link = item.getElementsByTagName('link')[0]?.textContent?.trim() || '';
        const pubDate = item.getElementsByTagName('pubDate')[0]?.textContent?.trim() || '';
        const contentEncoded =
          item.getElementsByTagName('content:encoded')[0]?.textContent ||
          item.getElementsByTagNameNS('http://purl.org/rss/1.0/modules/content/', 'encoded')[0]?.textContent ||
          item.getElementsByTagName('description')[0]?.textContent ||
          '';

        const categories = Array.from(item.getElementsByTagName('category'))
          .map((cat) => cat.textContent?.trim())
          .filter(Boolean)
          .slice(0, 3);

        const plain = stripHtml(contentEncoded);
        const excerpt = plain.length > 180 ? `${plain.slice(0, 177).trim()}...` : plain;
        const thumbnail = extractFirstImage(contentEncoded);

        return {
          title,
          link: isSafeHttpUrl(link) ? link : '',
          published: pubDate,
          excerpt,
          thumbnail,
          categories,
        };
      })
      .filter((item) => item.link);
  }

  async function fetchTextWithTimeout(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchFeed({ type, feedUrl, maxItems, parseXml, mapRss2Json }) {
    const errors = [];
    const bust = Date.now();
    const bustedFeedUrl = `${feedUrl}${feedUrl.includes('?') ? '&' : '?'}_ps=${bust}`;

    // 1. Intentar proxy propio en el mismo dominio (/api/feeds) — siempre fresco en producción y dev_server.py
    if (window.location.protocol.startsWith('http')) {
      try {
        const xml = await fetchTextWithTimeout(`/api/feeds?type=${encodeURIComponent(type)}&_t=${bust}`, 6000);
        if (xml.includes('<feed') || xml.includes('<rss')) {
          return { items: parseXml(xml, maxItems), source: 'api' };
        }
      } catch (err) {
        errors.push(`api: ${err.message}`);
      }
    }

    // 2. Fallback CORS XML (AllOrigins con cache-busting)
    try {
      const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(bustedFeedUrl)}`;
      const xml = await fetchTextWithTimeout(proxyUrl, 8500);
      if (xml.includes('<feed') || xml.includes('<rss')) {
        return { items: parseXml(xml, maxItems), source: 'allorigins' };
      }
    } catch (err) {
      errors.push(`allorigins: ${err.message}`);
    }

    // 3. Fallback CORS JSON (rss2json)
    try {
      const jsonUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`;
      const data = await fetchJsonWithTimeout(jsonUrl, 8500);
      if (data && data.status === 'ok' && Array.isArray(data.items)) {
        return { items: data.items.slice(0, maxItems).map(mapRss2Json), source: 'rss2json' };
      }
    } catch (err) {
      errors.push(`rss2json: ${err.message}`);
    }

    throw new Error(`No fue posible cargar el feed (${errors.join(' | ')})`);
  }

  window.ProyectoSolarFeeds = {
    async loadYouTube(cfg) {
      return fetchFeed({
        type: 'youtube',
        feedUrl: cfg.feedUrl,
        maxItems: cfg.maxItems || 9,
        parseXml: parseYouTubeXml,
        mapRss2Json: (item) => {
          const videoId = extractYouTubeId(item.guid, item.link);
          return {
            id: videoId,
            title: item.title || 'Sin título',
            published: item.pubDate || '',
            link: isSafeHttpUrl(item.link) ? item.link : cfg.channelUrl,
            thumbnail: isSafeHttpUrl(item.thumbnail)
              ? item.thumbnail
              : videoId
                ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
                : '',
            description: stripHtml(item.description || ''),
          };
        },
      });
    },

    async loadMedium(cfg) {
      return fetchFeed({
        type: 'medium',
        feedUrl: cfg.feedUrl,
        maxItems: cfg.maxItems || 6,
        parseXml: parseMediumXml,
        mapRss2Json: (item) => {
          const rawContent = item.content || item.description || '';
          const plain = stripHtml(rawContent);
          return {
            title: item.title || 'Artículo sin título',
            link: isSafeHttpUrl(item.link) ? item.link : cfg.profileUrl,
            published: item.pubDate || '',
            excerpt: plain.length > 180 ? `${plain.slice(0, 177).trim()}...` : plain,
            thumbnail: isSafeHttpUrl(item.thumbnail) ? item.thumbnail : extractFirstImage(rawContent),
            categories: Array.isArray(item.categories) ? item.categories.slice(0, 3) : [],
          };
        },
      });
    },
  };
})();
