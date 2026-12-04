// Au revoir - house / server: the static files of the repository plus the album composer.
//   node house/server/server.mjs [port]        -> http://127.0.0.1:8300/app/   (the house alone: /house/)
//
//   GET  /api/health   { ai: 'api' | 'claude-cli' | null, model }
//   POST /api/compose  the request of house/memory/pipeline.js -> { albums: [...] } (house/server/prompt.mjs)
//
// Which Claude answers (AUREVOIR_AI = api | cli | off overrides):
//   api         ANTHROPIC_API_KEY is set (environment or .env): the Anthropic SDK. The path for a deployed service.
//               Needs `npm install` in this folder.
//   claude-cli  no key, but the `claude` command is signed in on this machine: a headless call on that subscription.
//               For local development only: a subscription login is personal and must not serve other users.
// Keys stay here: the browser only ever talks to /api. Dotfiles (.env, .git) are never served.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { SYSTEM, SCHEMA, toContent } from './prompt.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no .env */ }
const PORT = Number(process.argv[2]) || 8300, MODEL = process.env.AUREVOIR_MODEL || 'claude-opus-5-5';
const hasCli = () => spawnSync('claude', ['--version'], { stdio: 'ignore' }).status === 0;
const MODE = ({ api: 'api', cli: 'claude-cli', off: null })[process.env.AUREVOIR_AI]
  ?? (process.env.AUREVOIR_AI ? null : process.env.ANTHROPIC_API_KEY ? 'api' : hasCli() ? 'claude-cli' : null);

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

// ---- Claude through the Anthropic SDK -------------------------------------------------------------------------------
let Anthropic, client;
async function viaApi(content) {
  Anthropic ??= (await import('@anthropic-ai/sdk').catch(() => { throw new HttpError(503, 'run `npm install` in house/server to use the API'); })).default;
  client ??= new Anthropic();
  let res;
  try {
    res = await client.beta.messages.create({
      model: MODEL, max_tokens: 16000, system: SYSTEM,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',   // a policy decline is retried on a fallback model in the same call
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(401, 'the API key was rejected');
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'rate limited: try again shortly');
    if (e instanceof Anthropic.APIError) throw new HttpError(502, `Claude API error ${e.status ?? ''}: ${e.message}`);
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new HttpError(422, 'the model declined this request');
  if (res.stop_reason === 'max_tokens') throw new HttpError(502, 'the answer was cut off (max_tokens)');
  const text = res.content.find((b) => b.type === 'text')?.text;
  if (!text) throw new HttpError(502, 'the model returned no text');
  return { data: JSON.parse(text), usage: { input: res.usage.input_tokens, output: res.usage.output_tokens } };
}

// ---- Claude through the local `claude` command (development) --------------------------------------------------------
function viaCli(content) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }; delete env.ANTHROPIC_API_KEY;
    const p = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--json-schema', JSON.stringify(SCHEMA),
      '--system-prompt', SYSTEM, '--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', '--setting-sources', '', '--model', MODEL],
      { cwd: os.tmpdir(), env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => { p.kill(); reject(new HttpError(504, 'the claude command timed out')); }, 240e3);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(timer); reject(new HttpError(503, `could not start claude: ${e.message}`)); });
    p.on('close', () => {
      clearTimeout(timer);
      let result = null;
      for (const line of out.split('\n')) { try { const o = JSON.parse(line); if (o.type === 'result') result = o; } catch { /* not a JSON line */ } }
      const u = result?.usage ?? {};
      if (result?.structured_output && !result.is_error) resolve({ data: result.structured_output, usage: { input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), output: u.output_tokens ?? 0 } });
      else reject(new HttpError(502, `claude gave no structured answer: ${String(result?.result ?? err).slice(0, 300)}`));
    });
    p.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n');
  });
}

// ---- HTTP -----------------------------------------------------------------------------------------------------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.glb': 'model/gltf-binary', '.md': 'text/plain; charset=utf-8' };
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
function readBody(req, limit = 40 * 2 ** 20) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); req.on('error', reject);
  });
}
function serveFile(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') { res.writeHead(302, { location: '/app/' + url.search }); return res.end(); }
  if (rel.split('/').some((s) => s.startsWith('.') || s === 'node_modules')) { res.writeHead(404); return res.end(); }
  let file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(404); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!rel.endsWith('/')) { res.writeHead(302, { location: rel + '/' + url.search }); return res.end(); }
    file = path.join(file, 'index.html');
  }
  fs.readFile(file, (e, data) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/health') return json(res, 200, { ai: MODE, model: MODE ? MODEL : null });
    if (url.pathname === '/api/compose' && req.method === 'POST') {
      if (!MODE) throw new HttpError(503, 'no composer is configured');
      const body = JSON.parse(await readBody(req)), t0 = Date.now();
      if (!Array.isArray(body.moments) || !body.moments.length) throw new HttpError(400, 'moments is required');
      const { data, usage } = await (MODE === 'api' ? viaApi : viaCli)(toContent(body)), photos = body.moments.flatMap((m) => m.photos);
      console.log(`compose: ${body.moments.length} moments, ${photos.length} photos (${photos.filter((p) => p.image).length} seen) -> ${data.albums?.length ?? 0} albums via ${MODE} in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${usage.input} tokens in / ${usage.output} out`);
      return json(res, 200, data);
    }
    if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'unknown endpoint');
    serveFile(req, res, url);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    json(res, e instanceof HttpError ? e.status : 500, { error: e instanceof HttpError ? e.message : 'internal error' });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Au revoir (house + composer: ${MODE ?? 'rule only'}): http://127.0.0.1:${PORT}/app/   house alone: http://127.0.0.1:${PORT}/house/`));
