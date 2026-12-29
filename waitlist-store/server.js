const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'change-me';
const MONGODB_URI = process.env.MONGODB_URI;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
const PUBLIC = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };

if (!process.env.VERCEL) fs.mkdirSync(DATA, { recursive: true });

let mongoDb;
const getDb = () => mongoDb ||= require('mongodb').MongoClient.connect(MONGODB_URI)
  .then((c) => c.db(process.env.MONGODB_DB || 'waitlist'))
  .catch((e) => { mongoDb = undefined; throw e; });

const store = MONGODB_URI ? {
  name: 'mongodb',
  async insert(table, row) { await (await getDb()).collection(table).insertOne({ ...row }); },
  async all(table) { return (await getDb()).collection(table).find({}, { projection: { _id: 0 } }).sort({ created_at: 1 }).limit(100000).toArray(); },
} : SUPABASE_URL && SUPABASE_KEY ? {
  name: 'supabase',
  async insert(table, row) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(row) });
    if (!r.ok) throw new Error(`supabase ${r.status}: ${await r.text()}`);
  },
  async all(table) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&order=created_at.asc&limit=100000`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!r.ok) throw new Error(`supabase ${r.status}: ${await r.text()}`);
    return r.json();
  },
} : {
  name: 'local-file',
  async insert(table, row) { fs.appendFileSync(path.join(DATA, `${table}.jsonl`), JSON.stringify(row) + '\n'); },
  async all(table) {
    const f = path.join(DATA, `${table}.jsonl`);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  },
};

const s = (v, n = 300) => (v == null ? null : String(v).trim().slice(0, n) || null);
const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
const readBody = (req) => new Promise((resolve, reject) => {
  if (req.body !== undefined) return resolve(typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});
  let d = '';
  req.on('data', (c) => { d += c; if (d.length > 50000) { reject(new Error('too large')); req.destroy(); } });
  req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } });
});

const attribution = (b) => ({
  session_id: s(b.session_id, 64), product: s(b.product, 64), variant: s(b.variant, 32), price: Number(b.price) || null,
  utm_source: s(b.utm_source), utm_medium: s(b.utm_medium), utm_campaign: s(b.utm_campaign), utm_content: s(b.utm_content), utm_term: s(b.utm_term),
  fbclid: s(b.fbclid), device: s(b.device, 20),
});

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || '');
const phoneOk = (p) => /^[6-9]\d{9}$/.test(p || '');
const pinOk = (p) => /^[1-9]\d{5}$/.test(p || '');

async function api(req, res, url) {
  const route = `${req.method} ${url.pathname}`;
  if (route === 'POST /api/event') {
    const b = await readBody(req);
    if (!b.session_id || !b.event) return json(res, 400, { error: 'bad request' });
    await store.insert('events', { created_at: new Date().toISOString(), event: s(b.event, 64), meta: b.meta ? JSON.stringify(b.meta).slice(0, 1000) : null, ...attribution(b) });
    return json(res, 200, { ok: true });
  }
  if (route === 'POST /api/checkout-intent') {
    const b = await readBody(req);
    const errors = {};
    if (!s(b.name)) errors.name = 'Required';
    if (!phoneOk(b.phone)) errors.phone = 'Enter a valid 10-digit mobile number';
    if (!s(b.address)) errors.address = 'Required';
    if (!s(b.city)) errors.city = 'Required';
    if (!s(b.state)) errors.state = 'Required';
    if (!pinOk(b.pincode)) errors.pincode = 'Enter a valid 6-digit pincode';
    if (!b.consent) errors.consent = 'Please accept to continue';
    if (Object.keys(errors).length) return json(res, 422, { errors });
    await store.insert('leads', {
      created_at: new Date().toISOString(), kind: 'checkout_intent', name: s(b.name), phone: s(b.phone, 10), email: null,
      address: s(b.address, 500), city: s(b.city), state: s(b.state), pincode: s(b.pincode, 6), quantity: Number(b.quantity) || 1, survey: null, ...attribution(b),
    });
    return json(res, 200, { ok: true });
  }
  if (route === 'POST /api/waitlist') {
    const b = await readBody(req);
    if (!emailOk(b.email) && !phoneOk(b.phone)) return json(res, 422, { errors: { email: 'Enter a valid email or WhatsApp number' } });
    await store.insert('leads', {
      created_at: new Date().toISOString(), kind: 'waitlist', name: null, phone: phoneOk(b.phone) ? b.phone : null, email: emailOk(b.email) ? s(b.email).toLowerCase() : null,
      address: null, city: null, state: null, pincode: null, quantity: null, survey: s(b.survey, 500), ...attribution(b),
    });
    return json(res, 200, { ok: true });
  }
  if (route === 'GET /api/stats') {
    if (url.searchParams.get('key') !== ADMIN_KEY) return json(res, 401, { error: 'unauthorized' });
    const [events, leads] = await Promise.all([store.all('events'), store.all('leads')]);
    return json(res, 200, { store: store.name, events, leads });
  }
  return json(res, 404, { error: 'not found' });
}

async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    let p = url.pathname === '/' ? '/index.html' : url.pathname === '/admin' ? '/admin.html' : url.pathname;
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: 'server error' });
    else res.end();
  }
}

// Vercel invokes the exported handler; listen() is only for local development.
module.exports = handler;

if (!process.env.VERCEL) {
  http.createServer(handler).listen(PORT, () => console.log(`Store: http://localhost:${PORT}  |  Admin: http://localhost:${PORT}/admin?key=<ADMIN_KEY>  |  storage: ${store.name}`));
}
