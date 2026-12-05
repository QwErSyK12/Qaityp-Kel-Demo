// Test CRM: one barbershop, three barbers, one working day, a client base.
// A real adapter (YCLIENTS / Altegio) would implement the same functions.
const { normPhone } = require('./env');

const DAY_MS = 24 * 3600 * 1000;
const HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

// Current date in Almaty, as YYYY-MM-DD
function almatyToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' }).format(new Date());
}
function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function weekday(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay(); } // 0 = Sun
function isWeekday(iso) { const w = weekday(iso); return w >= 1 && w <= 5; }

// The day the bot fills: today (if TARGET_DAY=today and it's a weekday) or the next weekday.
function targetDay() {
  const today = almatyToday();
  if ((process.env.TARGET_DAY || 'next') === 'today' && isWeekday(today)) return today;
  let d = addDays(today, 1);
  while (!isWeekday(d)) d = addDays(d, 1);
  return d;
}

let state;

function reset() {
  const lang = (process.env.LANG_BOT || 'ru').toLowerCase();
  const en = lang === 'en';
  const day = targetDay();
  const today = almatyToday();
  const ago = n => addDays(today, -n);

  const masters = en
    ? [{ id: 'm1', name: 'Arman' }, { id: 'm2', name: 'Timur' }, { id: 'm3', name: 'Yerlan' }]
    : [{ id: 'm1', name: 'Арман' }, { id: 'm2', name: 'Тимур' }, { id: 'm3', name: 'Ерлан' }];

  // Empty cells on the target day: [masterId, hour]
  const EMPTY = [['m1', 14], ['m1', 17], ['m2', 11], ['m2', 15], ['m3', 16]];
  const regulars = en
    ? ['Aidos', 'Marat', 'Bekzat', 'Olzhas', 'Dias', 'Erbol', 'Kanat', 'Azamat', 'Serik', 'Timur K.', 'Nursultan', 'Arman S.', 'Yerzhan', 'Dauren', 'Samat', 'Ilyas', 'Madi', 'Zhan', 'Alisher', 'Beibit', 'Askar', 'Rustem', 'Miras', 'Adil', 'Talgat']
    : ['Айдос', 'Марат', 'Бекзат', 'Олжас', 'Диас', 'Ербол', 'Канат', 'Азамат', 'Серик', 'Тимур К.', 'Нурсултан', 'Арман С.', 'Ержан', 'Даурен', 'Самат', 'Ильяс', 'Мади', 'Жан', 'Алишер', 'Бейбит', 'Аскар', 'Рустем', 'Мирас', 'Адиль', 'Талгат'];

  const appointments = [];
  let k = 0;
  for (const m of masters) for (const h of HOURS) {
    if (EMPTY.some(([mid, hh]) => mid === m.id && hh === h)) continue;
    appointments.push({ id: 'a' + appointments.length, date: day, hour: h, masterId: m.id, clientName: regulars[k++ % regulars.length], service: en ? 'haircut' : 'стрижка', via: 'crm' });
  }

  const ownerPhone = normPhone(process.env.OWNER_PHONE);
  const demoPhone = normPhone(process.env.DEMO_CLIENT_PHONE);

  // Clients. phone = null means "fake client": messages to them only appear in the log.
  const C = (id, name, lastVisitDaysAgo, masterId, extra = {}) =>
    ({ id, name, phone: null, lastVisit: ago(lastVisitDaysAgo), masterId, lastOfferAt: null, optOut: false, ...extra });
  const clients = en ? [
    C('c1', 'Daniyar', 52, 'm1', { phone: demoPhone || null, demo: true }),
    C('c2', 'Alibek', 61, 'm2'),
    C('c3', 'Nurlan', 78, 'm3'),
    C('c4', 'Ruslan', 49, 'm1'),
    C('c5', 'Sanzhar', 93, 'm2'),
    C('c6', 'Askhat', 57, 'm3'),
    C('c7', 'Aidos', 12, 'm1'),                                   // recent client: not "lost"
    C('c8', 'Marat', 30, 'm2'),                                   // 30 days: below the 45-day rule
    C('c9', 'Yerbol', 70, 'm1', { lastOfferAt: ago(40) }),        // offered 40 days ago: 6-month rule
    C('c10', 'Kairat', 66, 'm3', { optOut: true }),               // replied STOP earlier
  ] : [
    C('c1', 'Данияр', 52, 'm1', { phone: demoPhone || null, demo: true }),
    C('c2', 'Алибек', 61, 'm2'),
    C('c3', 'Нурлан', 78, 'm3'),
    C('c4', 'Руслан', 49, 'm1'),
    C('c5', 'Санжар', 93, 'm2'),
    C('c6', 'Асхат', 57, 'm3'),
    C('c7', 'Айдос', 12, 'm1'),
    C('c8', 'Марат', 30, 'm2'),
    C('c9', 'Ербол', 70, 'm1', { lastOfferAt: ago(40) }),
    C('c10', 'Кайрат', 66, 'm3', { optOut: true }),
  ];

  state = {
    business: {
      name: process.env.BUSINESS_NAME || 'Sakal Barber',
      address: process.env.BUSINESS_ADDRESS || (en ? '10 Abay Ave' : 'пр. Абая, 10'),
      ownerName: process.env.OWNER_NAME || (en ? 'Aidana' : 'Айдана'),
      ownerPhone,
      avgTicket: Number(process.env.AVG_TICKET || 6000),
    },
    day, today, hours: HOURS, masters, appointments, clients,
  };
  return state;
}

const get = () => state;
const master = id => state.masters.find(m => m.id === id);
const client = id => state.clients.find(c => c.id === id);
const clientByPhone = p => { const n = normPhone(p); return n ? state.clients.find(c => c.phone === n) : null; };

function freeSlots(date = state.day) {
  const out = [];
  for (const h of state.hours) for (const m of state.masters) {
    if (!state.appointments.some(a => a.date === date && a.hour === h && a.masterId === m.id)) out.push({ date, hour: h, masterId: m.id });
  }
  return out;
}
function isFree(slot) {
  return !state.appointments.some(a => a.date === slot.date && a.hour === slot.hour && a.masterId === slot.masterId);
}
function book(slot, c, via = 'qaityp') {
  if (!isFree(slot)) return null;
  const a = { id: 'a' + state.appointments.length, ...slot, clientName: c.name, clientId: c.id, service: '', via, at: new Date().toISOString() };
  state.appointments.push(a);   // the future booking itself excludes the client from new offers
  return a;
}
const daysSince = iso => Math.round((new Date(state.today + 'T12:00:00Z') - new Date(iso + 'T12:00:00Z')) / DAY_MS);

module.exports = { reset, get, master, client, clientByPhone, freeSlots, isFree, book, daysSince, isWeekday, weekday };
