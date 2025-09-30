import { createServer } from 'http';
import { readFile, stat } from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

async function loadEnvFile() {
  try {
    const envPath = path.join(rootDir, '.env');
    const contents = await readFile(envPath, 'utf-8');
    const parsed = {};
    contents
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .forEach((line) => {
        const [key, ...rest] = line.split('=');
        const value = rest.join('=').trim();
        parsed[key.trim()] = value.replace(/^"|"$/g, '');
      });
    return parsed;
  } catch (error) {
    return {};
  }
}

const envFile = await loadEnvFile();
const env = { ...process.env, ...envFile };

const port = Number(env.PORT) || 3000;
const CLIENT_IDENTIFIER = env.PLEX_CLIENT_IDENTIFIER || 'plex-watchlist-checker';
const APP_PRODUCT = 'PlexWatchlistChecker';
const APP_VERSION = '1.0.0';
const BASE_DISCOVER_URL = 'https://discover.provider.plex.tv/library/sections/watchlist/all';

function sanitizePath(requestPath) {
  const decoded = decodeURIComponent(requestPath.split('?')[0]);
  if (decoded === '/' || decoded === '') {
    return path.join(publicDir, 'index.html');
  }

  const resolved = path.join(publicDir, decoded);
  if (!resolved.startsWith(publicDir)) {
    return path.join(publicDir, 'index.html');
  }

  return resolved;
}

function sendJson(res, status, payload) {
  const data = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data)
  });
  res.end(data);
}

function normalizeItem(item) {
  const guid = Array.isArray(item.Guid)
    ? item.Guid.map((entry) => entry.id).find((id) => id.startsWith('imdb://'))
    : null;

  const rawRating = item.audienceRating ?? item.rating ?? null;
  const rating = typeof rawRating === 'number' ? rawRating : parseFloat(rawRating);

  return {
    title: item.title ?? 'Unbekannt',
    year: item.year ?? '—',
    genre: Array.isArray(item.Genre)
      ? item.Genre.map((genre) => genre.tag).join(', ')
      : '—',
    imdbId: guid ? guid.replace('imdb://', '') : null,
    rating: Number.isFinite(rating) ? rating : null,
    type: item.type ?? 'movie'
  };
}

function isAvailable(item) {
  if (Array.isArray(item.availability)) {
    const found = item.availability.some((entry) => entry?.available);
    if (found) {
      return true;
    }
  }

  if (Array.isArray(item.Media)) {
    const hasMedia = item.Media.some((media) => Array.isArray(media.Part) && media.Part.length > 0);
    if (hasMedia) {
      return true;
    }
  }

  return Boolean(item.ratingKey);
}

async function handleWatchlistRequest(req, res, url) {
  const token = url.searchParams.get('token') || env.PLEX_TOKEN;

  if (!token) {
    return sendJson(res, 400, { message: 'Kein Plex Token angegeben.' });
  }

  const params = new URLSearchParams({
    'X-Plex-Product': APP_PRODUCT,
    'X-Plex-Version': APP_VERSION,
    'X-Plex-Client-Identifier': CLIENT_IDENTIFIER,
    'X-Plex-Platform': 'web'
  });

  try {
    const response = await fetch(`${BASE_DISCOVER_URL}?${params.toString()}`, {
      headers: {
        'X-Plex-Token': token,
        Accept: 'application/json'
      }
    });

    if (!response.ok) {
      const detail = await response.text();
      return sendJson(res, response.status, {
        message: 'Plex Anfrage fehlgeschlagen.',
        detail
      });
    }

    const payload = await response.json();
    const items = payload?.MediaContainer?.Metadata ?? [];
    const available = [];
    const missing = [];

    items.forEach((item) => {
      const normalized = normalizeItem(item);
      if (isAvailable(item)) {
        available.push(normalized);
      } else {
        missing.push(normalized);
      }
    });

    return sendJson(res, 200, { available, missing });
  } catch (error) {
    console.error('Watchlist request failed', error);
    return sendJson(res, 500, { message: 'Interner Serverfehler', detail: error.message });
  }
}

async function serveStatic(req, res, filePath) {
  try {
    const fileStat = await stat(filePath);
    let finalPath = filePath;

    if (fileStat.isDirectory()) {
      finalPath = path.join(filePath, 'index.html');
    }

    const ext = path.extname(finalPath);
    const type = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    const stream = createReadStream(finalPath);
    stream.pipe(res);
    stream.on('error', () => {
      res.writeHead(500);
      res.end('Server Error');
    });
  } catch (error) {
    if (error.code === 'ENOENT') {
      const fallback = path.join(publicDir, 'index.html');
      const stream = createReadStream(fallback);
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] });
      stream.pipe(res);
    } else {
      res.writeHead(500);
      res.end('Server Error');
    }
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === 'GET' && url.pathname === '/api/watchlist') {
      return handleWatchlistRequest(req, res, url);
    }

    const filePath = sanitizePath(url.pathname);
    return serveStatic(req, res, filePath);
  } catch (error) {
    res.writeHead(500);
    res.end('Server Error');
  }
});

server.listen(port, () => {
  console.log(`Server läuft auf http://localhost:${port}`);
});
