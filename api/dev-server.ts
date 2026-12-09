import http from 'node:http';
import handler from './index.js';

const PORT = Number(process.env.API_PORT || 3001);

const server = http.createServer((req, res) => {
  handler(req, res).catch((err) => {
    console.error('[F3DN API Error]', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`[F3DN API] Backend running at http://localhost:${PORT}`);
});
