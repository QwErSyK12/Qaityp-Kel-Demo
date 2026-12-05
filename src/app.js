// Glue between the bot, the CRM and the channels. Used by the server and by the standalone web demo.
const { normPhone } = require('./env');
const crm = require('./crm');
const bot = require('./bot');
const ch = require('./channels');

function phoneOf(party) {
  if (party === 'owner') return crm.get().business.ownerPhone || null;
  return crm.client(party)?.phone || null;
}
function partyOf(phone) {
  const n = normPhone(phone);
  if (!n) return null;
  if (n === crm.get().business.ownerPhone) return 'owner';
  return crm.clientByPhone(n)?.id || null;
}

function init() { bot.setSender(ch.makeSender(phoneOf)); bot.reset(); }
function reset() { ch.clear(); bot.reset(); }

function incoming(party, text, source) {
  ch.push(party, { dir: 'in', text, source });
  try { bot.onMessage(party, text); } catch (e) { console.error('[bot]', e); }
}
function incomingFromPhone(phone, text) {
  const party = partyOf(phone);
  if (!party) { console.log(`[in] unknown number ${normPhone(phone)}: ${text}`); return; }
  console.log(`[in] ${party}: ${text}`);
  incoming(party, text, 'whatsapp');
}

function stateJson() {
  const s = crm.get(); const b = bot.state();
  const after = Number(process.env.RETURN_AFTER_DAYS || 45), cool = Number(process.env.OFFER_COOLDOWN_DAYS || 180);
  return {
    mode: ch.MODE(), lang: (process.env.LANG_BOT || 'ru').toLowerCase(),
    business: { name: s.business.name, ownerName: s.business.ownerName, ownerPhone: !!s.business.ownerPhone },
    day: s.day, hours: s.hours, masters: s.masters,
    appointments: s.appointments.filter(a => a.date === s.day).map(a => ({ hour: a.hour, masterId: a.masterId, clientName: a.clientName, via: a.via })),
    clients: s.clients.map(c => ({
      id: c.id, name: c.name, daysAgo: crm.daysSince(c.lastVisit), real: !!c.phone, offered: !!b.offers[c.id], status: b.offers[c.id]?.status || null,
      reason: c.optOut ? 'stop' : crm.daysSince(c.lastVisit) < after ? 'recent'
        : (c.lastOfferAt && crm.daysSince(c.lastOfferAt) < cool) ? 'cool' : 'ok',
    })),
    proposal: b.proposal && { status: b.proposal.status, slots: b.proposal.slots.length, candidates: b.proposal.candidates.length },
    stats: b.stats, chats: ch.log,
  };
}

module.exports = { init, reset, incoming, incomingFromPhone, stateJson, scan: () => bot.scan() };
