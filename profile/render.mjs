// Draws every card as an animated SVG (light + dark) and writes README.md
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const dir = new URL('.', import.meta.url);
const at = p => new URL(p, dir);
const cfg = JSON.parse(readFileSync(at('config.json')));
const real = existsSync(at('data/github.json'));
const data = real ? JSON.parse(readFileSync(at('data/github.json'))) : sampleData();
const T = 13; // seconds per loop
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function prng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const rnd = prng(42);
const noise = Array.from({ length: 2000 }, () => { const r = rnd(); return r < .5 ? 0 : r < .78 ? 1 : r < .94 ? 2 : 3; });
const fontFile = w => readFileSync(at(`../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`));
const FONT = { 400: fontFile(400), 700: fontFile(700) };
const n1 = v => +v.toFixed(1);

// ---------- drawing helpers ----------
const sq = (x, y, s, fill, extra = '') => `<rect x="${n1(x)}" y="${n1(y)}" width="${s}" height="${s}" rx="${n1(s * .2)}" fill="${fill}"${extra}/>`;
const text = (x, y, s, size, fill, { w = 400, anchor = 'start', max } = {}) => {
  if (max && String(s).length * size * .6 > max) size = Math.floor(max / (String(s).length * .6));
  return `<text x="${n1(x)}" y="${n1(y)}" font-size="${size}" fill="${fill}" font-weight="${w}" text-anchor="${anchor}">${esc(s)}</text>`;
};
// content that builds in after `delay` seconds; kind = pop | fade | drop | flip
const anim = (delay, inner, kind = 'pop') => `<g class="${kind}" style="animation-delay:${n2(delay)}s">${inner}</g>`;
const n2 = v => +v.toFixed(2);
const OWN_ICONS = {
  linkedin: 'M2 0h20a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2zM3.6 9v11.4h3.5V9zM5.3 3.4a2 2 0 1 0 0 4.1 2 2 0 0 0 0-4.1zM9.3 9v11.4h3.5v-6c0-1.5.5-2.7 2.1-2.7s1.9 1.4 1.9 2.8v5.9h3.5v-6.6c0-3.2-1.3-5.1-4-5.1-1.8 0-3 1-3.5 1.9V9z',
  xgboost: 'M9 1h6v5H9zM11.3 6h1.4v3h-1.4zM4.3 9h15.4v1.4H4.3zM4.3 10.4h1.4V13H4.3zM18.3 10.4h1.4V13h-1.4zM2 13h6v4H2zM16 13h6v4h-6zM4.3 17h1.4v2.5H4.3zM18.3 17h1.4v2.5h-1.4zM1 19.5h8V23H1zM15 19.5h8V23h-8z',
};
const icon = (key, x, y, s, fill) => {
  const path = OWN_ICONS[key] ?? icons[key]?.path;
  if (!path) throw new Error(`No icon: ${key}`);
  return `<path transform="translate(${n1(x)} ${n1(y)}) scale(${s / 24})" fill="${fill}" fill-rule="evenodd" d="${path}"/>`;
};
const heading = (c, title, sub, w = 1280) => sq(32, 31, 16, c.squares[3]) + text(60, 47, title, 24, c.text, { w: 700 }) +
  text(60 + title.length * 14.4 + 18, 47, sub, 20, c.dim) +
  (!real && ['stats', 'languages', 'streak'].includes(title) ? text(w - 32, 47, 'Sample data', 18, c.accent, { anchor: 'end' }) : '');

