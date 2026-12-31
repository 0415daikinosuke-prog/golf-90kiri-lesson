// ローカル確認用サーバー。docs/ を配信し、Apps Script の代わりに /mock で申込を受ける。
// 使い方: node dev/server.js   →  http://127.0.0.1:4173
// 環境変数 MOCK_ACCEPTING=OFF で受付停止、MOCK_CAPACITY=1 で定員を変えて締切の挙動を確認できる。
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'docs');
const PORT = Number(process.env.PORT || 4173);
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };
const capacity = Number(process.env.MOCK_CAPACITY || 5);
const accepting = (process.env.MOCK_ACCEPTING || 'ON') === 'ON';
const apps = [];

const send = (res, code, body, type) => {
  res.writeHead(code, { 'Content-Type': (type || 'application/json') + '; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/config.json') {
    return send(res, 200, { endpoint: '/mock', accepting: true, stripeUrl: '' });
  }
  if (url.pathname === '/mock') {
    const remaining = Math.max(capacity - apps.length, 0);
    if (req.method === 'GET') return send(res, 200, { accepting, capacity, remaining, full: remaining === 0 });
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (!accepting) return send(res, 200, { ok: false, reason: 'closed' });
      if (remaining === 0) return send(res, 200, { ok: false, reason: 'full' });
      apps.push(JSON.parse(body));
      console.log('申込を受信:', apps[apps.length - 1]);
      send(res, 200, { ok: true, stripeUrl: process.env.MOCK_STRIPE || '', remaining: remaining - 1 });
    });
    return;
  }
  if (url.pathname === '/mock/list') return send(res, 200, apps);
  const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(ROOT)) return send(res, 403, 'forbidden', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'not found', 'text/plain');
    send(res, 200, buf, TYPES[path.extname(file)] || 'application/octet-stream');
  });
}).listen(PORT, '127.0.0.1', () => console.log('http://127.0.0.1:' + PORT));
