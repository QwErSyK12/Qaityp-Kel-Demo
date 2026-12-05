// Builds dist/index.html: the simulator page with the bot running inside the browser (no server).
// Usage: node tools/build-static.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const mods = ['env', 'texts', 'crm', 'bot', 'channels', 'app'];

const defs = mods.map(m => {
  const code = fs.readFileSync(path.join(root, 'src', m + '.js'), 'utf8');
  return `__defs[${JSON.stringify(m)}]=function(module,exports,require){\n${code}\n};`;
}).join('\n');

const runtime = `<script>
{
const process = { env: { CHANNEL: 'sim', LANG_BOT: 'ru' } };
window.process = process;
const __defs = {}, __mods = {};
function require(name) {
  const k = name.replace(/^.*\\//, '').replace(/\\.js$/, '');
  if (__mods[k]) return __mods[k].exports;
  if (!__defs[k]) return {};            // fs, path: not used in the browser
  const m = { exports: {} }; __mods[k] = m; __defs[k](m, m.exports, require); return m.exports;
}
${defs}
const app = require('app');
app.init();
const clone = o => JSON.parse(JSON.stringify(o));
window.LOCAL_API = async (p, body) => {
  if (p === '/api/state') return clone(app.stateJson());
  if (p === '/api/scan') { app.scan(); return { ok: true }; }
  if (p === '/api/reset') { app.reset(); return { ok: true }; }
  if (p === '/api/lang') { process.env.LANG_BOT = body.lang === 'en' ? 'en' : 'ru'; app.reset(); return { ok: true }; }
  if (p === '/api/say') { app.incoming(body.party, String(body.text), 'simulator'); return { ok: true }; }
  return { error: 'unknown' };
};
}
</script>`;

let html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
if (!html.includes('<!--STATIC-->')) throw new Error('marker <!--STATIC--> not found in public/index.html');
html = html.replace('<!--STATIC-->', () => runtime);
// Inline the logo so the page is one self-contained file
const logo = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, 'public', 'logo.svg')).toString('base64');
html = html.split('"logo.svg"').join(JSON.stringify(logo));
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
fs.copyFileSync(path.join(root, 'public', 'logo.svg'), path.join(root, 'dist', 'logo.svg'));
console.log('dist/index.html', html.length, 'bytes');
