// All bot texts, Russian and English. Messages are {body, options?, footer?}.
// options are rendered as WhatsApp buttons (Meta) or as "reply with a digit" lines (Twilio).
const fmtMoney = n => Math.round(n).toLocaleString('ru-RU').replace(/ | /g, ' ');

const RU = {
  dayIn: ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'],
  dayOn: ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'],
  dayShort: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  months: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  replyWithDigit: 'Ответьте цифрой:',
  bonusPct: p => `скидка ${p}%`,
  bonusTng: n => `скидка ${fmtMoney(n)} ₸`,

  ownerProposal: ({ dayOn, dateStr, slots, n, bonus, potential, rules }) => ({
    body: `📅 *Пустые окна на ${dayOn}, ${dateStr}:*\n` +
      slots.map(s => `• ${s.time} — ${s.master}`).join('\n') +
      `\n\n👥 *${n} клиентов* не были больше 45 дней. Предлагаю написать им: *${bonus}* за запись в эти окна.` +
      `\n💰 Потенциал: до *${fmtMoney(potential)} ₸*.` +
      `\n\n_${rules}_`,
    options: [{ id: '1', title: 'Отправить' }, { id: '2', title: 'Изменить бонус' }, { id: '3', title: 'Пропустить' }],
  }),
  rules: 'Пишем только тем, кто не был 45+ дней, только на будние пустые часы и не чаще раза в 6 месяцев.',
  ownerNoSlots: dayOn => ({ body: `На ${dayOn} пустых окон нет 👌 Писать никому не нужно.` }),
  ownerNoClients: dayOn => ({ body: `На ${dayOn} есть пустые окна, но подходящих клиентов нет: все либо были недавно, либо уже получали предложение за последние 6 месяцев.` }),
  ownerSent: n => ({ body: `📨 Отправил предложение *${n} клиентам*. Сообщу, как только кто-то запишется.` }),
  ownerSkipped: { body: 'Хорошо, на этот раз пропускаем. Напишите «окна», чтобы проверить расписание снова.' },
  ownerAskBonus: { body: 'Напишите новый бонус, например: *15%* или *1000 ₸*' },
  ownerBadBonus: { body: 'Не понял бонус 🙂 Напишите, например: *15%* или *1000 ₸*' },
  ownerBooked: ({ name, dayShort, time, master, filled, total, revenue }) => ({
    body: `✅ *${name}* записался через Qaityp Kel\n${dayShort} ${time} · барбер ${master} · уже в CRM\n\nЗаполнено окон: *${filled} из ${total}* · +${fmtMoney(revenue)} ₸`,
  }),
  ownerDeclined: name => ({ body: `${name} ответил «не сейчас». Повторно не пишем ближайшие 6 месяцев.` }),
  ownerStopped: name => ({ body: `${name} попросил больше не писать. Убрал из рассылок.` }),
  ownerHelp: { body: '👋 Я Qaityp Kel, помощник владельца.\n\n*окна* — найти пустые окна и клиентов\n*итог* — результаты\n\nОбычно я сам пишу вам, когда в расписании появляются пустые часы.' },
  ownerSummary: ({ sent, booked, revenue, fee }) => ({
    body: `📊 *Итог*\nОтправлено предложений: ${sent}\nЗаписались: *${booked}*\nДоп. выручка: *+${fmtMoney(revenue)} ₸*`,
  }),
  ownerAlreadySent: { body: 'Предложение уже отправлено. Напишите «итог», чтобы посмотреть результаты.' },

  clientOffer: ({ name, biz, dayIn, time, master, bonus }) => ({
    body: `Здравствуйте, ${name}! 👋 Это ${biz}.\nДавно вас не видели, соскучились 🙂\n\n${dayIn[0].toUpperCase() + dayIn.slice(1)} в *${time}* свободен барбер ${master}. Для вас *${bonus}*.`,
    options: [{ id: '1', title: `Записаться на ${time}` }, { id: '2', title: 'Другое время' }, { id: '3', title: 'Не сейчас' }],
    footer: 'СТОП — больше не писать',
  }),
  clientBooked: ({ dayOn, dateStr, time, master, bonus, address }) => ({
    body: `Готово! ✅ Вы записаны на ${dayOn}, ${dateStr}, *${time}*, барбер ${master}.\n${bonus[0].toUpperCase() + bonus.slice(1)} уже учтена.\n\n📍 ${address}. До встречи!`,
  }),
  clientAlternatives: (dayIn, alts, taken) => ({
    body: (taken ? 'Это время уже заняли 😔 ' : '') + `Свободно ${dayIn}:`,
    options: alts.map((a, i) => ({ id: String(i + 1), title: `${a.time} — ${a.master}` })),
  }),
  clientNoAlternatives: { body: 'К сожалению, свободного времени на этот день больше нет. Напишем, когда появятся окна 🙂' },
  clientLater: { body: 'Хорошо! Будем рады видеть вас, когда будет удобно 🙂' },
  clientStopped: { body: 'Вы отписаны, больше писать не будем.' },
  clientDone: { body: 'Вы уже записаны 🙂 Если нужно что-то изменить, позвоните нам.' },
  clientRepeat: 'Не совсем понял 🙂',
  unknown: { body: 'Здравствуйте! Это демо-бот Qaityp Kel.' },
};

