// Minimal .env loader (no dependencies).
const fs = require('fs');
const path = require('path');

function loadEnv(file = path.join(__dirname, '..', '.env')) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!(key in process.env)) process.env[key] = val;
  }
}

// Phone numbers are kept as digits only, international format without "+": 77012345678
function normPhone(p) {
  if (!p) return '';
  let d = String(p).replace(/^whatsapp:/, '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1); // 8 701 ... -> 7 701 ...
  if (d.length === 10) d = '7' + d;                                 // 701 ...   -> 7 701 ...
  return d;
}

module.exports = { loadEnv, normPhone };
