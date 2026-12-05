// Qaityp Kel bot server: simulator page + API + webhooks (Twilio, Meta).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { loadEnv } = require('./env');
loadEnv();
const crm = require('./crm');
const ch = require('./channels');
const app = require('./app');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, '..', 'public');
app.init();

const readBody = req => new Promise(res => { let d = ''; req.on('data', c => d += c); req.on('end', () => res(d)); });
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(PUBLIC, 'index.html')));
    }
    if (req.method === 'GET' && url.pathname === '/logo.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      return res.end(fs.readFileSync(path.join(PUBLIC, 'logo.svg')));
    }
    if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, app.stateJson());
    if (req.method === 'POST' && url.pathname === '/api/scan') { app.scan(); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && url.pathname === '/api/reset') { app.reset(); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && url.pathname === '/api/say') {
      const { party, text } = JSON.parse(await readBody(req) || '{}');
      if (!party || !text) return json(res, 400, { error: 'party and text required' });
      app.incoming(party, String(text), 'simulator');
      return json(res, 200, { ok: true });
    }
    // Twilio webhook (if you expose the server with a tunnel); polling works without it.
    if (req.method === 'POST' && url.pathname === '/twilio') {
      const p = new URLSearchParams(await readBody(req));
      app.incomingFromPhone(p.get('From'), p.get('Body') || '');
      res.writeHead(200, { 'Content-Type': 'text/xml' });
      return res.end('<Response></Response>');
    }
    // Meta WhatsApp Cloud API webhook
    if (url.pathname === '/meta') {
      if (req.method === 'GET') {
        const ok = url.searchParams.get('hub.verify_token') === process.env.META_VERIFY_TOKEN;
        res.writeHead(ok ? 200 : 403); return res.end(ok ? url.searchParams.get('hub.challenge') : 'forbidden');
      }
      const body = JSON.parse(await readBody(req) || '{}');
      for (const e of body.entry || []) for (const c of e.changes || []) for (const m of c.value?.messages || []) {
        const text = m.type === 'interactive' ? (m.interactive.button_reply?.id || m.interactive.list_reply?.id)
          : m.type === 'button' ? m.button?.text : m.text?.body;
        if (text) app.incomingFromPhone(m.from, text);
      }
      res.writeHead(200); return res.end('ok');
    }
    res.writeHead(404); res.end('not found');
  } catch (e) {
    console.error(e); json(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  const s = crm.get();
  console.log(`Qaityp Kel bot: http://localhost:${PORT}`);
  console.log(`Channel: ${ch.MODE()} · language: ${process.env.LANG_BOT || 'ru'} · target day: ${s.day}`);
  if (ch.MODE() !== 'sim') {
    console.log(`Owner phone: ${s.business.ownerPhone ? 'set' : 'NOT SET (OWNER_PHONE)'} · demo client phone: ${crm.client('c1').phone ? 'set' : 'NOT SET (DEMO_CLIENT_PHONE)'}`);
  }
  if (ch.MODE() === 'twilio') {
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) console.log('!! TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN are missing in .env');
    else { ch.startTwilioPolling(app.incomingFromPhone); console.log('Listening for WhatsApp replies (Twilio polling every 2.5 s)'); }
  }
});
