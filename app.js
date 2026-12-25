'use strict';
const $ = id => document.getElementById(id);
const RAD = Math.PI / 180, MIN = 6e4, HOUR = 36e5;
const POLE = { name: 'North Pole', country: '', lat: 90, lon: -30 };
const C = { line: '#2f6bff', dim: '#6f9be8', ice: '#b9e4ff', amber: '#ffb52e', red: '#ff4b3e', white: '#fff' };
const GIFTS = 2.2e9, DWELL = 0.3, SIM_RATE = 600;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

/* ---------- Flight plan ----------
   Everything derives from the clock, so every visitor sees the same sleigh. */
const plans = {};
function plan(year) {
  if (plans[year]) return plans[year];
  const base = Date.UTC(year, 11, 25), legs = [];
  const offs = [...new Set(STOPS.map(s => s[4]))];
  offs.forEach((off, z) => {
    const group = STOPS.filter(s => s[4] === off);
    const gap = z + 1 < offs.length ? off - offs[z + 1] : 1;
    group.forEach(([name, country, lat, lon], i) => legs.push({
      name, country, lat, lon, off, at: base + (gap * i / group.length - off) * HOUR
    }));
  });
  const start = legs[0].at - 30 * MIN, end = base + 12.5 * HOUR;
  const seq = [{ ...POLE, at: start }, ...legs, { ...POLE, at: end }];
  seq.forEach((s, i) => { s.i = i; s.go = i && i < seq.length - 1 ? s.at + (seq[i + 1].at - s.at) * DWELL : s.at; });
  return plans[year] = { year, start, end, seq };
}

