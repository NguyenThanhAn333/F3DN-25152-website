import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

// Load .env and .env.local automatically for VPS / local Node deployments
for (const filename of ['.env', '.env.local']) {
  const filePath = path.join(process.cwd(), filename);
  if (!fs.existsSync(filePath)) continue;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const { default: handler } = await import('./index.js');

const PORT = Number(process.env.API_PORT || 3001);
const HOST = process.env.API_HOST || '127.0.0.1';

const server = http.createServer((req, res) => {
  handler(req, res).catch((err) => {
    console.error('[F3DN API Error]', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[F3DN API] Backend running at http://${HOST}:${PORT}`);
});
