// Bot logic: find empty slots, pick clients by the anti-abuse rules, talk to the owner and the clients.
const crm = require('./crm');
const { T } = require('./texts');

const RETURN_AFTER_DAYS = () => Number(process.env.RETURN_AFTER_DAYS || 45);
const OFFER_COOLDOWN_DAYS = () => Number(process.env.OFFER_COOLDOWN_DAYS || 180);
const MAX_OFFERS = () => Number(process.env.MAX_OFFERS || 6);

let send = () => {};          // set by server: send(partyKey, msg)
let st;                       // bot state

function reset() {
  crm.reset();
  st = {
    proposal: null,           // { slots, candidates, bonus, status: pending|sent|skipped }
    ownerAwait: null,         // 'bonus' while waiting for a new bonus
    offers: {},               // clientId -> { slot, status: sent|choosing|booked|declined|stopped, alts }
    stats: { sent: 0, booked: 0, revenue: 0 },
  };
}

const fmtTime = h => String(h).padStart(2, '0') + ':00';
function dateStr(iso) { const [, m, d] = iso.split('-').map(Number); return `${d} ${T().months[m - 1]}`; }
const slotView = s => ({ time: fmtTime(s.hour), master: crm.master(s.masterId).name });

function bonusText(b) { return b.type === 'pct' ? T().bonusPct(b.value) : T().bonusTng(b.value); }
function parseBonus(text) {
  const t = text.replace(/\s/g, '');
  let m = t.match(/^(\d{1,2})%$/) || t.match(/^-?(\d{1,2})%/);
  if (m) return { type: 'pct', value: Number(m[1]) };
  m = t.match(/^(\d{3,6})(₸|тг|тенге|kzt)?$/i);
  if (m) return { type: 'tng', value: Number(m[1]) };
  return null;
}
function defaultBonus() { return parseBonus(process.env.BONUS || '10%') || { type: 'pct', value: 10 }; }

// --- Rules -------------------------------------------------------------
function eligibleClients() {
  const s = crm.get();
  return s.clients.filter(c =>
    !c.optOut &&
    crm.daysSince(c.lastVisit) >= RETURN_AFTER_DAYS() &&
    (!c.lastOfferAt || crm.daysSince(c.lastOfferAt) >= OFFER_COOLDOWN_DAYS()) &&
    !s.appointments.some(a => a.clientId === c.id && a.date >= s.today)
  ).sort((a, b) => (b.demo ? 1 : 0) - (a.demo ? 1 : 0) || crm.daysSince(a.lastVisit) - crm.daysSince(b.lastVisit))
   .slice(0, MAX_OFFERS());
}
// Prefer a free slot with the client's usual barber that nobody else was offered yet,
// then any slot not offered yet, then (more clients than slots) the usual barber's slot again.
function slotFor(c, slots, taken) {
  const free = slots.filter(s => crm.isFree(s));
  return free.find(s => s.masterId === c.masterId && !taken.has(s)) || free.find(s => !taken.has(s))
    || free.find(s => s.masterId === c.masterId) || free[0];
}

// --- Owner side ---------------------------------------------------------
function scan() {
  const s = crm.get();
  const t = T();
  const w = crm.weekday(s.day);
  if (!crm.isWeekday(s.day)) return send('owner', t.ownerNoSlots(t.dayOn[w]));
  const slots = crm.freeSlots(s.day);
  if (!slots.length) return send('owner', t.ownerNoSlots(t.dayOn[w]));
  const candidates = eligibleClients();
  if (!candidates.length) return send('owner', t.ownerNoClients(t.dayOn[w]));
  st.proposal = { slots, candidates: candidates.map(c => c.id), bonus: st.proposal?.bonus || defaultBonus(), status: 'pending' };
  sendProposal();
}

function sendProposal() {
  const s = crm.get(); const t = T(); const p = st.proposal;
  send('owner', t.ownerProposal({
    dayOn: t.dayOn[crm.weekday(s.day)], dateStr: dateStr(s.day),
    slots: p.slots.map(slotView), n: p.candidates.length, bonus: bonusText(p.bonus),
    potential: Math.min(p.slots.length, p.candidates.length) * s.business.avgTicket, rules: t.rules,
  }));
}

function sendOffers() {
  const s = crm.get(); const t = T(); const p = st.proposal;
  p.status = 'sent';
  let n = 0;
  const taken = new Set();
  for (const id of p.candidates) {
    const c = crm.client(id);
    const slot = slotFor(c, p.slots, taken);
    if (!slot) continue;
    taken.add(slot);
    c.lastOfferAt = s.today;
    st.offers[id] = { slot, status: 'sent', alts: [] };
    const v = slotView(slot);
    send(id, t.clientOffer({ name: c.name, biz: s.business.name, dayIn: t.dayIn[crm.weekday(slot.date)], time: v.time, master: v.master, bonus: bonusText(p.bonus) }));
    n++;
  }
  st.stats.sent += n;
  send('owner', t.ownerSent(n));
}