const EN = {
  dayIn: ['on Sunday', 'on Monday', 'on Tuesday', 'on Wednesday', 'on Thursday', 'on Friday', 'on Saturday'],
  dayOn: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  dayShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  replyWithDigit: 'Reply with a number:',
  bonusPct: p => `${p}% off`,
  bonusTng: n => `${fmtMoney(n)} ₸ off`,

  ownerProposal: ({ dayOn, dateStr, slots, n, bonus, potential, rules }) => ({
    body: `📅 *Empty slots on ${dayOn}, ${dateStr}:*\n` +
      slots.map(s => `• ${s.time} — ${s.master}`).join('\n') +
      `\n\n👥 *${n} clients* haven't been in for over 45 days. Shall I message them with *${bonus}* for booking these slots?` +
      `\n💰 Potential: up to *${fmtMoney(potential)} ₸*.` +
      `\n\n_${rules}_`,
    options: [{ id: '1', title: 'Send' }, { id: '2', title: 'Change bonus' }, { id: '3', title: 'Skip' }],
  }),
  rules: 'We only message clients not seen in 45+ days, only for empty weekday hours, at most once per 6 months.',
  ownerNoSlots: dayOn => ({ body: `No empty slots on ${dayOn} 👌 No need to message anyone.` }),
  ownerNoClients: dayOn => ({ body: `There are empty slots on ${dayOn}, but no matching clients: everyone was in recently or already got an offer in the last 6 months.` }),
  ownerSent: n => ({ body: `📨 Sent the offer to *${n} clients*. I'll tell you as soon as someone books.` }),
  ownerSkipped: { body: 'OK, skipping this time. Type "slots" to check the schedule again.' },
  ownerAskBonus: { body: 'Type the new bonus, for example: *15%* or *1000 ₸*' },
  ownerBadBonus: { body: "I didn't get the bonus 🙂 Type, for example: *15%* or *1000 ₸*" },
  ownerBooked: ({ name, dayShort, time, master, filled, total, revenue }) => ({
    body: `✅ *${name}* booked via Qaityp Kel\n${dayShort} ${time} · barber ${master} · already in the CRM\n\nSlots filled: *${filled} of ${total}* · +${fmtMoney(revenue)} ₸`,
  }),
  ownerDeclined: name => ({ body: `${name} replied "not now". We won't message them again for 6 months.` }),
  ownerStopped: name => ({ body: `${name} asked not to be messaged. Removed from offers.` }),
  ownerHelp: { body: "👋 I'm Qaityp Kel, the owner's assistant.\n\n*slots* — find empty slots and clients\n*summary* — results\n\nUsually I message you myself when the schedule has empty hours." },
  ownerSummary: ({ sent, booked, revenue }) => ({
    body: `📊 *Summary*\nOffers sent: ${sent}\nBooked: *${booked}*\nExtra revenue: *+${fmtMoney(revenue)} ₸*`,
  }),
  ownerAlreadySent: { body: 'The offer is already sent. Type "summary" to see the results.' },

  clientOffer: ({ name, biz, dayIn, time, master, bonus }) => ({
    body: `Hi ${name}! 👋 It's ${biz}.\nWe haven't seen you in a while, we miss you 🙂\n\nBarber ${master} is free ${dayIn} at *${time}*. You get *${bonus}*.`,
    options: [{ id: '1', title: `Book ${time}` }, { id: '2', title: 'Another time' }, { id: '3', title: 'Not now' }],
    footer: 'Reply STOP to unsubscribe',
  }),
  clientBooked: ({ dayOn, dateStr, time, master, bonus, address }) => ({
    body: `Done! ✅ You're booked for ${dayOn}, ${dateStr}, *${time}*, barber ${master}.\n${bonus[0].toUpperCase() + bonus.slice(1)} is already applied.\n\n📍 ${address}. See you there!`,
  }),
  clientAlternatives: (dayIn, alts, taken) => ({
    body: (taken ? 'That time was just taken 😔 ' : '') + `Free ${dayIn}:`,
    options: alts.map((a, i) => ({ id: String(i + 1), title: `${a.time} — ${a.master}` })),
  }),
  clientNoAlternatives: { body: "Sorry, there's no free time left that day. We'll message you when slots open up 🙂" },
  clientLater: { body: "No problem! We'll be glad to see you whenever it suits you 🙂" },
  clientStopped: { body: "You're unsubscribed. We won't message you again." },
  clientDone: { body: "You're already booked 🙂 Call us if you need to change anything." },
  clientRepeat: "Sorry, I didn't get that 🙂",
  unknown: { body: "Hi! This is the Qaityp Kel demo bot." },
};

const T = () => ((process.env.LANG_BOT || 'ru').toLowerCase() === 'en' ? EN : RU);

// Plain-text rendering (Twilio / logs): body + numbered options + footer
function renderText(msg) {
  let s = msg.body;
  if (msg.options && msg.options.length) s += `\n\n${T().replyWithDigit}\n` + msg.options.map(o => `${o.id} — ${o.title}`).join('\n');
  if (msg.footer) s += `\n\n${msg.footer}`;
  return s;
}

module.exports = { T, renderText, fmtMoney };
