// Delivery channels: sim (only the local simulator), twilio (WhatsApp Sandbox), meta (WhatsApp Cloud API).
// Every message is also kept in the chat log, so the simulator page mirrors the real WhatsApp chats.
const { normPhone } = require('./env');
const { renderText } = require('./texts');

const MODE = () => (process.env.CHANNEL || 'sim').toLowerCase();
const log = {};                                     // partyKey -> [{dir, text, options, footer, at, err}]
const push = (party, m) => { (log[party] ||= []).push({ ...m, at: new Date().toISOString() }); };

async function twilioSend(phone, msg) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  const from = 'whatsapp:+' + normPhone(process.env.TWILIO_WHATSAPP_FROM || '14155238886');
  const body = new URLSearchParams({ From: from, To: 'whatsapp:+' + phone, Body: renderText(msg) });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST', body,
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Twilio ${r.status}: ${j.code || ''} ${j.message || ''}`.trim());
  return j.sid;
}

async function metaSend(phone, msg) {
  const url = `https://graph.facebook.com/${process.env.META_API_VERSION || 'v25.0'}/${process.env.META_PHONE_NUMBER_ID}/messages`;
  const opts = msg.options || [];
  // WhatsApp reply buttons: up to 3, titles up to 20 characters
  const asButtons = opts.length > 0 && opts.length <= 3 && opts.every(o => o.title.length <= 20);
  const payload = asButtons ? {
    messaging_product: 'whatsapp', to: phone, type: 'interactive',
    interactive: {
      type: 'button', body: { text: msg.body.slice(0, 1024) },
      ...(msg.footer ? { footer: { text: msg.footer.slice(0, 60) } } : {}),
      action: { buttons: opts.map(o => ({ type: 'reply', reply: { id: o.id, title: o.title } })) },
    },
  } : { messaging_product: 'whatsapp', to: phone, type: 'text', text: { body: renderText(msg) } };
  const r = await fetch(url, {
    method: 'POST', body: JSON.stringify(payload),
    headers: { Authorization: 'Bearer ' + process.env.META_ACCESS_TOKEN, 'Content-Type': 'application/json' },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Meta ${r.status}: ${j.error?.code || ''} ${j.error?.message || ''}`.trim());
  return j.messages?.[0]?.id;
}

// phoneOf(party) returns the real phone or null (fake clients only live in the simulator).
function makeSender(phoneOf) {
  return (party, msg) => {
    const entry = { dir: 'out', text: msg.body, options: msg.options, footer: msg.footer };
    push(party, entry);
    const phone = phoneOf(party);
    const mode = MODE();
    if (mode === 'sim' || !phone) return;
    const fn = mode === 'twilio' ? twilioSend : mode === 'meta' ? metaSend : null;
    if (!fn) return;
    fn(phone, msg).then(id => { entry.delivered = id || true; })
      .catch(e => { entry.err = e.message; console.error(`[send ${party}]`, e.message); });
  };
}

// Twilio without a public URL: poll the Messages API for incoming WhatsApp messages.
function startTwilioPolling(onIncoming) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  const to = 'whatsapp:+' + normPhone(process.env.TWILIO_WHATSAPP_FROM || '14155238886');
  const seen = new Set();
  const started = Date.now() - 5000;
  const auth = 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64');
  let warned = false;
  const tick = async () => {
    try {
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json?To=${encodeURIComponent(to)}&PageSize=20`, { headers: { Authorization: auth } });
      const j = await r.json();
      if (!r.ok) throw new Error(`Twilio ${r.status}: ${j.message || ''}`);
      warned = false;
      const fresh = (j.messages || [])
        .filter(m => m.direction === 'inbound' && !seen.has(m.sid) && new Date(m.date_created).getTime() >= started)
        .reverse();
      for (const m of fresh) { seen.add(m.sid); onIncoming(m.from, m.body || ''); }
    } catch (e) { if (!warned) { console.error('[twilio poll]', e.message); warned = true; } }
    setTimeout(tick, 2500);
  };
  tick();
}

module.exports = { MODE, log, push, makeSender, startTwilioPolling, clear: () => { for (const k in log) delete log[k]; } };