async function svg(w, h, c, label, body, css = '') {
  let faces = '';
  for (const wt of [400, 700]) {
    const used = [...body.matchAll(new RegExp(`<text[^>]*font-weight="${wt}"[^>]*>([^<]*)`, 'g'))].map(m => m[1]).join('')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    if (used) faces += `@font-face{font-family:J;font-weight:${wt};src:url(data:font/woff2;base64,${(await subsetFont(FONT[wt], used, { targetFormat: 'woff2' })).toString('base64')})}`;
  }
  const kf = (n, hidden) => body.includes(`class="${n}"`) ? `@keyframes ${n}{0%{opacity:0;${hidden}}3.5%,86%{opacity:1;transform:none}90%,100%{opacity:0;${hidden}}}.${n}{animation:${n} ${T}s cubic-bezier(.2,.8,.3,1) infinite both;transform-box:fill-box;transform-origin:center}` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}"><style>${faces}text{font-family:J,ui-monospace,monospace;white-space:pre}` +
    kf('pop', 'transform:scale(.2)') + kf('fade', '') + kf('drop', 'transform:translateY(-60px)') + kf('flip', 'transform:scaleX(0)') + css +
    `@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>` +
    `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>${body}</svg>`;
}

const GLYPH = Object.fromEntries(Object.entries({
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01111 10000 10000 10000 10000 10000 01111', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', G: '01111 10000 10000 10011 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '11111 00100 00100 00100 00100 00100 11111', J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
}).map(([k, v]) => [k, v.split(' ')]));

// ---------- cards ----------
function header(c, mode) {
  const name = cfg.name.toUpperCase(), cols = name.length * 6 + 3, S = Math.min(32, 1216 / cols), x0 = (1280 - cols * S) / 2, s = n1(S * .82);
  let base = '', wild = '', lit = '';
  for (let x = 0; x < cols; x++) {
    let w = '', l = '', shine = '';
    for (let y = 0; y < 11; y++) {
      const px = x0 + x * S, py = 32 + y * S, n = noise[x * 11 + y];
      base += sq(px, py, s, c.squares[0]);
      if (n) w += sq(px, py, s, c.squares[n]);
      if (x >= 2 && y >= 2 && y < 9 && GLYPH[name[(x - 2) / 6 | 0]]?.[y - 2][(x - 2) % 6] === '1') {
        l += sq(px, py, s, c.squares[3]);
        shine += sq(px, py, s, c.squares[mode === 'dark' ? 4 : 2]);
      }
    }
    if (w) wild += `<g class="wild" opacity="0" style="animation-delay:${n2(x * .04)}s">${w}</g>`;
    if (l) lit += anim(1.7 + x * .05, l) + `<g class="shine" opacity="0" style="animation-delay:${n2(4.2 + x * .05)}s">${shine}</g>`;
  }
  return svg(1280, Math.round(11 * S + 58), c, cfg.name, base + wild + lit,
    `@keyframes wild{0%{opacity:0}2%,13%{opacity:1}18%,100%{opacity:0}}.wild{animation:wild ${T}s linear infinite both}@keyframes shine{0%{opacity:0}1.5%{opacity:1}5%,100%{opacity:0}}.shine{animation:shine ${T}s linear infinite both}`);
}

function about(c) {
  const n = cfg.about.length, y = i => 104 + i * 46;
  let b = heading(c, 'about', 'git log --graph') + `<rect class="line" x="38.5" y="${y(0)}" width="3" height="${y(n - 1) - y(0)}" fill="${c.squares[3]}"/>`;
  cfg.about.forEach((a, i) => {
    const hash = createHash('sha1').update(a.msg).digest('hex').slice(0, 7), head = i ? '' : '(HEAD -> main) ', hx = head.length * 12.6;
    b += anim(.3 + i * .3, sq(32, y(i) - 8, 16, c.squares[i ? 3 : 4]));
    b += anim(.4 + i * .3, text(70, y(i) + 7, hash, 21, c.dim) + (head && text(172, y(i) + 7, head, 21, c.accent, { w: 700 })) +
      text(172 + hx, y(i) + 7, a.msg, 21, c.text, { max: 950 - hx }) + text(1248, y(i) + 7, a.date, 20, c.dim, { anchor: 'end' }), 'fade');
  });
  return svg(1280, y(n - 1) + 40, c, 'About: ' + cfg.about.map(a => `${a.msg} (${a.date})`).join('; '), b,
    `@keyframes line{0%{transform:scaleY(0)}16%,86%{transform:none;opacity:1}90%,100%{transform:scaleY(0);opacity:0}}.line{animation:line ${T}s ease-out infinite both;transform-box:fill-box;transform-origin:top}`);
}