const vec = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
function between(a, b, f) {
  const p = vec(a.lat, a.lon), q = vec(b.lat, b.lon);
  const w = Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  if (w < 1e-6) return { lat: a.lat, lon: a.lon };
  const s = Math.sin((1 - f) * w), t = Math.sin(f * w), v = p.map((x, i) => (x * s + q[i] * t) / Math.sin(w));
  return { lat: Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD, lon: Math.atan2(v[1], v[0]) / RAD };
}
function km(a, b) {
  const h = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function santa(t) {
  const now = new Date(t);
  let p = plan(now.getUTCFullYear());
  const n = p.seq.length;
  if (t < p.start) return { p, phase: 'pre', i: 0, pos: { ...POLE }, speed: 0, next: p.seq[1], done: 0, head: 0 };
  if (t >= p.end) return { p, phase: 'post', i: n - 1, pos: { ...POLE }, speed: 0, next: null, done: n - 2, head: 0 };
  let i = 0;
  while (p.seq[i + 1].at <= t) i++;
  const a = p.seq[i], b = p.seq[i + 1];
  if (t < a.go) {
    const f = (t - a.at) / (a.go - a.at);
    return { p, phase: 'stop', i, pos: { lat: a.lat, lon: a.lon }, speed: 0, next: b, done: i - 1 + f, head: 0 };
  }
  const f = (t - a.go) / (b.at - a.go), pos = between(a, b, f), ahead = between(a, b, Math.min(1, f + 0.01));
  const y = Math.sin((ahead.lon - pos.lon) * RAD) * Math.cos(ahead.lat * RAD);
  const x = Math.cos(pos.lat * RAD) * Math.sin(ahead.lat * RAD) - Math.sin(pos.lat * RAD) * Math.cos(ahead.lat * RAD) * Math.cos((ahead.lon - pos.lon) * RAD);
  return { p, phase: 'fly', i, pos, speed: km(a, b) / ((b.at - a.go) / HOUR), next: b, done: i, head: (Math.atan2(y, x) / RAD + 360) % 360 };
}

/* ---------- Clock: live, ?t= override, or replay ---------- */
const forced = Date.parse(params.get('t') || '');
const skew = Number.isNaN(forced) ? 0 : forced - Date.now();
let sim = null;
const liveNow = () => Date.now() + skew;
function now() {
  if (!sim) return liveNow();
  const t = sim.from + (performance.now() - sim.t0) * SIM_RATE;
  if (t > sim.to) { stopSim(); say('REPLAY COMPLETE. RETURNING TO LIVE TRACK.'); return liveNow(); }
  return t;
}
function startSim() {
  // Replay this year's flight if it has happened or begun; otherwise preview it.
  const p = plan(new Date(liveNow()).getUTCFullYear());
  sim = { from: p.start, to: p.end + 20 * MIN, t0: performance.now() };
  $('bSim').textContent = 'Return to live'; lastStop = null;
}
function stopSim() { sim = null; $('bSim').textContent = 'Replay the whole night'; lastStop = null; }

/* ---------- Formatting ---------- */
const pad = n => String(n).padStart(2, '0');
const zulu = t => { const d = new Date(t); return pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + 'Z'; };
const localAt = s => { const d = new Date(s.at + s.off * HOUR); return `${d.getUTCHours() % 12 || 12}:${pad(d.getUTCMinutes())} AM`; };
const num = n => Math.round(n).toLocaleString('en-US');
function span(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400);
  return (d ? d + 'D ' : '') + `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}
const degs = p => `${Math.abs(p.lat).toFixed(1)}${p.lat < 0 ? 'S' : 'N'} ${Math.abs(p.lon).toFixed(1)}${p.lon < 0 ? 'W' : 'E'}`;
const place = s => s.country && s.country !== s.name ? `${s.name}, ${s.country}` : s.name;

/* ---------- Canvas helpers ---------- */
const map = $('map'), mx = map.getContext('2d'), scope = $('scope'), sx = scope.getContext('2d');
const TOP = 90, BOTTOM = -58;
let W = 0, H = 0, k = 1, left = -169, layer = null, SW = 0, SH = 0, narrow = false;
function fit(cv, ctx) {
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  return [r.width, r.height, d];
}
function resize() {
  let d;
  [W, H, d] = fit(map, mx); [SW, SH] = fit(scope, sx);
  narrow = W / H < 1.8;
  k = W / (narrow ? 180 : 360);
  const full = 360 * k;
  layer = document.createElement('canvas');
  layer.width = Math.round(full * d); layer.height = Math.round(H * d);
  const g = layer.getContext('2d'); g.scale(d, d);
  const X = lon => (lon + 180) * k;
  g.lineJoin = 'round';
  g.strokeStyle = '#0d2a66'; g.lineWidth = 1; g.beginPath();
  for (let lon = -180; lon < 180; lon += 30) { g.moveTo(X(lon), 0); g.lineTo(X(lon), H); }
  for (let lat = -30; lat < 90; lat += 30) { g.moveTo(0, py(lat)); g.lineTo(full, py(lat)); }
  g.stroke();
  const lines = set => { g.beginPath(); for (const l of set) for (let i = 0; i < l.length; i += 2) g[i ? 'lineTo' : 'moveTo'](X(l[i]), py(l[i + 1])); g.stroke(); };
  g.strokeStyle = '#1b4396'; g.lineWidth = .7; lines(BORDERS);
  g.shadowColor = C.line; g.shadowBlur = 7 * d; g.strokeStyle = '#4d86ff'; g.lineWidth = 1.2; lines(COAST);
}
const py = lat => (TOP - lat) * k * (H / ((TOP - BOTTOM) * k));
const px = lon => ((lon - left) % 360 + 360) % 360 * k;

function path(ctx, pts) {
  let prev = null;
  ctx.beginPath();
  for (const p of pts) {
    const x = px(p.lon), y = py(p.lat);
    if (prev === null || Math.abs(x - prev) > 180 * k) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    prev = x;
  }
  ctx.stroke();
}
const arcs = {};
function arc(p, i) { // sampled great circle for the leg i to i+1
  const key = p.year + ':' + i;
  if (!arcs[key]) arcs[key] = Array.from({ length: 25 }, (_, j) => between(p.seq[i], p.seq[i + 1], j / 24)).filter(q => q.lat < 89.9);
  return arcs[key];
}
function glow(ctx, colour, w = 1.5, blur = 8) { ctx.strokeStyle = ctx.fillStyle = ctx.shadowColor = colour; ctx.lineWidth = w; ctx.shadowBlur = blur; }

function daylight(t) {
  const d = new Date(t), doy = (t - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
  let dec = -23.44 * Math.cos(2 * Math.PI * (doy + 10) / 365);
  if (Math.abs(dec) < .3) dec = .3;
  const sun = -((t % 864e5) / HOUR - 12) * 15;
  mx.beginPath();
  for (let x = 0; x <= W + 4; x += 4) {
    const lat = Math.atan(-Math.cos((left + x / k - sun) * RAD) / Math.tan(dec * RAD)) / RAD;
    mx[x ? 'lineTo' : 'moveTo'](x, py(lat));
  }
  mx.setLineDash([2, 5]); mx.strokeStyle = '#6f9be8'; mx.lineWidth = 1; mx.stroke(); mx.setLineDash([]);
  const edge = dec < 0 ? H : 0;
  mx.lineTo(W + 4, edge); mx.lineTo(0, edge); mx.closePath();
  mx.fillStyle = 'rgba(60,120,255,.13)'; mx.fill();
}

let salvo = 0; // the other game on the list
function drawSalvo(ms) {
  const T = 9000;
  if (!salvo || ms - salvo > T) { salvo = 0; return; }
  const e = (ms - salvo) / T;
  STOPS.forEach((s, n) => {
    const from = STOPS[(n * 35 + 11) % STOPS.length], delay = (n % 29) / 29 * .4, f = Math.min(1, (e - delay) / .35);
    if (f <= 0) return;
    const a = { lat: from[2], lon: from[3] }, b = { lat: s[2], lon: s[3] };
    const pts = []; for (let j = 0; j <= 24; j++) pts.push(between(a, b, f * j / 24));
    mx.globalAlpha = Math.min(1, (1 - e) * 5); glow(mx, n % 2 ? C.red : C.white, 1.1, 0); path(mx, pts);
    if (f === 1) { const r = 3 + 12 * Math.min(1, (e - delay - .35) * 6); mx.globalAlpha *= .6; mx.beginPath(); mx.arc(px(b.lon), py(b.lat), r, 0, 7); mx.stroke(); }
  });
  mx.globalAlpha = 1;
}

function drawMap(t, s, ms) {
  if (narrow) left = s.phase === 'pre' || s.phase === 'post' ? -180 + 60 : s.pos.lon - 90;
  mx.clearRect(0, 0, W, H);
  const full = 360 * k, off = -((left + 180) * k % full + full) % full;
  for (let x = off; x < W; x += full) mx.drawImage(layer, x, 0, full, H);
  daylight(t);
  const { seq } = s.p, last = seq.length - 1;
  const dot = narrow ? 1.6 : 2;
  mx.shadowBlur = 0;
  for (let i = 1; i < last; i++) {
    const c = seq[i], done = i < s.i || s.phase === 'post';
    mx.fillStyle = done ? C.amber : C.dim;
    const r = done ? dot : dot * .75;
    mx.fillRect(px(c.lon) - r, py(c.lat) - r, r * 2, r * 2);
  }
  if (s.phase === 'fly' || s.phase === 'stop' || s.phase === 'post') {
    mx.strokeStyle = C.amber; mx.lineWidth = 1; mx.globalAlpha = .5;
    for (let i = 0; i < Math.min(s.i, last); i++) { if (i === s.i - 6) mx.globalAlpha = .95; path(mx, arc(s.p, i)); }
    mx.globalAlpha = 1;
  }
  if (s.next && s.phase !== 'pre') {
    if (s.phase === 'fly') { const a = seq[s.i], pts = []; for (let j = 0; j <= 16; j++) pts.push(between(a, s.pos, j / 16)); glow(mx, C.amber, 1.6, 4); path(mx, pts); }
    mx.setLineDash([4, 5]); glow(mx, C.ice, 1, 0);
    const pts = []; for (let j = 0; j <= 16; j++) pts.push(between(s.pos, s.next, j / 16)); path(mx, pts);
    mx.setLineDash([]);
    mx.beginPath(); mx.arc(px(s.next.lon), py(s.next.lat), 6, 0, 7); mx.stroke();
  }
  drawSalvo(ms);
  // Track symbol and its data block
  const x = px(s.pos.lon), y = Math.max(12, py(s.pos.lat)), beat = calm ? .5 : ms / 1400 % 1;
  glow(mx, C.red, 2, 12);
  mx.beginPath(); mx.moveTo(x, y - 9); mx.lineTo(x + 9, y); mx.lineTo(x, y + 9); mx.lineTo(x - 9, y); mx.closePath(); mx.stroke();
  mx.beginPath(); mx.arc(x, y, 2.5, 0, 7); mx.fill();
  mx.globalAlpha = 1 - beat; mx.lineWidth = 1; mx.beginPath(); mx.arc(x, y, 10 + beat * 26, 0, 7); mx.stroke(); mx.globalAlpha = 1;
  const text = ['SANTA', s.phase === 'fly' ? `${num(s.speed)} KM/H` : s.phase === 'stop' ? 'ON ROOFTOP' : 'AT NORTH POLE'];
  if (s.phase === 'fly' || s.phase === 'stop') text.push(s.phase === 'stop' ? s.p.seq[s.i].name.toUpperCase() : 'TO ' + s.next.name.toUpperCase());
  mx.shadowBlur = 0; mx.font = `${narrow ? 13 : 15}px Board, monospace`; mx.textBaseline = 'top';
  const tw = Math.max(...text.map(l => mx.measureText(l).width)), lh = narrow ? 15 : 17;
  const right = x + 34 + tw < W - 6, bx = right ? x + 28 : x - 28 - tw, by = Math.max(6, Math.min(H - lh * 3 - 8, y + 12));
  mx.fillStyle = 'rgba(2,10,28,.82)'; mx.fillRect(bx - 5, by - 3, tw + 10, lh * text.length + 5);
  mx.strokeStyle = C.white; mx.lineWidth = 1; mx.beginPath(); mx.moveTo(x + (right ? 7 : -7), y + 5); mx.lineTo(right ? bx - 5 : bx + tw + 5, by + 6); mx.stroke();
  text.forEach((l, i) => { mx.fillStyle = i ? C.ice : C.white; mx.fillText(l, bx, by + i * lh); });
}

/* ---------- Chase scope ---------- */
const SLEIGH = [ // one unit is about a pixel; nose points right
  [-30, -7, -28, 4, -10, 4, -6, -3, -2, -3], [-30, -7, -25, -9, -20, -1, -11, -1, -10, 4], [-32, 9, -8, 9, -3, 6, -2, 3], [-25, 4, -25, 9], [-13, 4, -13, 9],
  [-24, -8, -25, -16, -18, -18, -14, -10, -17, -2], [-2, 0, 12, 1],
  [12, 0, 22, 0, 25, -8, 30, -7, 30, -4, 26, -3, 24, 4, 13, 4, 12, 0], [14, 4, 11, 12], [16, 4, 18, 12], [22, 4, 26, 10], [24, 3, 30, 7], [25, -8, 22, -15], [24, -12, 28, -15]
];
function drawScope(s, ms) {
  const cx = SW / 2, cy = SH / 2, R = Math.min(SW, SH) / 2 - 14;
  sx.clearRect(0, 0, SW, SH);
  const la = Math.min(89, s.pos.lat) * RAD, lo = s.pos.lon * RAD, sl = Math.sin(la), cl = Math.cos(la);
  sx.lineWidth = 1; sx.shadowBlur = 0; sx.lineJoin = 'round';
  const trace = l => {
    let pen = false;
    for (let i = 0; i < l.length; i += 2) {
      const f = l[i + 1] * RAD, d = l[i] * RAD - lo, sf = Math.sin(f), cf = Math.cos(f), cd = Math.cos(d);
      if (sl * sf + cl * cf * cd < 0) { pen = false; continue; }
      const x = cx + R * cf * Math.sin(d), y = cy - R * (cl * sf - sl * cf * cd);
      if (pen) sx.lineTo(x, y); else sx.moveTo(x, y);
      pen = true;
    }
  };
  sx.strokeStyle = '#123478'; sx.beginPath(); GRID.forEach(trace); sx.stroke();
  sx.strokeStyle = '#4d86ff'; sx.beginPath(); COAST.forEach(trace); sx.stroke();
  sx.strokeStyle = C.line; sx.beginPath(); sx.arc(cx, cy, R, 0, 7); sx.stroke();
  if (!calm) {
    const a = ms / 4000 * 2 * Math.PI, g = sx.createConicGradient(a, cx, cy);
    g.addColorStop(0, 'rgba(120,190,255,0)'); g.addColorStop(.8, 'rgba(120,190,255,0)'); g.addColorStop(1, 'rgba(120,190,255,.32)');
    sx.fillStyle = g; sx.beginPath(); sx.arc(cx, cy, R, 0, 7); sx.fill();
  }
  const z = Math.max(1, R / 95), flip = s.phase === 'fly' && s.head > 180 ? -1 : 1, bob = calm || s.phase !== 'fly' ? 0 : Math.sin(ms / 350) * 2;
  sx.fillStyle = 'rgba(2,10,28,.75)'; sx.beginPath(); sx.ellipse(cx, cy, 46 * z, 27 * z, 0, 0, 7); sx.fill();
  sx.save(); sx.translate(cx, cy + bob); sx.scale(flip * z, z); glow(sx, C.white, 1.5 / z, 5);
  sx.beginPath(); for (const l of SLEIGH) for (let i = 0; i < l.length; i += 2) sx[i ? 'lineTo' : 'moveTo'](l[i], l[i + 1]); sx.stroke();
  glow(sx, C.red, 1, 12); sx.beginPath(); sx.arc(31, -5, 2.4, 0, 7); sx.fill(); sx.restore();
  sx.shadowBlur = 0;
}
const GRID = [];
for (let o = -180; o < 180; o += 30) { const l = []; for (let a = -90; a <= 90; a += 6) l.push(o, a); GRID.push(l); }
for (let a = -60; a <= 60; a += 30) { const l = []; for (let o = -180; o <= 180; o += 6) l.push(o, a); GRID.push(l); }

/* ---------- Your rooftop ---------- */
const store = { get: () => { try { return localStorage.getItem('town'); } catch { return null; } }, set: v => { try { localStorage.setItem('town', v); } catch {} } };
let town = 0;
const DEC = -new Date(new Date().getFullYear(), 11, 25).getTimezoneOffset() / 60; // this device's offset on Christmas Day
(function setupTown() {
  STOPS.map((s, i) => [`${s[0]}${s[1] !== s[0] ? ', ' + s[1] : ''}`, i]).sort((a, b) => a[0].localeCompare(b[0]))
    .forEach(([label, i]) => $('town').add(new Option(label, i)));
  const saved = STOPS.findIndex(s => s[0] === store.get());
  const zone = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').split('/').pop().replace(/_/g, ' ');
  const byName = STOPS.findIndex(s => s[0] === zone);
  const gap = i => Math.abs(STOPS[i][4] - DEC);
  let near = 0; STOPS.forEach((_, i) => { if (gap(i) < gap(near)) near = i; });
  town = saved >= 0 ? saved : byName >= 0 ? byName : near;
  $('town').value = town;
  $('town').onchange = e => { town = +e.target.value; store.set(STOPS[town][0]); tick(); };
})();

/* ---------- Text panels ---------- */
const TELE = ['Position', 'Heading', 'Speed', 'Altitude', 'Last stop', 'Next stop', 'Arrives in', 'Gifts delivered', 'Cookies eaten'];
const cells = TELE.map(n => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = n; $('tele').append(a, b); return b; });
const put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
let lastStop = null, planKey = '';

function tick() {
  const t = now(), s = santa(t), d = new Date(t), seq = s.p.seq, here = seq[s.i];
  const real = s.i > 0 && s.i < seq.length - 1;
  put($('clock'), `${sim ? 'Replay ' : ''}${pad(d.getUTCDate())} ${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`);
  put($('status'), s.phase === 'pre' ? 'Sleigh in hangar, loading gifts' : s.phase === 'post' ? 'Mission complete, all gifts delivered'
    : s.phase === 'stop' ? `Santa is in ${place(here)}` : `Santa is en route to ${s.next === seq[seq.length - 1] ? 'the North Pole' : place(s.next)}`);
  const vals = [s.phase === 'pre' || s.phase === 'post' ? '90.0N' : degs(s.pos), s.phase === 'fly' ? pad(Math.round(s.head) % 360).padStart(3, '0') + '°' : 'Holding', `${num(s.speed)} km/h`,
    s.phase === 'fly' ? `${num(9000 + 2500 * Math.sin(t / 97000))} m` : 'Rooftop', real ? here.name : s.phase === 'post' ? seq[s.i - 1].name : 'None yet',
    s.next ? s.next.name : 'None', s.next ? span(s.next.at - t) : 'Home', num(GIFTS * s.done / STOPS.length), num(41e6 * s.done / STOPS.length)];
  if (s.phase === 'pre' || s.phase === 'post') vals[3] = 'Grounded';
  cells.forEach((c, i) => put(c, vals[i]));

  let mine = seq[town + 1];
  const visited = t >= mine.at;
  if (s.phase === 'pre') { put($('eta'), span(mine.at - t)); put($('advice'), `until Santa lands at ${localAt(mine)} your time on 25 December.`); }
  else if (!visited) { put($('eta'), span(mine.at - t)); put($('advice'), `until Santa lands at ${localAt(mine)} local time. Be asleep by then or he flies past.`); }
  else if (s.phase === 'stop' && s.i === mine.i) { put($('eta'), 'On your roof'); put($('advice'), 'Stay in bed and keep your eyes shut.'); }
  else { put($('eta'), 'Delivered'); put($('advice'), `Santa landed at ${localAt(mine)} local time. Check under the tree.`); }

  const key = `${s.p.year}:${s.i}:${s.phase}`;
  if (key !== planKey) {
    planKey = key;
    const from = Math.max(1, Math.min(seq.length - 9, s.i - 2));
    $('rows').replaceChildren(...seq.slice(from, from + 8).map(c => {
      const tr = document.createElement('tr'), nowHere = c.i === s.i && s.phase === 'stop';
      const done = c.i < s.i || c.i === s.i && !nowHere;
      tr.className = nowHere ? 'now' : done ? 'done' : '';
      [zulu(c.at), c.name, nowHere ? 'On roof' : done ? 'Done' : c.i === s.i + 1 ? 'Next' : 'Waiting'].forEach(v => { const td = document.createElement('td'); td.textContent = v; tr.append(td); });
      return tr;
    }));
  }
  if (lastStop !== null && lastStop !== s.i && real) {
    ping();
    if (!sim) say(`${zulu(here.at)} SLEIGH DOWN: ${place(here)}`);
    if (s.i === mine.i) voice('Santa has landed on your rooftop.');
  }
  lastStop = s.i;
}

/* ---------- Terminal ---------- */
const queue = [];
let typing = false;
function say(text) { queue.push(text.toUpperCase()); if (!typing) type(); }
function type() {
  const line = queue.shift(), out = $('out');
  if (line === undefined) { typing = false; out.setAttribute('aria-busy', false); return; }
  typing = true; out.setAttribute('aria-busy', true);
  const el = document.createElement('div'); out.append(el);
  while (out.childElementCount > 120) out.firstChild.remove();
  let n = calm ? line.length : 0;
  (function step() {
    n += 2; el.textContent = line.slice(0, n) || '\u00a0'; out.scrollTop = out.scrollHeight;
    if (n < line.length) setTimeout(step, 22); else setTimeout(type, calm ? 0 : 70);
  })();
}
const plain = s => s.normalize('NFD').replace(/[^\w ]/g, '').toUpperCase();
function eta(i) {
  const t = now(), seq = santa(t).p.seq, c = seq[i + 1];
  say(`${place(c)}: ${t >= c.at ? 'SANTA LANDED AT' : 'SANTA LANDS AT'} ${localAt(c)} LOCAL (${zulu(c.at)})${t >= c.at ? '.' : ', IN ' + span(c.at - t) + '.'}`);
}
const COMMANDS = {
  HELP: () => ['WHERE         WHERE SANTA IS NOW', 'ETA <CITY>    WHEN HE REACHES A CITY', 'REPLAY        FLY THE WHOLE NIGHT FAST', 'LIVE          BACK TO THE LIVE TRACK', 'SOUND         TURN SOUND ON OR OFF', 'LIST GAMES    IF YOU ARE BORED', 'CLEAR         WIPE THIS SCREEN'].forEach(say),
  WHERE: () => { const s = santa(now()); say(`${$('status').textContent}.`); if (s.next) say(`NEXT STOP ${s.next.name} IN ${span(s.next.at - now())}.`); },
  REPLAY: () => { startSim(); say('REPLAYING THE FLIGHT AT 600X. TYPE LIVE TO STOP.'); },
  LIVE: () => { stopSim(); say('LIVE TRACK RESTORED.'); },
  SOUND: () => toggleSound(),
  CLEAR: () => $('out').replaceChildren(),
  'LIST GAMES': () => ['SNOWBALL FIGHT', 'PIN THE NOSE ON RUDOLPH', 'CHESS', 'GLOBAL THERMONUCLEAR WAR'].forEach(say)
};
function run(raw) {
  const c = plain(raw).trim().replace(/\s+/g, ' ');
  if (!c) return;
  say('> ' + c);
  if (COMMANDS[c]) return COMMANDS[c]();
  if (c === 'ETA') return eta(town);
  if (c.startsWith('ETA ')) {
    const q = c.slice(4), i = [0, 1].flatMap(f => [s => plain(s[f]) === q, s => plain(s[f]).startsWith(q)]).map(m => STOPS.findIndex(m)).find(n => n >= 0);
    return i === undefined ? say(`${q} IS NOT ON THE FLIGHT PLAN. TRY A LARGER CITY NEARBY.`) : eta(i);
  }
  if (/THERMONUCLEAR|^WAR$/.test(c)) {
    if (!calm) salvo = performance.now();
    setTimeout(() => { say('A STRANGE GAME.'); say('THE ONLY WINNING MOVE IS TO LEAVE OUT COOKIES.'); voice('A strange game. The only winning move is to leave out cookies.'); }, calm ? 300 : 8500);
    return say('LAUNCHING ALL CANDY CANES. WATCH THE BIG BOARD.');
  }
  if (c === 'CHESS') return say('NOT TONIGHT. SANTA IS IN THE AIR AND I AM ON DUTY.');
  if (c === 'SNOWBALL FIGHT') return say('YOU THROW. I HAVE NO ARMS. YOU WIN.');
  if (/RUDOLPH/.test(c)) return say('NOSE ALREADY ATTACHED. BRIGHTNESS NOMINAL.');
  if (/^(HI|HELLO|JOSHUA|HO HO HO)/.test(c)) return say('HELLO. HAVE YOU BEEN GOOD THIS YEAR?');
  if (/^(YES|NO)$/.test(c)) return say(c === 'YES' ? 'MY RECORDS AGREE.' : 'HONESTY NOTED. IT HELPS.');
  say(`I DO NOT KNOW "${c}". TYPE HELP FOR COMMANDS.`);
}
$('cli').onsubmit = e => { e.preventDefault(); run($('cmd').value); $('cmd').value = ''; };
$('term').onclick = () => { if (!String(getSelection())) $('cmd').focus({ preventScroll: true }); };
$('bSim').onclick = () => sim ? COMMANDS.LIVE() : COMMANDS.REPLAY();

/* ---------- Sound ---------- */
let audio = null;
function toggleSound() {
  if (audio) { audio.close(); audio = null; window.speechSynthesis?.cancel(); }
  else { const A = window.AudioContext || window.webkitAudioContext; if (!A) return say('THIS BROWSER HAS NO SOUND.'); audio = new A(); ping(); voice('Greetings. Shall we track Santa?'); }
  $('bSound').textContent = audio ? 'Sound on' : 'Sound off'; $('bSound').setAttribute('aria-pressed', !!audio);
  say(audio ? 'SOUND ON.' : 'SOUND OFF.');
}
function ping() {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.frequency.value = 1240; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.0001, t + .7);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .7);
}
function voice(text) {
  if (!audio || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text); u.rate = .8; u.pitch = .3; speechSynthesis.speak(u);
}
$('bSound').onclick = toggleSound;

/* ---------- Map pointer ---------- */
function nearest(e) {
  const r = map.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best = -1, d = 16;
  STOPS.forEach((s, i) => { const q = Math.hypot(px(s[3]) - x, py(s[2]) - y); if (q < d) { d = q; best = i; } });
  return best;
}
map.onpointermove = e => {
  const i = nearest(e), tip = $('tip'); tip.hidden = i < 0; if (i < 0) return;
  const c = santa(now()).p.seq[i + 1]; tip.textContent = `${c.name} ${localAt(c)}`;
  const x = px(c.lon), y = py(c.lat);
  tip.style.left = Math.max(4, Math.min(W - tip.offsetWidth - 4, x + 10)) + 'px'; tip.style.top = Math.max(4, y - 32) + 'px';
};
map.onpointerleave = () => { $('tip').hidden = true; };
map.onclick = e => { const i = nearest(e); if (i >= 0) eta(i); };

/* ---------- Go ---------- */
new ResizeObserver(resize).observe($('board'));
new ResizeObserver(resize).observe($('chase'));
resize(); tick(); setInterval(tick, 250);
let drawn = -99;
(function frame(ms) {
  if (ms - drawn > (calm && !sim ? 1000 : 32)) { drawn = ms; const t = now(), s = santa(t); drawMap(t, s, ms); drawScope(s, ms); }
  requestAnimationFrame(frame);
})(performance.now());
say('GREETINGS.'); say(' '); say('SHALL WE TRACK SANTA?'); COMMANDS.WHERE(); say('TYPE HELP, OR CLICK A CITY ON THE BIG BOARD.');