function onOwner(text) {
  const t = T(); const raw = text.trim(); const low = raw.toLowerCase();
  if (st.ownerAwait === 'bonus') {
    const b = parseBonus(raw);
    if (!b) return send('owner', t.ownerBadBonus);
    st.ownerAwait = null; st.proposal.bonus = b;
    return sendProposal();
  }
  if (/^(окна|окно|slots?|scan|старт|start)$/.test(low)) return scan();
  if (/^(итог|итоги|summary|stats?)$/.test(low)) return send('owner', t.ownerSummary(st.stats));
  const p = st.proposal;
  if (p && p.status === 'pending') {
    if (/^(1|отправить|send)$/.test(low)) return sendOffers();
    if (/^(2|изменить бонус|change bonus)$/.test(low)) { st.ownerAwait = 'bonus'; return send('owner', t.ownerAskBonus); }
    if (/^(3|пропустить|skip)$/.test(low)) { p.status = 'skipped'; return send('owner', t.ownerSkipped); }
  }
  if (p && p.status === 'sent' && /^[123]$/.test(low)) return send('owner', t.ownerAlreadySent);
  return send('owner', t.ownerHelp);
}

// --- Client side --------------------------------------------------------
function bookFor(c, slot) {
  const s = crm.get(); const t = T(); const o = st.offers[c.id];
  if (!crm.book(slot, c)) return false;
  o.status = 'booked'; o.slot = slot;
  st.stats.booked++; st.stats.revenue += s.business.avgTicket;
  const v = slotView(slot); const w = crm.weekday(slot.date);
  send(c.id, t.clientBooked({ dayOn: t.dayOn[w], dateStr: dateStr(slot.date), time: v.time, master: v.master, bonus: bonusText(st.proposal.bonus), address: s.business.address }));
  const filled = st.proposal.slots.filter(x => !crm.isFree(x)).length;
  send('owner', t.ownerBooked({ name: c.name, dayShort: t.dayShort[w], time: v.time, master: v.master, filled, total: st.proposal.slots.length, revenue: st.stats.revenue }));
  return true;
}

function offerAlternatives(c, taken) {
  const t = T(); const o = st.offers[c.id];
  const alts = st.proposal.slots.filter(s => crm.isFree(s) && !(s === o.slot && taken)).slice(0, 3);
  if (!alts.length) { o.status = 'declined'; return send(c.id, t.clientNoAlternatives); }
  o.status = 'choosing'; o.alts = alts;
  send(c.id, t.clientAlternatives(t.dayIn[crm.weekday(alts[0].date)], alts.map(slotView), taken));
}

function onClient(c, text) {
  const t = T(); const low = text.trim().toLowerCase();
  const o = st.offers[c.id];
  if (/^(стоп|stop|отписаться|unsubscribe)$/.test(low)) {
    c.optOut = true; if (o) o.status = 'stopped';
    send(c.id, t.clientStopped);
    return send('owner', t.ownerStopped(c.name));
  }
  if (!o) return send(c.id, t.unknown);
  if (o.status === 'booked') return send(c.id, t.clientDone);
  if (o.status === 'choosing') {
    const i = Number(low) - 1;
    const slot = o.alts[i];
    if (!slot) return send(c.id, t.clientAlternatives(t.dayIn[crm.weekday(o.alts[0].date)], o.alts.map(slotView), false));
    if (!bookFor(c, slot)) return offerAlternatives(c, true);
    return;
  }
  if (/^(1|записаться.*|book.*)$/.test(low)) { if (!bookFor(c, o.slot)) offerAlternatives(c, true); return; }
  if (/^(2|другое время|another time)$/.test(low)) return offerAlternatives(c, false);
  if (/^(3|не сейчас|not now)$/.test(low)) { o.status = 'declined'; send(c.id, t.clientLater); return send('owner', t.ownerDeclined(c.name)); }
  const v = slotView(o.slot); const s = crm.get();
  const again = t.clientOffer({ name: c.name, biz: s.business.name, dayIn: t.dayIn[crm.weekday(o.slot.date)], time: v.time, master: v.master, bonus: bonusText(st.proposal.bonus) });
  send(c.id, { ...again, body: t.clientRepeat });
}

// Entry point for every incoming message. party = 'owner' | clientId
function onMessage(party, text) {
  if (party === 'owner') return onOwner(text);
  const c = crm.client(party);
  if (c) return onClient(c, text);
}

module.exports = {
  reset, scan, onMessage,
  setSender: fn => { send = fn; },
  state: () => st,
};