function stack(c) {
  const W = 142, G = 11.4, rows = Math.ceil(cfg.stack.length / 8);
  let b = heading(c, 'stack', 'ls ~/stack');
  cfg.stack.forEach(([name, key], i) => {
    const x = 32 + (i % 8) * (W + G), y = 76 + (i / 8 | 0) * (W + G);
    b += anim(.2 + i * .1, `<rect x="${n1(x)}" y="${n1(y)}" width="${W}" height="${W}" rx="16" fill="${c.squares[0]}"/>` +
      icon(key, x + W / 2 - 25, y + 28, 50, c.accent) + text(x + W / 2, y + 116, name, 18, c.text, { anchor: 'middle', max: W - 10 }), 'flip');
  });
  return svg(1280, Math.round(76 + rows * (W + G) + 20), c, 'Stack: ' + cfg.stack.map(s => s[0]).join(', '), b);
}

function stats(c) {
  const items = [['commits', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]].filter(([, n]) => n);
  const top = Math.log(Math.max(...items.map(i => i[1])) + 1) || 1;
  let b = heading(c, 'stats', 'log scale', 630);
  items.forEach(([label, n], i) => {
    const cx = 32 + 566 * (i + .5) / items.length, h = n ? Math.max(1, Math.round(Math.log(n + 1) / top * 9)) : 0, rows = Math.max(1, h);
    for (let k = 0; k < rows; k++) b += anim(.2 + i * .15 + k * .12, [-37, -12, 13].map(dx => sq(cx + dx, 330 - k * 25, 22, h ? c.squares[Math.min(4, 2 + (k / 3 | 0))] : c.squares[0])).join(''), 'drop');
    b += anim(1.3 + i * .15, text(cx, 318 - (rows - 1) * 25, n.toLocaleString('en-US'), 26, c.text, { w: 700, anchor: 'middle' }), 'fade');
    b += text(cx, 384, label, 20, c.dim, { anchor: 'middle' });
  });
  return svg(630, 410, c, 'Stats: ' + items.map(([l, n]) => `${n} ${l}`).join(', '), b);
}

function languages(c) {
  // average share per repo, so one huge notebook doesn't drown everything else
  const share = {}, repos = data.languages.filter(r => Object.keys(r).length);
  for (const r of repos) { const t = Object.values(r).reduce((a, x) => a + x, 0); for (const k in r) share[k] = (share[k] ?? 0) + r[k] / t * 100 / repos.length; }
  const all = Object.entries(share).sort((a, x) => x[1] - a[1]), other = all.slice(5).reduce((a, x) => a + x[1], 0);
  const cells = [...all.slice(0, 5), ...(other ? [['Other', other]] : [])].map(([n, v]) => [n, Math.floor(v), v % 1]);
  let left = 100 - cells.reduce((a, x) => a + x[1], 0); // largest remainders make it add up to 100
  [...cells].sort((a, x) => x[2] - a[2]).forEach(x => { if (left-- > 0) x[1]++; });
  const col = [c.squares[3], c.squares[4], c.squares[2], c.dim, c.text, c.squares[1]], shown = cells.filter(x => x[1] > 0);
  let b = heading(c, 'languages', 'average per repo', 630), k = 0;
  shown.forEach(([, n], i) => { for (let j = 0; j < n; j++, k++) b += anim(.2 + k * .025, sq(32 + (k % 10) * 30.5, 78 + (k / 10 | 0) * 30.5, 26, col[i])); });
  shown.forEach(([n, v], i) => b += anim(.5 + i * .3, sq(366, 89 + i * 48, 18, col[i]) + text(394, 105 + i * 48, n.replace(' Notebook', ''), 21, c.text) + text(598, 105 + i * 48, v + '%', 21, c.dim, { anchor: 'end' }), 'fade'));
  return svg(630, 410, c, 'Languages, average share per repo: ' + shown.map(x => `${x[0]} ${x[1]}%`).join(', '), b);
}

