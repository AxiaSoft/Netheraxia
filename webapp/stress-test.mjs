#!/usr/bin/env node
/**
 * Netheraxia stress test — simulates many concurrent users browsing the
 * deployed static site, and reports throughput + latency percentiles.
 *
 * Two modes:
 *   node webapp/stress-test.mjs --serve [--port 8090]
 *       Start a CDN-like static server over the deployed files
 *       (gzip, keep-alive, cache headers) — the thing under test.
 *
 *   node webapp/stress-test.mjs --vus 1200 --duration 20 --target http://127.0.0.1:8090
 *       Generate load: each virtual user repeatedly runs a full first-visit
 *       session (HTML + CSS + JS + config/auth scripts + all data JSONs).
 *
 * Typical run:
 *   node webapp/stress-test.mjs --serve &
 *   node webapp/stress-test.mjs --vus 1200 --duration 20 --ramp 8
 */
import http from 'node:http';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVED = ['index.html', 'assets', 'js', 'data'];

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : dflt;
};
const PORT = Number(opt('port', 8090));
const VUS = Number(opt('vus', 1000));
const DURATION = Number(opt('duration', 20));   // seconds at full load
const RAMP = Number(opt('ramp', 8));            // seconds ramping 0 -> VUs
const TARGET = opt('target', `http://127.0.0.1:${PORT}`);

/* ================= server mode ================= */
if (args.includes('--serve')) {
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2', '.ico': 'image/x-icon'
  };
  const files = new Map();
  const walk = (rel) => {
    const abs = path.join(ROOT, rel);
    const st = fs.statSync(abs);
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(abs)) walk(path.join(rel, name));
    } else {
      const ext = path.extname(rel).toLowerCase();
      const body = fs.readFileSync(abs);
      const compressible = ['.html', '.js', '.css', '.json', '.svg'].includes(ext);
      files.set('/' + rel.split(path.sep).join('/'), {
        body,
        gzip: compressible ? zlib.gzipSync(body, { level: 6 }) : null,
        type: MIME[ext] || 'application/octet-stream',
        immutable: rel.startsWith('assets' + path.sep)   // hashed filenames
      });
    }
  };
  for (const entry of SERVED) {
    const abs = path.join(ROOT, entry);
    if (fs.existsSync(abs)) walk(entry);
  }

  http.createServer((req, res) => {
    let url = req.url.split('?')[0];
    if (url === '/') url = '/index.html';
    const f = files.get(url);
    if (!f) { res.writeHead(404); res.end('not found'); return; }
    const headers = {
      'Content-Type': f.type,
      'Cache-Control': f.immutable
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=0, must-revalidate',
      'Connection': 'keep-alive'
    };
    if (f.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      res.end(f.gzip);
    } else {
      res.writeHead(200, headers);
      res.end(f.body);
    }
  }).listen(PORT, '0.0.0.0', () => {
    console.log(JSON.stringify({ serving: SERVED, files: files.size, port: PORT }));
  });
} else {
  /* ================= load-generator mode ================= */
  const agent = new http.Agent({ keepAlive: true, maxSockets: VUS });
  const latencies = [];      // ms per request
  let requests = 0, errors = 0, bytes = 0;
  const statusCounts = {};

  function get(pathName) {
    return new Promise((resolve) => {
      const t0 = process.hrtime.bigint();
      const req = http.request(
        { host: '127.0.0.1', port: Number(new URL(TARGET).port) || 80, path: pathName, agent, method: 'GET' },
        (res) => {
          let size = 0;
          res.on('data', (c) => { size += c.length; });
          res.on('end', () => {
            const ms = Number(process.hrtime.bigint() - t0) / 1e6;
            requests += 1;
            bytes += size;
            statusCounts[res.statusCode] = (statusCounts[res.statusCode] || 0) + 1;
            if (res.statusCode >= 400) errors += 1;
            latencies.push(ms);
            resolve();
          });
        }
      );
      req.on('error', () => { errors += 1; resolve(); });
      req.setTimeout(15000, () => { req.destroy(); });
      req.end();
    });
  }

  async function discoverAssets() {
    const html = await new Promise((resolve) => {
      http.get(TARGET + '/', (res) => {
        let b = '';
        res.on('data', (c) => (b += c));
        res.on('end', () => resolve(b));
      }).on('error', () => resolve(''));
    });
    const assets = ['/', ...[...html.matchAll(/(?:src|href)="\.?(\/[^"]+)"/g)].map((m) => m[1])];
    // a full first-visit session also pulls every data file
    for (const f of ['status', 'texts', 'teams', 'rules', 'images']) assets.push('/data/' + f + '.json');
    return [...new Set(assets.filter((a) => a.startsWith('/')))];
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function virtualUser(paths, endAt) {
    while (Date.now() < endAt) {
      for (const p of paths) await get(p);   // one full page session
      await sleep(120 + Math.random() * 250); // think time between pages
    }
  }

  const assets = await discoverAssets();
  console.error('session assets: ' + assets.length + ' requests/user: ' + assets.join(' '));

  const startAt = Date.now();
  const rampMs = RAMP * 1000;
  const endAt = startAt + rampMs + DURATION * 1000;
  const launched = [];
  for (let i = 0; i < VUS; i++) {
    // linear ramp: user i starts at (i / VUS) * rampMs
    const delay = (i / VUS) * rampMs;
    launched.push((async () => {
      await sleep(delay);
      await virtualUser(assets, endAt);
    })());
  }
  const mark = Date.now();
  await Promise.all(launched);
  const wall = (Date.now() - startAt) / 1000;

  latencies.sort((a, b) => a - b);
  const pct = (p) => latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))] || 0;
  console.log(JSON.stringify({
    vus: VUS, ramp_s: RAMP, duration_s: DURATION, wall_s: Math.round(wall * 10) / 10,
    requests, rps: Math.round(requests / wall), errors, statusCounts,
    bytes_served_mb: Math.round(bytes / 1048576 * 10) / 10,
    latency_ms: {
      p50: Math.round(pct(50) * 10) / 10,
      p95: Math.round(pct(95) * 10) / 10,
      p99: Math.round(pct(99) * 10) / 10,
      max: Math.round((latencies[latencies.length - 1] || 0) * 10) / 10
    }
  }, null, 2));
  agent.destroy();
}