function streaks(days) {
  let best = { n: 0 }, run = 0;
  days.forEach(([, n], i) => { run = n ? run + 1 : 0; if (run > best.n) best = { n: run, from: i - run + 1, to: i }; });
  let i = days.length - 1; if (!days[i][1]) i--; // today may still be empty
  const to = i; while (i >= 0 && days[i][1]) i--;
  return { best, now: { n: to - i, from: i + 1, to } };
}
const fmt = d => new Date(d + 'T00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('Sept', 'Sep');

function streak(c) {
  const { days } = data, { best, now } = streaks(days), off = new Date(days[0][0] + 'T00:00Z').getUTCDay(), P = 17.3;
  const pos = i => [32 + ((i + off) / 7 | 0) * P, 108 + ((i + off) % 7) * P], weeks = {};
  let b = heading(c, 'streak', 'last 12 months'), last = -99;
  days.forEach(([d, , lv], i) => {
    const [x, y] = pos(i);
    (weeks[(i + off) / 7 | 0] ??= []).push(sq(x, y, 14, c.squares[lv]));
    if (d.endsWith('-01') && x - last > 45 && x < 920) { b += text(x, 96, fmt(d).slice(2), 17, c.dim); last = x; }
  });
  b += Object.entries(weeks).map(([k, g]) => anim(k * .03, g.join(''), 'fade')).join('');
  if (best.n) for (let i = best.from; i <= best.to; i++) { const [x, y] = pos(i); b += anim(2 + (i - best.from) * Math.min(.18, 3 / best.n), sq(x, y, 14, c.squares[days[i][2]], ` stroke="${c.text}" stroke-width="2.5"`)); }
  const range = s => `${fmt(days[s.from][0])} - ${fmt(days[s.to][0])}`;
  const cells = [['contributions', data.contributions, 'in the last year'], ['current streak', now.n, now.n ? range(now) : 'start one today'], ['longest streak', best.n, best.n ? range(best) : '']];
  cells.forEach(([l, n, s], i) => b += anim(1 + i * .4, text(1060, 90 + i * 60, n.toLocaleString('en-US'), 34, c.accent, { w: 700, anchor: 'end' }) + text(1078, 78 + i * 60, l, 19, c.text) + text(1078, 100 + i * 60, s, 17, c.dim), 'fade'));
  return svg(1280, 252, c, 'Contributions: ' + cells.map(x => `${x[0]} ${x[1]} (${x[2]})`).join(', '), b);
}

const projectsHead = c => svg(1280, 78, c, 'Projects', heading(c, 'projects', 'ls ~/projects') +
  Array.from({ length: 24 }, (_, i) => anim(i * .06, sq(1248 - (24 - i) * 22, 30, 18, c.squares[noise[i + 50] + (i > 16 ? 1 : 0)]))).join(''));

function project(c, p) {
  const lines = [''];
  for (const w of p.desc.split(' ')) { const t = (lines.at(-1) + ' ' + w).trim(); if (t.length > 44) lines.push(w); else lines[lines.length - 1] = t; }
  const lang = p.lang.replace(' Notebook', '');
  let b = anim(.2, text(32, 56, p.title, 27, c.accent, { w: 700, max: 400 }), 'fade');
  b += anim(.6, text(598, 58, p.result[0], 32, c.text, { w: 700, anchor: 'end' }) + text(598, 82, p.result[1], 17, c.dim, { anchor: 'end' }), 'fade');
  if (p.live) b += anim(1.4, text(598, 202, 'live demo', 19, c.accent, { w: 700, anchor: 'end' }), 'fade');
  b += anim(.5, lines.map((l, i) => text(32, 118 + i * 30, l, 21, c.text)).join(''), 'fade');
  b += anim(.8, sq(32, 187, 16, c.squares[3]) + text(57, 202, lang, 19, c.dim), 'fade');
  let x = 57 + lang.length * 11.4 + 22;
  p.tags.forEach((t, i) => { const w = t.length * 10.8 + 24; b += anim(1 + i * .15, `<rect x="${n1(x)}" y="179" width="${n1(w)}" height="33" rx="8" fill="${c.squares[0]}"/>` + text(x + 12, 202, t, 18, c.text)); x += w + 10; });
  if (x > (p.live ? 485 : 610) || lines.length > 2) throw new Error(`Text too long on project ${p.repo}`);
  return svg(630, 240, c, `${p.title}: ${p.desc} ${p.result.join(' ')}${p.live ? '. Opens the live demo' : ''}`, b);
}

const link = (c, l) => svg(300, 84, c, l.label, anim(.2, icon(l.icon, 40, 26, 32, c.accent)) + anim(.4, text(90, 51, l.label, 25, c.text, { w: 700 }), 'fade'));

function footer(c) {
  let b = anim(.1, text(32, 50, '$', 23, c.accent, { w: 700 }) + text(60, 50, 'git push origin main', 23, c.text), 'fade');
  for (let i = 0; i < 55; i++) { const x = 32 + i * 22.2; b += sq(x, 72, 18, c.squares[0]) + anim(.8 + i * .045, sq(x, 72, 18, c.squares[Math.min(4, 1 + (i / 14 | 0))])); }
  return svg(1280, 150, c, 'git push origin main. Everything up-to-date', b + anim(3.6, text(32, 126, 'Everything up-to-date', 21, c.dim), 'fade'));
}

// ---------- write everything ----------
function sampleData() {
  const r = prng(7), days = [];
  for (let i = 364; i >= 0; i--) { const l = Math.max(0, Math.floor(r() * 7) - 2); days.push([new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), l * 2, l]); }
  return { commits: 420, prs: 24, issues: 9, stars: 31, repos: 12, contributions: days.reduce((a, d) => a + d[1], 0), days, languages: [{ Python: 60, JavaScript: 25, HTML: 15 }] };
}
mkdirSync(at('cards/'), { recursive: true });
const cards = { header, about, stack, stats, languages, streak, 'projects-heading': projectsHead, footer };
cfg.projects.forEach((p, i) => cards[`project-${i + 1}`] = c => project(c, p));
cfg.links.forEach((l, i) => cards[`link-${i + 1}`] = c => link(c, l));
const alt = {};
for (const [name, draw] of Object.entries(cards)) for (const mode of ['light', 'dark']) {
  const out = await draw(cfg.colours[mode], mode);
  alt[name] = out.match(/aria-label="([^"]*)"/)[1];
  writeFileSync(at(`cards/${name}-${mode}.svg`), out);
}
const pic = (n, w) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${n}-dark.svg"><img src="profile/cards/${n}-light.svg" width="${w}" alt="${alt[n]}"></picture>`;
const a = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const proj = cfg.projects.map((p, i) => a(p.live ?? `https://github.com/${cfg.username}/${p.repo}`, pic(`project-${i + 1}`, '49%')));
writeFileSync(at('../README.md'), `<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->
<div align="center">

${['header', 'about', 'stack'].map(n => pic(n, '100%')).join('\n')}
${pic('stats', '49%')} ${pic('languages', '49%')}
${pic('streak', '100%')}
${pic('projects-heading', '100%')}
${proj.slice(0, 2).join(' ')}
${proj.slice(2).join(' ')}
${cfg.links.map((l, i) => a(l.url, pic(`link-${i + 1}`, '23%'))).join(' ')}
${pic('footer', '100%')}

</div>
`);
console.log(`Rendered ${Object.keys(cards).length * 2} cards${real ? '' : ' (sample data)'}`);
