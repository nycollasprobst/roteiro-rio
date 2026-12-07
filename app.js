'use strict';
(() => {
/* ================= utilidades ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (n, c = '') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pdate = s => { if (!s || !/^\d{4}-\d\d-\d\d$/.test(s)) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const TODAY = ymd(new Date());
const fmtDay = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => { const d = pdate(s); return d ? d.toLocaleDateString('pt-BR', o).replace(/\./g, '') : 'sem data'; };
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl = v => BRL.format(+v || 0);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => { const n = +v; return Number.isFinite(n) ? n : 0; };
const str = (v, max = 300) => String(v ?? '').slice(0, max);
const hasLL = s => s && Number.isFinite(s.lat) && Number.isFinite(s.lng);
const hav = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r; const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const fmtKm = km => km < 1 ? Math.round(km * 1000) + ' m' : (km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)) + ' km';
const fmtMin = s => { const m = Math.round(s / 60); if (m < 60) return m + ' min'; const h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + r : ''); };
let toastT = 0;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); };
const COLORS = ['#ff5a46', '#0a6cff', '#12a36b', '#8b5cf6', '#f59e0b', '#ec4899', '#0891b2', '#65a30d'];
const CATS = { turismo: ['Ponto turístico', 'star'], praia: ['Praia', 'wave'], mirante: ['Mirante / trilha', 'eye'], comida: ['Restaurante / bar', 'food'], hotel: ['Hospedagem', 'bed'], transp: ['Transporte', 'bus'], chegada: ['Chegada na cidade', 'flag'], compras: ['Compras', 'bag'], outro: ['Outro', 'pin'] };
const ECATS = { comida: ['Alimentação', 'food', '#f59e0b'], transp: ['Transporte', 'bus', '#0a6cff'], hotel: ['Hospedagem', 'bed', '#8b5cf6'], ingresso: ['Ingressos e passeios', 'ticket', '#ff5a46'], compras: ['Compras', 'bag', '#ec4899'], outro: ['Outros', 'dots', '#6b7684'] };
const RJ_BBOX = [-45.1, -23.6, -40.7, -20.6];
const inRJ = (lat, lng) => lat > RJ_BBOX[1] && lat < RJ_BBOX[3] && lng > RJ_BBOX[0] && lng < RJ_BBOX[2];

/* ================= dados (no aparelho) ================= */
const LS = 'roteiro-rio-v2';
const blank = () => ({ v: 2, trip: { name: 'Minha viagem', people: ['Eu', 'Acompanhante'], budget: 0, mode: 'foot', u: 0 }, days: [], stops: [], exps: [], stays: [], at: null, modeV: 2, del: {}, done: {}, style: 'padrao', created: false });
let D = (() => { try { const o = JSON.parse(localStorage.getItem(LS)); if (o && o.v === 2) return Object.assign(blank(), o); } catch (e) { } return blank(); })();
const save = () => { try { localStorage.setItem(LS, JSON.stringify(D)); } catch (e) { toast('Sem espaço para salvar no aparelho'); } };
const commit = () => { save(); render(); };
const days = () => D.days.slice().sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || String(a.id).localeCompare(String(b.id)));
const dayIdx = id => days().findIndex(d => d.id === id);
const dayOf = id => D.days.find(d => d.id === id);
const dcol = id => COLORS[Math.max(0, dayIdx(id)) % COLORS.length];
const stopsOf = id => D.stops.filter(s => s.day === id).sort((a, b) => (a.order - b.order) || String(a.time || '').localeCompare(String(b.time || '')));
const isDone = id => !!D.done[id];
const people = () => D.trip.people || ['Eu', 'Acompanhante'];
// um modo para a viagem toda: a pé (padrão) ou carro — vale para o trajeto no mapa e para os links do Google Maps
const MODES = ['foot', 'bike', 'car'];
const modeOf = () => MODES.includes(D.trip.mode) ? D.trip.mode : 'foot';
// meio de transporte fixado para chegar a um ponto (escolhido no Roteiro); vazio = segue o botão do mapa
const legMode = s => s && MODES.includes(s.legm) ? s.legm : null;
const OSRM_URL = m => 'https://routing.openstreetmap.de/' + (m === 'car' ? 'routed-car/route/v1/driving/' : m === 'bike' ? 'routed-bike/route/v1/driving/' : 'routed-foot/route/v1/foot/');
if (D.modeV !== 2) { D.trip.mode = 'foot'; D.modeV = 2; }
const touch = o => { o.u = Date.now(); return o; };
const stays = () => D.stays || (D.stays = []);
// hospedagem válida para um dia (pelas datas; sem datas vale para a viagem toda)
function stayFor(dayId) { const ss = stays().filter(hasLL); if (!ss.length) return null; const d = dayOf(dayId);
  if (d && d.date) { const m = ss.find(h => (!h.from || h.from <= d.date) && (!h.to || h.to >= d.date)); if (m) return m; }
  return ss.find(h => !h.from && !h.to) || ss[0]; }
const atHome = day => { const h = stayFor(day); return !!(h && D.at && D.at.k === 'home' && Date.now() - D.at.t < 12 * 3600e3); };
function upsert(arr, o) { const i = D[arr].findIndex(x => x.id === o.id); touch(o); if (i >= 0) D[arr][i] = o; else D[arr].push(o); }
function remove(arr, id) { D[arr] = D[arr].filter(x => x.id !== id); D.del[id] = Date.now(); }

/* ================= estado da interface ================= */
const U = { tab: 'hoje', view: null, sel: null, place: null, pick: null, pos: null, watch: null, snap: 'half', fitted: '', drop: null, deferred: null };
function pickDay() {
  const ds = days(); if (!ds.length) return null;
  if (U.view && U.view !== 'all' && dayIdx(U.view) >= 0) return U.view;
  const t = ds.find(d => d.date === TODAY); if (t) return t.id;
  if (ds[0].date && TODAY < ds[0].date) return ds[0].id;
  const pend = ds.find(d => stopsOf(d.id).some(s => !isDone(s.id)));
  return (pend || ds[0]).id;
}
const curDay = () => pickDay();

/* ================= rotas reais (OSRM / FOSSGIS) ================= */
const RT = (() => { try { return JSON.parse(localStorage.getItem('rr-routes') || '{}'); } catch (e) { return {}; } })();
const saveRT = () => { try { const k = Object.keys(RT); if (k.length > 160) for (const x of k.slice(0, k.length - 160)) delete RT[x]; localStorage.setItem('rr-routes', JSON.stringify(RT)); } catch (e) { } };
const pending = new Set(), failed = {};
const routeKey = (id) => { const p = stopsOf(id).filter(hasLL); return p.length < 2 ? null : modeOf(id) + ':' + p.map(s => s.lng.toFixed(5) + ',' + s.lat.toFixed(5)).join(';'); };
async function fetchRoute(key) {
  if (RT[key] || pending.has(key) || (failed[key] && Date.now() - failed[key] < 60000)) return; pending.add(key);
  const [mode, coords] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  const url = `${OSRM_URL(mode)}${coords}?overview=full&geometries=geojson`;
  try {
    const r = await fetch(url); if (!r.ok) throw 0; const j = await r.json();
    if (j.code !== 'Ok' || !j.routes?.[0]) throw 0;
    RT[key] = { g: j.routes[0].geometry.coordinates.map(c => [+c[0].toFixed(5), +c[1].toFixed(5)]), legs: j.routes[0].legs.map(l => [Math.round(l.duration), Math.round(l.distance)]) };
    saveRT();
  } catch (e) { failed[key] = Date.now(); pending.delete(key); return; } pending.delete(key);
  drawRoutes(); if (U.tab === 'hoje' || U.tab === 'roteiro') renderSheet();
}
// tempo realista de carro no Rio: rota sem trânsito × fator de trânsito + espera pelo Uber/táxi
const TRAFFIC = { leve: 1.25, normal: 1.5, pesado: 1.9 }, TRAFFIC_TX = { leve: 'Leve', normal: 'Normal', pesado: 'Pesado' };
const carWait = () => Number.isFinite(+D.trip.wait) ? +D.trip.wait : 8;
const carLeg = (freeSec, meters, real) => {
  const km = meters / 1000, f = TRAFFIC[D.trip.traffic] || TRAFFIC.normal, fx = km > 40 ? 1 + (f - 1) * 0.4 : f; // estrada sofre menos que a cidade
  const drive = Math.round(freeSec * fx), wait = carWait() * 60;
  return [drive + wait, meters, real, 'car', drive, wait];
};
// bicicleta: tempo pedalando + caminhada até/desde as estações da Bike Itaú + uns 4 min para retirar e devolver
const bikeLeg = (rideSec, meters, real, a, b) => {
  let ex = 8 * 60;
  if (a && b && typeof BK !== 'undefined' && BK.st.length) { const A = nearBike(a, 'bike', 1.2), B = nearBike(b, 'dock', 1.2); ex = Math.round(((A ? A[1] : 0.3) + (B ? B[1] : 0.3)) * 1.3 / 4.5 * 3600) + 240; }
  return [Math.round(rideSec) + ex, meters, real, 'bike', Math.round(rideSec), ex];
};
const estSec = (m, km) => km / (m === 'car' ? (km > 40 ? 80 : 38) : m === 'bike' ? 13 : 4.5) * 3600;
const mkLeg = (m, sec, meters, real, a, b) => m === 'car' ? carLeg(sec, meters, real) : m === 'bike' ? bikeLeg(sec, meters, real, a, b) : [sec, meters, real, 'foot', sec, 0];
const legKey = (m, a, b) => m + ':' + a.lng.toFixed(5) + ',' + a.lat.toFixed(5) + ';' + b.lng.toFixed(5) + ',' + b.lat.toFixed(5);
const hasFixed = id => { const dm = modeOf(id); return stopsOf(id).some(s => legMode(s) && legMode(s) !== dm); };
function legsOf(id) {
  const p = stopsOf(id).filter(hasLL), dm = modeOf(id), k = routeKey(id), r = k && RT[k];
  const out = {}; // stopId -> [total s, metros, rota real?, 'car'|'bike'|'foot', s em movimento, s extra (espera do Uber / estações da bike)]
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], fx = legMode(b), m0 = fx || dm, km = hav(a, b) * 1.3; let m = m0, sec, met, real = false;
    const own = fx && fx !== dm ? RT[legKey(fx, a, b)] : null, dl = !own && !(fx && fx !== dm) ? (r && r.legs[i - 1] ? r.legs[i - 1] : (RT[legKey(dm, a, b)] || {}).legs?.[0]) : null;
    if (own) { sec = own.legs[0][0]; met = own.legs[0][1]; real = true; } else if (dl) { sec = dl[0]; met = dl[1]; real = true; }
    else { met = km * 1000; sec = estSec(m, km); }
    // sem escolha fixada: trecho longo demais a pé ou de bike vai de carro/ônibus
    if (!fx && ((m === 'foot' && met > 8000) || (m === 'bike' && met > 15000))) { m = 'car'; sec = estSec('car', met / 1000); real = false; }
    out[b.id] = mkLeg(m, sec, met, real, a, b);
  }
  return out;
}
const MODE_ICO = { car: 'car', foot: 'walk', bike: 'bike', transit: 'bus' }, MODE_GM = { car: 'driving', foot: 'walking', bike: 'bicycling', transit: 'transit' };
const legTxt = (l, id) => !l ? '' : l[3] === 'bike' ? `${ico('bike', 'sm')}≈ ${fmtMin(l[0])} · ${fmtMin(l[4])} pedalando + ${Math.round(l[5] / 60)} min estações · ${fmtKm(l[1] / 1000)}` : l[3] === 'car' ? `${ico('car', 'sm')}≈ ${fmtMin(l[0])} · ${fmtMin(l[4])} carro${l[5] ? ' + ' + Math.round(l[5] / 60) + ' min espera' : ''} · ${fmtKm(l[1] / 1000)}` : `${ico('walk', 'sm')}${l[2] ? '' : '≈ '}${fmtMin(l[0])} a pé · ${fmtKm(l[1] / 1000)}`;

/* ================= agenda automática: tempo em cada lugar + deslocamento ================= */
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// tempo médio que os visitantes costumam ficar (min) e se costuma exigir ingresso
const KNOWN = [
  [/cristo redentor|corcovado/, 150, 1], [/pao de acucar|bondinho|morro da urca/, 150, 1], [/aquario|aquarrio/, 120, 1],
  [/museu do amanha/, 120, 1], [/jardim botanico/, 120, 1], [/parque lage/, 75, 0], [/escadaria selaron/, 40, 0],
  [/real gabinete/, 40, 0], [/confeitaria colombo/, 60, 0], [/maracana/, 90, 1], [/museu de arte do rio/, 90, 1],
  [/theatro municipal|teatro municipal/, 60, 1], [/ilha fiscal/, 120, 1], [/museu imperial/, 90, 1], [/museu nacional/, 90, 1],
  [/forte de copacabana/, 75, 1], [/ccbb|centro cultural banco do brasil/, 90, 0], [/futuros|oi futuro/, 75, 0],
  [/arcos da lapa|escadaria da lapa/, 40, 0], [/arpoador/, 60, 0], [/dona marta/, 45, 0], [/pedra bonita/, 150, 0],
  [/pedra da gavea/, 360, 0], [/dois irmaos/, 180, 0], [/vista chinesa|mesa do imperador/, 30, 0], [/mureta da urca/, 60, 0],
  [/boulevard olimpico|praca maua/, 60, 0], [/passeio de barco|escuna|lancha|barco/, 300, 1], [/rodoviaria|aeroporto|estacao|terminal/, 30, 0],
  [/mosteiro|igreja|convento|catedral/, 40, 0], [/museu|centro cultural|galeria/, 90, 0], [/trilha/, 180, 0], [/mirante/, 40, 0],
  [/praia|prainha/, 180, 0], [/parque|jardim/, 90, 0], [/shopping/, 90, 0], [/feira|mercado/, 60, 0],
  [/restaurante|churrascaria|pizzaria|almoco|jantar/, 75, 0], [/\bbar\b|boteco|botequim|samba/, 90, 0], [/cafe|cafeteria|padaria|confeitaria|sorveteria/, 45, 0]];
const CAT_DUR = { chegada: 20, turismo: 75, praia: 150, mirante: 45, comida: 75, hotel: 0, transp: 20, compras: 60, outro: 45 };
const known = s => { const n = norm(s.name); return KNOWN.find(k => k[0].test(n)); };
const estDur = s => { if (s.cat === 'chegada') return CAT_DUR.chegada; const k = known(s); return k ? k[1] : (CAT_DUR[s.cat] ?? 45); };
const durOf = s => s.dur > 0 ? s.dur : estDur(s);
const paidHint = s => { if (s.cat === 'chegada') return false; const k = known(s); return !!(k && k[2]); };
const toMin = t => { const m = /^(\d\d):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const hm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
const fmtDur = m => { m = Math.round(m); if (m < 60) return m + ' min'; const h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? pad(r) : ''); };
// horário previsto de chegada e saída de cada ponto (respeita horários que você marcou)
/* ================= horário de funcionamento ================= */
// 1) o que você informar no ponto; 2) senão, o horário do OpenStreetMap (busca automática, sem cadastro)
const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], WD_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const OH = (() => { try { return JSON.parse(localStorage.getItem('rr-oh') || '{}'); } catch (e) { return {}; } })();
const ohKey = s => s.lat.toFixed(4) + ',' + s.lng.toFixed(4);
const ohGet = s => hasLL(s) ? OH[ohKey(s)] : null;
const ohKnown = s => { const c = ohGet(s); return !!(c && Date.now() - c.t < 14 * 864e5); };
// entende os formatos mais comuns: "Tu-Su 10:00-17:00; Mo off", "Mo-Fr 09:00-12:00,14:00-18:00", "24/7"
function parseOH(oh, wd) {
  if (!oh) return null; let res = null, used = false, parsed = 0, bad = 0;
  for (let rule of String(oh).split(';')) {
    rule = rule.trim(); if (!rule) continue;
    if (rule === '24/7') { res = { open: '00:00', close: '23:59' }; used = true; continue; }
    const m = rule.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:\s*[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su|PH))*)?\s*(off|closed|(?:\d{1,2}:\d\d\s*-\s*\d{1,2}:\d\d\+?\s*,?\s*)+)$/i);
    if (!m) { bad++; continue; }
    parsed++; let hit = !m[1];
    if (m[1]) for (const part of m[1].split(',')) { const [x, y] = part.split('-').map(t => t.trim()); if (x === 'PH') continue; const i = WD.indexOf(x), j = y ? WD.indexOf(y) : i; if (i < 0 || j < 0) continue; if (i <= j ? (wd >= i && wd <= j) : (wd >= i || wd <= j)) hit = true; }
    if (!hit) continue; used = true;
    if (/off|closed/i.test(m[2])) { res = { closed: true }; continue; }
    const t = [...m[2].matchAll(/(\d{1,2}):(\d\d)\s*-\s*(\d{1,2}):(\d\d)/g)];
    if (t.length) res = { open: pad(t[0][1]) + ':' + t[0][2], close: (t[t.length - 1][3] === '24' ? '23:59' : pad(t[t.length - 1][3]) + ':' + t[t.length - 1][4]) };
  }
  // regras entendidas que não incluem o dia = fechado nesse dia (como no OpenStreetMap)
  return used ? res : (parsed && !bad ? { closed: true } : null);
}
// horários oficiais divulgados pelos próprios locais (abre, fecha, última entrada) — conferidos em dez/2026
// semana: [dom, seg, ter, qua, qui, sex, sáb]; null = fechado
const H = (o, c, l) => ({ open: o, close: c, last: l }), ALL = h => [h, h, h, h, h, h, h];
const OFFICIAL = [
  { re: /cristo redentor|corcovado/, w: ALL(H('08:00', '', '18:00')), note: 'Última entrada = último trem/van de subida' },
  { re: /pao de acucar|bondinho|morro da urca/, w: [H('07:30', '21:00', '19:30'), ...Array(5).fill(H('08:30', '21:00', '19:30')), H('07:30', '21:00', '19:30')], note: 'Última entrada = último embarque de subida' },
  { re: /aquario|aquarrio/, w: [H('09:00', '18:00', '17:00'), ...Array(5).fill(H('09:00', '17:00', '16:00')), H('09:00', '18:00', '17:00')], note: 'Feriados seguem o horário de fim de semana' },
  { re: /museu do amanha/, w: [H('10:00', '18:00', '17:00'), null, ...Array(5).fill(H('10:00', '18:00', '17:00'))] },
  { re: /real gabinete/, w: [null, ...Array(5).fill(H('10:00', '17:00', '')), null] },
  { re: /museu de arte do rio|^mar$|\bmar museu/, w: [H('11:00', '18:00', '17:00'), H('11:00', '18:00', '17:00'), H('11:00', '18:00', '17:00'), null, H('11:00', '18:00', '17:00'), H('11:00', '18:00', '17:00'), H('11:00', '18:00', '17:00')] },
  { re: /maracana/, w: ALL(H('09:00', '17:00', '16:30')), note: 'Em dia de jogo o tour fecha mais cedo' },
  { re: /forte de copacabana/, w: [H('10:00', '19:00', ''), null, ...Array(5).fill(H('10:00', '19:00', ''))] },
  { re: /museu imperial/, w: [H('10:00', '18:00', '17:15'), null, ...Array(5).fill(H('10:00', '18:00', '17:15'))] },
  { re: /futuros|oi futuro/, w: [H('11:00', '20:00', ''), null, null, H('11:00', '20:00', ''), H('11:00', '20:00', ''), H('11:00', '20:00', ''), H('11:00', '20:00', '')] },
  { re: /ccbb|centro cultural banco do brasil/, w: [H('09:00', '20:00', ''), H('09:00', '20:00', ''), null, H('09:00', '20:00', ''), H('09:00', '20:00', ''), H('09:00', '20:00', ''), H('09:00', '20:00', '')] },
  { re: /museu (casa )?do pontal/, w: [H('10:00', '18:00', '17:30'), null, null, null, H('10:00', '18:00', '17:30'), H('10:00', '18:00', '17:30'), H('10:00', '18:00', '17:30')] },
  { re: /bioparque/, w: [H('09:00', '17:00', '16:00'), null, null, H('09:00', '17:00', '16:00'), H('09:00', '17:00', '16:00'), H('09:00', '17:00', '16:00'), H('09:00', '17:00', '16:00')] },
  { re: /jardim botanico/, w: [H('08:00', '17:00', ''), H('08:00', '17:00', ''), H('08:00', '17:00', ''), H('11:00', '17:00', ''), H('08:00', '17:00', ''), H('08:00', '17:00', ''), H('08:00', '17:00', '')] },
  { re: /parque lage/, w: ALL(H('08:00', '17:00', '')) }];
const officialOf = s => { const n = norm(s.name); return OFFICIAL.find(o => o.re.test(n)) || null; };
const weekdayOf = dayId => { const d = dayOf(dayId), dt = d && pdate(d.date); return dt ? dt.getDay() : null; };
function hoursOf(s) {
  if (isArr(s)) return null;
  const wd = weekdayOf(s.day); let h = null;
  if (s.open || s.close || s.last || (s.offd && s.offd.length)) {
    if (wd != null && (s.offd || []).includes(wd)) return { closed: true, src: 'me' };
    h = { open: s.open || '', close: s.close || '', last: s.last || '', src: 'me' };
  } else {
    const o = officialOf(s);
    if (o && wd != null) { const d = o.w[wd]; h = d ? { ...d, src: 'guia', note: o.note || '' } : { closed: true, src: 'guia' }; }
    else if (o) h = { src: 'guia', raw: 'Varia conforme o dia da semana' };
    else { const c = ohGet(s); if (c && c.oh) { const r = wd == null ? null : parseOH(c.oh, wd); h = r ? { ...r, last: '', raw: c.oh, src: 'osm' } : { raw: c.oh, src: 'osm' }; } }
  }
  // última entrada não divulgada: estima 30 min antes de fechar
  if (h && !h.closed && !h.last && h.close) { h.last = hm(toMin(h.close) - 30); h.lastEst = true; }
  return h;
}
// nível de urgência do horário: bad = não dá (fechado / depois da última entrada), warn = apertado, ok = tranquilo
function hoursWarn(h, arr, dep) {
  if (!h) return null;
  if (h.closed) return { lvl: 'bad', msg: 'Fechado neste dia da semana' };
  const o = toMin(h.open), c = toMin(h.close), l = toMin(h.last);
  if (l != null && arr > l) return { lvl: 'bad', msg: `Chega ${hm(arr)}, depois da última entrada (${h.last}${h.lastEst ? ', estimada' : ''})` };
  if (c != null && arr >= c) return { lvl: 'bad', msg: `Chega ${hm(arr)}, depois do fechamento (${h.close})` };
  if (o != null && arr < o && o - arr >= 10) return { lvl: 'warn', msg: `Chega ${hm(arr)}, antes de abrir (${h.open})` };
  if (c != null && dep > c) return { lvl: 'warn', msg: `Fecha às ${h.close}: só ${fmtDur(c - arr)} lá dentro (planejado ${fmtDur(dep - arr)})` };
  if (l != null && l - arr < 30) return { lvl: 'warn', msg: `Chega ${hm(arr)}, só ${l - arr} min antes da última entrada (${h.last})` };
  if (c != null || l != null) return { lvl: 'ok', msg: `Aberto até ${h.close || '—'}${h.last ? ' · última entrada ' + h.last : ''}` };
  return null;
}
const URG = { bad: ['URGENTE', 'bad'], warn: ['ATENÇÃO', 'warn'], ok: ['OK', 'ok'] };
const urgPill = (w, short) => w ? `<span class="urg ${w.lvl}"><b>${URG[w.lvl][0]}</b>${short && w.lvl === 'ok' ? '' : ' ' + esc(w.msg)}</span>` : '';
function dayAlerts(dayId) {
  const sc = schedule(dayId), l = stopsOf(dayId).filter(s => !isDone(s.id)), bad = l.filter(s => sc.by[s.id].hw && sc.by[s.id].hw.lvl === 'bad'), warn = l.filter(s => sc.by[s.id].hw && sc.by[s.id].hw.lvl === 'warn');
  if (!bad.length && !warn.length) return '';
  const lv = bad.length ? 'bad' : 'warn', all = [...bad, ...warn];
  return `<div class="alertbox ${lv}"><div class="ah">${ico('clock', 'sm')}<b>${bad.length ? `${bad.length} ${bad.length === 1 ? 'ponto não vai dar' : 'pontos não vão dar'} no horário` : `${warn.length} ${warn.length === 1 ? 'ponto com horário apertado' : 'pontos com horário apertado'}`}</b></div>
    <p>Reorganize a ordem ou os horários para não perder a entrada:</p>
    <div class="al">${all.map(s => `<button data-act="stop" data-id="${esc(s.id)}"><i class="${sc.by[s.id].hw.lvl}"></i><span><b>${stopsOf(dayId).indexOf(s) + 1}. ${esc(s.name)}</b><small>${esc(sc.by[s.id].hw.msg)}</small></span>${ico('chev', 'sm')}</button>`).join('')}</div></div>`;
}
// busca o horário no OpenStreetMap (Overpass), um ponto por vez
const OHQ = []; let ohBusy = false;
function queueOH(list, first) { for (const s of list) if (hasLL(s) && !ohKnown(s) && !OHQ.includes(s.id)) first ? OHQ.unshift(s.id) : OHQ.push(s.id); runOH(); }
async function runOH() {
  if (ohBusy || !navigator.onLine) return; ohBusy = true;
  while (OHQ.length) {
    const s = D.stops.find(x => x.id === OHQ[0]); OHQ.shift(); if (!s || !hasLL(s) || ohKnown(s)) continue;
    try {
      const q = `[out:json][timeout:15];nwr(around:160,${s.lat},${s.lng})["opening_hours"];out tags center 40;`;
      const r = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)); if (!r.ok) throw 0;
      const els = (await r.json()).elements || [], toks = norm(s.name).split(/[^a-z0-9]+/).filter(t => t.length > 3 && !/praia|museu|parque|igreja|centro|cultural|portugues/.test(t) || t.length > 6);
      const cand = els.map(e => { const t = e.tags || {}, c = e.center || e, n = norm(t.name || ''); const sc = toks.filter(k => n.includes(k)).length; return { oh: t.opening_hours, n: t.name || '', sc, d: hav({ lat: c.lat, lng: c.lon }, s), poi: !!(t.tourism || t.amenity || t.leisure || t.historic || t.shop) }; }).filter(x => x.oh);
      cand.sort((x, y) => (y.sc - x.sc) || (y.poi - x.poi) || (x.d - y.d));
      const best = cand.find(x => x.sc > 0) || cand.find(x => x.poi && x.d < 0.06);
      OH[ohKey(s)] = { oh: best ? String(best.oh).slice(0, 200) : '', n: best ? String(best.n).slice(0, 80) : '', t: Date.now() };
      try { localStorage.setItem('rr-oh', JSON.stringify(OH)); } catch (e) { }
      if (U.tab === 'hoje' || U.tab === 'roteiro' || U.sel) renderSheet();
    } catch (e) { break; }
    await new Promise(ok => setTimeout(ok, 1100));
  }
  ohBusy = false;
}
function schedule(dayId) {
  const l = stopsOf(dayId), legs = legsOf(dayId), out = {}; let t = null, travel = 0, visit = 0;
  l.forEach((s, j) => {
    const fixed = toMin(s.time), mv = j && legs[s.id] ? Math.round(legs[s.id][0] / 60) : 0;
    let arr = t == null ? (fixed ?? 540) : t + mv, wait = 0, late = 0;
    if (fixed != null && t != null) { if (fixed > arr) { wait = fixed - arr; arr = fixed; } else if (arr - fixed >= 10) late = arr - fixed; }
    const dur = durOf(s), hrs = hoursOf(s); out[s.id] = { arr, dep: arr + dur, dur, wait, late, auto: !(s.dur > 0), mv, hrs, hw: hoursWarn(hrs, arr, arr + dur) };
    t = arr + dur; travel += mv; visit += dur;
  });
  const first = l[0] && out[l[0].id], last = l.length && out[l[l.length - 1].id];
  const res = { by: out, start: first ? first.arr : null, end: last ? last.dep : null, travel, visit, leave: null, back: null, leaveLeg: null, backLeg: null };
  // saída da hospedagem de manhã e volta no fim do dia (menos no último dia, a não ser que você mude)
  const stay = stayFor(dayId), fLL = l.find(hasLL), lLL = [...l].reverse().find(hasLL);
  // no dia de trocar de hospedagem, sai da anterior e volta para a nova
  const pi = dayIdx(dayId), prev = pi > 0 ? stayFor(days()[pi - 1].id) : null, from = prev && stay && prev.id !== stay.id ? prev : stay;
  res.leaveStay = isArr(l[0]) ? null : from; res.arrive = isArr(l[0]) ? l[0] : null;
  if (from && fLL && first && !isArr(l[0])) { res.leaveLeg = legBetween(from, fLL, dayId); res.leave = first.arr - Math.round(res.leaveLeg[0] / 60); res.travel += Math.round(res.leaveLeg[0] / 60); }
  if (stay && lLL && last && returnsHome(dayId)) { res.backLeg = uberLeg(lLL, stay); res.back = last.dep + Math.round(res.backLeg[0] / 60); res.travel += Math.round(res.backLeg[0] / 60); }
  return res;
}
// local de chegada na cidade (rodoviária, aeroporto…): o dia começa nele, sem trajeto antes
const isArr = s => !!s && s.cat === 'chegada';
const arrOf = dayId => { const f = stopsOf(dayId)[0]; return isArr(f) ? f : null; };
// volta para a hospedagem? padrão: sim, menos no último dia da viagem
const returnsHome = dayId => { const d = dayOf(dayId); if (d && typeof d.ret === 'boolean') return d.ret; return dayIdx(dayId) < days().length - 1; };
// trecho entre a hospedagem e um ponto (mesmo critério de tempo dos outros trechos)
// volta para a hospedagem no fim do dia: sempre de Uber (trânsito + espera)
const uberLeg = (a, b) => { const km = hav(a, b) * 1.3; return carLeg(estSec('car', km), km * 1000, false); };
function legBetween(a, b, dayId) {
  const km = hav(a, b) * 1.3, m = km * 1000;
  const dm = modeOf(dayId);
  if (dm === 'car' || (dm === 'foot' && m > 8000) || (dm === 'bike' && m > 15000)) return carLeg(estSec('car', km), m, false);
  return mkLeg(dm, estSec(dm, km), m, false, a, b);
}
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

/* ================= chegada ao vivo: "se sair agora, chega às…" ================= */
const LIVE = {}; let liveBusy = null;
const liveProf = (to, dayId) => { const m = legMode(to) || modeOf(dayId), km = hav(U.pos, to) * 1.3; return legMode(to) ? m : m === 'car' || (m === 'foot' && km > 8) || (m === 'bike' && km > 15) ? 'car' : m; };
// trecho da sua localização atual até o ponto (rota real quando a internet deixa; estimativa enquanto isso)
function liveLeg(to, dayId) {
  if (!U.pos || !hasLL(to)) return null;
  const prof = liveProf(to, dayId), c = LIVE[to.id];
  if (c && c.prof === prof && hav(c.p, U.pos) < 0.15 && hav(c.to, to) < 0.02) return mkLeg(prof, c.sec, c.m, true, U.pos, to);
  fetchLive(to, prof);
  const km = hav(U.pos, to) * 1.3; return mkLeg(prof, estSec(prof, km), km * 1000, false, U.pos, to);
}
async function fetchLive(to, prof) {
  const k = to.id + prof; if (!navigator.onLine || liveBusy === k || (failed['live' + k] && Date.now() - failed['live' + k] < 60000)) return;
  liveBusy = k; const p = { ...U.pos };
  try {
    const url = `${OSRM_URL(prof)}${p.lng.toFixed(5)},${p.lat.toFixed(5)};${to.lng.toFixed(5)},${to.lat.toFixed(5)}?overview=false`;
    const r = await fetch(url); if (!r.ok) throw 0; const j = await r.json(); if (j.code !== 'Ok' || !j.routes?.[0]) throw 0;
    LIVE[to.id] = { p, to: { lat: to.lat, lng: to.lng }, prof, sec: Math.round(j.routes[0].duration), m: Math.round(j.routes[0].distance) };
  } catch (e) { failed['live' + k] = Date.now(); }
  liveBusy = null; if (U.tab === 'hoje' || U.sel) renderSheet();
}
// refaz o resto do dia a partir de agora: chegada no próximo ponto, horários seguintes e volta para a hospedagem
function liveDay(dayId) {
  const l = stopsOf(dayId), nx = l.find(s => !isDone(s.id)); if (!nx || !hasLL(nx) || !U.pos) return null;
  const lg = liveLeg(nx, dayId); if (!lg || lg[1] > 150000) return null; // longe demais (ainda em casa, antes da viagem)
  const sc = schedule(dayId), legs = legsOf(dayId), today = dayOf(dayId)?.date === TODAY, i0 = l.indexOf(nx);
  const arr0 = nowMin() + Math.round(lg[0] / 60), by = {}; let t = null;
  for (let j = i0; j < l.length; j++) {
    const s = l[j]; if (j > i0 && isDone(s.id)) continue;
    const fixed = toMin(s.time); let arr = t == null ? arr0 : t + (legs[s.id] ? Math.round(legs[s.id][0] / 60) : 0);
    if (t != null && fixed != null && fixed > arr) arr = fixed;
    const dur = durOf(s); by[s.id] = { arr, dep: arr + dur, hw: hoursWarn(hoursOf(s), arr, arr + dur) }; t = arr + dur;
  }
  const back = sc.back != null && sc.backLeg ? t + Math.round(sc.backLeg[0] / 60) : null;
  const risk = today ? l.filter(s => by[s.id] && by[s.id].hw && by[s.id].hw.lvl === 'bad' && !(sc.by[s.id].hw && sc.by[s.id].hw.lvl === 'bad')) : [];
  return { nx, lg, arr: arr0, diff: arr0 - sc.by[nx.id].arr, today, by, back, risk, fixed: toMin(nx.time) };
}
function liveBox(dayId) {
  const L = liveDay(dayId);
  if (!L) return !U.pos && navigator.geolocation ? `<button class="livebtn" data-act="live">${ico('locate', 'sm')}<span><b>Saber a que horas chego</b><small>Usa sua localização para calcular a chegada agora</small></span>${ico('chev', 'sm')}</button>` : '';
  const st = !L.today ? '' : L.diff > 10 ? `<em class="bad">${fmtDur(L.diff)} atrasado</em>` : L.diff < -10 ? `<em class="ok">${fmtDur(-L.diff)} adiantado</em>` : `<em class="ok">no horário</em>`;
  const early = L.fixed != null && L.arr < L.fixed - 10 ? `<span class="ls">Marcado ${hm(L.fixed)} · pode sair até <b>${hm(L.fixed - Math.round(L.lg[0] / 60))}</b></span>` : '';
  return `<div class="live"><span class="lpulse"></span><div class="lt"><small>Se sair agora, chega às</small><div class="lrow"><b>${hm(L.arr)}</b>${st}</div><span class="ls">${legTxt(L.lg)}${L.lg[2] ? '' : ' · estimado'}</span>${early}${L.today && L.back != null ? `<span class="ls">${ico('home', 'sm')}Volta à hospedagem ≈ <b>${hm(L.back)}</b>${L.back >= 1440 ? ' (madrugada)' : ''}</span>` : ''}</div></div>
    ${L.risk.length ? `<div style="margin-top:8px">${L.risk.slice(0, 2).map(s => `<div class="urg bad" style="margin-top:4px"><b>URGENTE</b> Com o horário de agora, ${esc(s.name)}: ${esc(L.by[s.id].hw.msg.charAt(0).toLowerCase() + L.by[s.id].hw.msg.slice(1))}</div>`).join('')}</div>` : ''}`;
}


/* ================= Bike Itaú: estações no mapa (dados abertos GBFS da Tembici, ao vivo) ================= */
const GBFS = 'https://riodejaneiro.publicbikesystem.net/customer/gbfs/v3.0/';
const BK = (() => { let c = {}; try { c = JSON.parse(localStorage.getItem('rr-bikes') || '{}'); } catch (e) { } return { on: (() => { try { return localStorage.getItem('rr-bike') === '1'; } catch (e) { return false; } })(), st: Array.isArray(c.st) ? c.st : [], at: c.at || 0, loading: false, err: false }; })();
let bikeMarkers = [], bikeTimer = null;
const bkName = n => String(n || 'Estação').replace(/^\s*\d+\s*[-–]\s*/, '').trim() || 'Estação';
const jget = async u => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw 0; return r.json(); };
async function bikesGBFS() {
  const [info, stat] = await Promise.all([jget(GBFS + 'station_information'), jget(GBFS + 'station_status')]);
  const S = {}; for (const x of (stat.data && stat.data.stations) || []) S[x.station_id] = x;
  return ((info.data && info.data.stations) || []).filter(x => Number.isFinite(+x.lat) && Number.isFinite(+x.lon)).map(x => {
    const t = S[x.station_id] || {}, nm = Array.isArray(x.name) ? ((x.name.find(n => /pt/i.test(n.language || '')) || x.name[0] || {}).text) : x.name;
    const eb = (t.vehicle_types_available || []).filter(v => /^e/i.test(v.vehicle_type_id || '')).reduce((a, v) => a + (+v.count || 0), 0);
    return { id: String(x.station_id), name: bkName(nm), lat: +x.lat, lng: +x.lon, cap: +x.capacity || 0, bikes: +(t.num_vehicles_available ?? t.num_bikes_available ?? 0) || 0, docks: +(t.num_docks_available ?? 0) || 0, eb, ok: t.is_renting !== false && t.is_renting !== 0 && t.is_installed !== false && t.is_installed !== 0 };
  });
}
async function bikesCityBikes() {
  const j = await jget('https://api.citybik.es/v2/networks/bikerio?fields=stations');
  return ((j.network && j.network.stations) || []).map(x => ({ id: String(x.id), name: bkName(x.name), lat: +x.latitude, lng: +x.longitude, cap: 0, bikes: +x.free_bikes || 0, docks: +x.empty_slots || 0, eb: +(x.extra && x.extra.ebikes) || 0, ok: !(x.extra && x.extra.renting === 0) })).filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lng));
}
async function loadBikes(force) {
  if (BK.loading || !navigator.onLine) return; if (!force && BK.st.length && Date.now() - BK.at < 110000) return;
  BK.loading = true; bikeFab();
  let st = null; try { st = await bikesGBFS(); } catch (e) { try { st = await bikesCityBikes(); } catch (e2) { } }
  BK.loading = false;
  if (st && st.length) { BK.st = st; BK.at = Date.now(); BK.err = false; try { localStorage.setItem('rr-bikes', JSON.stringify({ at: BK.at, st })); } catch (e) { } }
  else { BK.err = true; if (BK.on && !BK.st.length) toast('Não consegui carregar as estações da Bike Itaú agora'); }
  bikeFab(); drawBikes(); if (U.place && U.place.bike) { const n = BK.st.find(x => x.id === U.place.bike.id); if (n) U.place.bike = n; } if (U.sel || U.place || U.tab === 'hoje') renderSheet();
}
function bikeFab() { const b = $('#bBike'); if (!b) return; b.classList.toggle('bk', BK.on); b.classList.toggle('busy', BK.on && BK.loading); b.setAttribute('aria-pressed', BK.on); }
function toggleBikes() {
  BK.on = !BK.on; try { localStorage.setItem('rr-bike', BK.on ? '1' : '0'); } catch (e) { }
  bikeFab(); clearInterval(bikeTimer); bikeTimer = null;
  if (BK.on) { loadBikes(true); bikeTimer = setInterval(() => { if (!document.hidden) loadBikes(); }, 120000); toast(BK.st.length ? 'Bike Itaú ligado: o número é de bicicletas livres agora' : 'Carregando estações da Bike Itaú…'); if (map && map.getZoom() < 11.8) { const d = curDay(), nx = d && stopsOf(d).find(x => !isDone(x.id) && hasLL(x)), t = U.pos && hav(U.pos, { lat: -22.93, lng: -43.2 }) < 40 ? U.pos : nx || null; if (t) flyTo(t.lng, t.lat, 13.5); else map.easeTo({ zoom: 12.5, duration: 600 }); } }
  else toast('Estações da Bike Itaú escondidas');
  drawBikes(); renderSheet();
}
function drawBikes() {
  if (!map) return;
  bikeMarkers.forEach(m => m.remove()); bikeMarkers = [];
  const src = map.getSource && map.getSource('bikes');
  if (src) src.setData({ type: 'FeatureCollection', features: BK.on ? BK.st.map(x => ({ type: 'Feature', properties: { id: x.id, e: x.bikes ? 0 : 1 }, geometry: { type: 'Point', coordinates: [x.lng, x.lat] } })) : [] });
  if (!BK.on || !BK.st.length || map.getZoom() < 11.8) return;
  const b = map.getBounds(), c = map.getCenter(), cc = { lat: c.lat, lng: c.lng };
  const vis = BK.st.filter(x => b.contains([x.lng, x.lat])).sort((x, y) => hav(cc, x) - hav(cc, y)).slice(0, 90);
  for (const x of vis) {
    const el = document.createElement('div'); el.className = 'bkm';
    el.innerHTML = `<button class="bkb${!x.ok ? ' off' : x.bikes ? '' : ' empty'}${U.place && U.place.bike && U.place.bike.id === x.id ? ' sel' : ''}" aria-label="Bike Itaú ${esc(x.name)}: ${x.bikes} bicicletas">${ico('bike')}<b>${x.ok ? x.bikes : '×'}</b></button>`;
    el.addEventListener('click', ev => { ev.stopPropagation(); openBike(x.id); });
    bikeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -7] }).setLngLat([x.lng, x.lat]).addTo(map));
  }
}
function openBike(id) {
  const x = BK.st.find(y => y.id === id); if (!x) return;
  closePlaceSilent(); U.sel = null; U.stay = null; U.place = { bike: x, name: x.name, lat: x.lat, lng: x.lng };
  renderSheet(); if (U.snap !== 'half') setSnap('half'); flyTo(x.lng, x.lat, 15.5); setTimeout(drawBikes, 900);
}
const bkAge = () => { if (!BK.at) return ''; const m = Math.round((Date.now() - BK.at) / 60000); return m < 1 ? 'agora há pouco' : m < 60 ? `há ${m} min` : 'às ' + new Date(BK.at).toTimeString().slice(0, 5); };
const nearBike = (p, need, max = 0.6) => { let best = null, bd = 1e9; for (const x of BK.st) { if (!x.ok || (need === 'bike' && !x.bikes) || (need === 'dock' && !x.docks)) continue; const d = hav(p, x); if (d < bd) { bd = d; best = x; } } return best && bd <= max ? [best, bd] : null; };
// a pé × bike × Uber, com estimativas no mesmo critério (bike: 12 km/h + 4 min para retirar e devolver)
function tripCompare(from, to) {
  const km = hav(from, to) * 1.3, walk = km / 4.5 * 60, car = carLeg(km / (km > 40 ? 80 : 38) * 3600, km * 1000, false)[0] / 60;
  const A = nearBike(from, 'bike'), B = nearBike(to, 'dock');
  const bike = A && B && A[0].id !== B[0].id ? (A[1] * 1.3 / 4.5 * 60) + 2 + (hav(A[0], B[0]) * 1.3 / 12 * 60) + 2 + (B[1] * 1.3 / 4.5 * 60) : null;
  return { km, walk, car, bike, A, B };
}
function bikeCompareBox(from, to, fromTxt) {
  if (!BK.on || !BK.st.length || !from || !to || !hasLL(to)) return '';
  const T = tripCompare(from, to); if (T.km > 40) return '';
  const opts = [['walk', 'A pé', T.walk], ['bike', 'Bike Itaú', T.bike], ['car', 'Uber', T.car]].filter(o => o[2] != null && (o[0] !== 'walk' || T.km < 9)), best = opts.reduce((a, o) => o[2] < a[2] ? o : a, opts[0]);
  const fm = m => fmtDur(Math.max(1, Math.round(m)));
  return `<div class="bkcmp"><div class="bkh">${ico('bike', 'sm')}<b>Qual o jeito mais rápido?</b><small>${esc(fromTxt)}</small></div><div class="bkopts">${opts.map(o => `<div class="${o === best ? 'best' : ''}${o[0] === 'bike' ? ' bk' : ''}"><small>${o[1]}</small><b>≈ ${fm(o[2])}</b>${o === best ? '<em>mais rápido</em>' : ''}</div>`).join('')}</div>
    ${T.bike != null ? `<p class="tiny" style="margin:8px 0 0">Retire na <button class="lnk" data-act="bike" data-id="${esc(T.A[0].id)}">${esc(T.A[0].name)}</button> (${fmtKm(T.A[1])}, ${T.A[0].bikes} bikes) e devolva na <button class="lnk" data-act="bike" data-id="${esc(T.B[0].id)}">${esc(T.B[0].name)}</button> (${fmtKm(T.B[1])} do destino, ${T.B[0].docks} vagas).</p>`
      : `<p class="tiny mut" style="margin:8px 0 0">Bike Itaú não compensa aqui: ${!T.A ? 'nenhuma estação com bicicleta a até 600 m da saída' : !T.B ? 'nenhuma estação com vaga a até 600 m do destino' : 'a mesma estação serve a saída e o destino'}.</p>`}
    <p class="tiny mut" style="margin:4px 0 0">Estimativas · bicicletas atualizadas ${bkAge()}</p></div>`;
}
function renderBikeCard() {
  const x = U.place.bike, away = U.pos ? hav(U.pos, x) : null;
  const near = D.created ? D.stops.filter(s => hasLL(s) && hav(s, x) < 0.5).sort((a, b) => hav(a, x) - hav(b, x)).slice(0, 3) : [];
  return `<div class="shead"><button class="btn line ic sm" data-act="closeplace" aria-label="Fechar">${ico('x', 'sm')}</button><div style="flex:1"><div class="eyebrow" style="color:#ec7000">Bike Itaú · estação</div><h2>${esc(x.name)}</h2></div></div>
  ${!x.ok ? `<div class="banner warnb">${ico('info', 'sm')}<span>Estação fora de operação no momento.</span></div>` : ''}
  <div class="plan bkplan"><div><small>Bicicletas livres</small><b>${x.bikes}</b>${x.eb ? `<small>${x.eb} elétrica${x.eb > 1 ? 's' : ''}</small>` : ''}</div><div><small>Vagas p/ devolver</small><b>${x.docks}</b></div><div><small>${away != null ? 'De você' : 'Capacidade'}</small><b>${away != null ? fmtKm(away) : (x.cap || x.bikes + x.docks)}</b>${away != null ? `<small>≈ ${fmtDur(Math.max(1, Math.round(away * 1.3 / 4.5 * 60)))} a pé</small>` : ''}</div></div>
  <p class="tiny mut" style="margin:-4px 0 12px">Atualizado ${bkAge()}. Os números mudam a todo momento.</p>
  ${near.length ? `<div class="eyebrow" style="margin:0 0 6px">Perto do seu roteiro</div><div class="stack8" style="margin-bottom:12px">${near.map(s => `<button class="li" style="border-radius:12px;background:var(--surface)" data-act="stop" data-id="${esc(s.id)}"><span class="lic" style="background:${dcol(s.day)};color:#fff">${ico(pinIcon(s), 'sm')}</span><span><b>${esc(s.name)}</b><small>Dia ${dayIdx(s.day) + 1} · a ${fmtKm(hav(s, x))} desta estação</small></span>${ico('chev', 'chev')}</button>`).join('')}</div>` : ''}
  <div class="btns fill"><a class="btn pri" style="background:#ec7000" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}&travelmode=walking" target="_blank" rel="noopener">${ico('walk')}Ir a pé até a estação</a></div>
  <div class="btns fill" style="margin-top:8px"><a class="btn line sm" href="https://bikeitau.com.br/bikerio/" target="_blank" rel="noopener">${ico('bike', 'sm')}Planos e app Bike Itaú</a></div>`;
}

/* ================= foto e resumo de cada lugar (Wikipédia em português) ================= */
const WK = (() => { try { return JSON.parse(localStorage.getItem('rr-wiki') || '{}'); } catch (e) { return {}; } })();
const saveWK = () => { try { const k = Object.keys(WK); if (k.length > 150) for (const x of k.slice(0, k.length - 150)) delete WK[x]; localStorage.setItem('rr-wiki', JSON.stringify(WK)); } catch (e) { } };
const wkKey = s => norm(s.name).trim() + '@' + (hasLL(s) ? s.lat.toFixed(3) + ',' + s.lng.toFixed(3) : '');
const wkSkip = s => !s || !s.name || s.name.trim().length < 3 || s.cat === 'hotel';
const wkGet = s => { if (wkSkip(s)) return null; const c = WK[wkKey(s)]; return c && c.title && !c.hide ? c : null; };
const wkKnown = s => { const c = WK[wkKey(s)]; return !!(c && (c.title || c.hide || Date.now() - c.at < 7 * 864e5)); };
const wkLoading = s => !wkSkip(s) && !wkKnown(s) && navigator.onLine;
const WKQ = []; let wkBusy = false;
function queueWiki(list, first) { for (const s of list) if (!wkSkip(s) && !wkKnown(s) && !WKQ.includes(s.id)) first ? WKQ.unshift(s.id) : WKQ.push(s.id); runWiki(); }
async function runWiki() {
  if (wkBusy || !navigator.onLine) return; wkBusy = true;
  while (WKQ.length) {
    const s = D.stops.find(x => x.id === WKQ[0]); WKQ.shift(); if (wkSkip(s) || wkKnown(s)) continue;
    try { WK[wkKey(s)] = await wikiFind(s); saveWK(); if (U.tab === 'hoje' || U.tab === 'roteiro' || U.sel) renderSheet(); } catch (e) { break; }
  }
  wkBusy = false;
}
const WK_STOP = new Set(['das', 'dos', 'rio', 'janeiro', 'the']);
const wkTidy = t => { t = String(t || '').replace(/\s*\([^()]*\)/g, '').replace(/\s+([,.;])/g, '$1').replace(/\s{2,}/g, ' ').trim(); if (t.length <= 340) return t; const cut = t.slice(0, 340), p = cut.lastIndexOf('. '); return (p > 120 ? cut.slice(0, p + 1) : cut.replace(/\s+\S*$/, '') + '…'); };
async function wikiFind(s) {
  const base = 'https://pt.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages|extracts|coordinates|info&inprop=url&exintro=1&explaintext=1&exsentences=3&exlimit=max&piprop=thumbnail&pithumbsize=800&pilimit=max&colimit=max';
  const name = s.name.replace(/\s*\(.*?\)\s*/g, ' ').trim(), toks = [...new Set(norm(name).split(/[^a-z0-9]+/).filter(t => t.length > 2 && !WK_STOP.has(t)))];
  const tries = [base + '&generator=search&gsrlimit=8&gsrsearch=' + encodeURIComponent(name)];
  if (hasLL(s)) tries.push(base + `&generator=geosearch&ggslimit=20&ggsradius=700&ggscoord=${s.lat}|${s.lng}`);
  for (const url of tries) {
    const r = await fetch(url); if (!r.ok) throw 0;
    const pages = ((await r.json()).query || {}).pages || [];
    const cand = pages.map(p => { const tn = norm(p.title), hit = toks.filter(t => tn.includes(t)).length, c = p.coordinates && p.coordinates[0], d = c && hasLL(s) ? hav({ lat: c.lat, lng: c.lon }, s) : null; return { p, d, sc: toks.length ? hit / toks.length : 0 }; })
      .filter(x => x.p.extract && x.p.extract.length > 40 && !/^lista d/i.test(x.p.title) && !/pode referir-se|pode ser:|desambigua/i.test(x.p.extract)
        && (x.d == null ? x.sc >= 0.6 : (x.d < 3 && x.sc >= 0.34) || (x.d < 0.35 && x.sc > 0)));
    cand.sort((a, b) => (b.sc - a.sc) || ((a.d ?? 9) - (b.d ?? 9)) || ((a.p.index || 0) - (b.p.index || 0)));
    const b = cand[0];
    if (b) return { title: b.p.title, x: wkTidy(b.p.extract), img: b.p.thumbnail ? b.p.thumbnail.source : '', u: b.p.fullurl || 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(b.p.title.replace(/ /g, '_')), at: Date.now() };
  }
  return { none: true, at: Date.now() };
}
const wkImg = (s, cls) => { const w = wkGet(s); return w && w.img ? `<img class="${cls}" src="${esc(w.img)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''; };
function wikiBlock(s) {
  const w = wkGet(s);
  if (!w) return wkLoading(s) ? `<div class="wk sk"><div class="wkph"></div><i></i><i></i></div>` : '';
  return `<figure class="wk">${w.img ? `<img class="wkhero" src="${esc(w.img)}" alt="Foto: ${esc(w.title)}" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<figcaption><p>${esc(w.x)}</p><div class="wkf"><a href="${esc(safeUrl(w.u) || '#')}" target="_blank" rel="noopener">${ico('info', 'sm')}Wikipédia · ler mais</a><button data-act="wkhide" data-id="${esc(s.id)}">Não é este lugar? Ocultar</button></div></figcaption></figure>`;
}

/* ================= ícone do tipo de lugar nos pins ================= */
const PIN_ICO = [[/aquario|aquarrio|oceanario/, 'fish'], [/museu|gabinete|biblioteca|centro cultural|galeria|ccbb|futuros|theatro|teatro|palacio|forte|casa de|instituto/, 'museum'],
  [/igreja|catedral|mosteiro|convento|capela|santuario/, 'church'], [/escadaria|estatua|monumento|cristo/, 'star'], [/mirante|trilha|pedra|morro|bondinho|pao de acucar|corcovado|cristo|vista chinesa|arpoador|pico|serra|cachoeira/, 'eye'],
  [/praia|prainha|ilha|lagoa|piscina natural|enseada/, 'wave'], [/jardim|parque|bosque|floresta|horto/, 'tree'], [/\bbar\b|boteco|botequim|samba|lapa|chopp|cervej|pub\b/, 'drink'],
  [/restaurante|confeitaria|cafe|churrascaria|pizzaria|almoco|jantar|padaria|sorveteria|lanchonete/, 'food'], [/rodoviaria|aeroporto|estacao|terminal|barcas?\b|metro/, 'bus'], [/shopping|feira|mercado|loja|outlet/, 'bag']];
const pinIcon = s => { const n = norm(s.name);
  if (['hotel', 'transp', 'compras'].includes(s.cat)) return CATS[s.cat][1];
  if (s.cat === 'comida') return /\bbar\b|boteco|botequim|samba|lapa|chopp|cervej|pub\b/.test(n) ? 'drink' : 'food';
  const k = PIN_ICO.find(x => x[0].test(n)); return k ? k[1] : (CATS[s.cat]?.[1] || 'pin'); };

/* ================= previsão do tempo (Open-Meteo, grátis e sem cadastro) ================= */
const WX = (() => { try { return JSON.parse(localStorage.getItem('rr-wx') || '{}'); } catch (e) { return {}; } })();
const wxPending = new Set();
const dayPoint = id => stopsOf(id).find(hasLL) || stayFor(id) || null;
const wxKey = p => p.lat.toFixed(1) + ',' + p.lng.toFixed(1);
const daysUntil = s => { const d = pdate(s); return d ? Math.round((d - pdate(TODAY)) / 864e5) : null; };
async function ensureWx() {
  if (!navigator.onLine) return;
  const keys = {};
  for (const d of days()) { const n = daysUntil(d.date); if (n == null || n < 0 || n > 15) continue; const p = dayPoint(d.id); if (p) keys[wxKey(p)] = p; }
  let changed = false;
  for (const [k, p] of Object.entries(keys)) {
    if ((WX[k] && Date.now() - WX[k].t < 3 * 3600e3) || wxPending.has(k)) continue;
    wxPending.add(k);
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lng.toFixed(3)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FSao_Paulo&forecast_days=16`);
      const j = await r.json(); const dd = j.daily, m = {};
      dd.time.forEach((t, i) => m[t] = { c: dd.weather_code[i], max: Math.round(dd.temperature_2m_max[i]), min: Math.round(dd.temperature_2m_min[i]), p: dd.precipitation_probability_max[i] ?? null });
      WX[k] = { t: Date.now(), d: m }; changed = true;
    } catch (e) { } finally { wxPending.delete(k); }
  }
  if (changed) { try { localStorage.setItem('rr-wx', JSON.stringify(WX)); } catch (e) { } renderSheet(); chips(); }
}
const wxOf = id => { const d = dayOf(id), p = dayPoint(id); if (!d || !d.date || !p) return null; const w = WX[wxKey(p)]; return w && w.d[d.date] || null; };
const wxInfo = c => c === 0 ? ['wsun', 'Céu limpo'] : c <= 2 ? ['wpart', 'Sol entre nuvens'] : c === 3 ? ['wcloud', 'Nublado'] : c <= 48 ? ['wcloud', 'Neblina'] : c <= 57 ? ['wrain', 'Garoa'] : c <= 67 ? ['wrain', 'Chuva'] : c <= 77 ? ['wcloud', 'Frio'] : c <= 82 ? ['wrain', 'Pancadas de chuva'] : ['wstorm', 'Tempestade'];
const rainy = w => w && ((w.p ?? 0) >= 60 || w.c >= 61);
function wxChip(id, long) {
  const w = wxOf(id);
  if (w) { const [ic, tx] = wxInfo(w.c); return `<span class="wx${rainy(w) ? ' rain' : ''}">${ico(ic, 'sm')}${long ? esc(tx) + ' · ' : ''}${w.max}°/${w.min}°${w.p != null ? ` · ${w.p}% chuva` : ''}</span>`; }
  const d = dayOf(id), n = d && daysUntil(d.date);
  if (long && n != null && n > 15) { const from = new Date(pdate(d.date)); from.setDate(from.getDate() - 15); return `<span class="wx off">${ico('wpart', 'sm')}Previsão a partir de ${from.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')}</span>`; }
  return '';
}
function rainAlert(id) {
  const w = wxOf(id); if (!rainy(w)) return '';
  const out = stopsOf(id).filter(s => s.cat === 'praia' || s.cat === 'mirante');
  if (!out.length) return '';
  return `<div class="banner warnb">${ico('wrain', 'sm')}<span><b>Previsão de chuva (${w.p ?? '?'}%).</b> Este dia tem ${out.length === 1 ? esc(out[0].name) : out.length + ' praias/mirantes'}. Vale trocar com um dia de sol ou ter um plano B coberto.</span></div>`;
}

/* ================= ingressos ================= */
const TK = { no: 'Não precisa', buy: 'Falta comprar', ok: 'Comprado' };
const tkBadge = s => s.tk === 'buy' ? `<span class="tkb">${ico('ticket', 'sm')}comprar ingresso</span>` : s.tk === 'ok' ? `<span class="tkb ok">${ico('ticket', 'sm')}ingresso ok</span>` : '';
const pendingTk = () => D.stops.filter(s => s.tk === 'buy').sort((x, y) => dayIdx(x.day) - dayIdx(y.day) || x.order - y.order);
const safeUrl = u => /^https:\/\/[^\s<>"']+$/i.test(u || '') ? u : '';
function ticketsModal() {
  const l = pendingTk();
  modal(`<h2>Ingressos para comprar</h2>${l.length ? `<div class="list">${l.map(s => `<div class="li" style="flex-wrap:wrap"><span class="lic" style="background:#fff4f2;color:var(--acc)">${ico('ticket')}</span><span style="flex:1;min-width:0"><b>${esc(s.name)}</b><small>Dia ${dayIdx(s.day) + 1}${s.time ? ' · ' + esc(s.time) : ''}</small></span><span class="btns" style="flex-basis:100%;padding-left:52px">${safeUrl(s.tkurl) ? `<a class="btn pri sm" href="${esc(safeUrl(s.tkurl))}" target="_blank" rel="noopener">Comprar</a>` : `<a class="btn line sm" href="https://www.google.com/search?q=${encodeURIComponent('ingresso ' + s.name + ' site oficial')}" target="_blank" rel="noopener">Procurar onde comprar</a>`}<button class="btn tonal sm" data-act="tkok" data-id="${esc(s.id)}">${ico('check', 'sm')}Já comprei</button></span></div>`).join('')}</div>` : '<p class="mut">Nenhum ingresso pendente.</p>'}
  <p class="tiny mut" style="margin:12px 0 0">Para marcar um ponto como "precisa de ingresso", abra o ponto e toque em Editar.</p>`);
}

/* ================= links de navegação ================= */
const ll = s => s.lat + ',' + s.lng;
const gmTo = (s, day = s.day) => `https://www.google.com/maps/dir/?api=1&destination=${ll(s)}&travelmode=${MODE_GM[legMode(s) || modeOf(day)] || 'driving'}`;
const gmLeg = (a, b, day = b.day || a.day) => { const fx = legMode(b), m = fx || modeOf(day), long = !fx && ((m === 'foot' && hav(a, b) > 6) || (m === 'bike' && hav(a, b) > 12)); return `https://www.google.com/maps/dir/?api=1&origin=${ll(a)}&destination=${ll(b)}&travelmode=${long ? 'driving' : MODE_GM[m] || 'driving'}`; };
// parada anterior do mesmo dia (com local) — origem do trecho
const prevOf = s => { const l = stopsOf(s.day), i = l.indexOf(s); for (let k = i - 1; k >= 0; k--) if (hasLL(l[k])) return [l[k], k + 1]; return null; };
const nextOf = s => { const l = stopsOf(s.day), i = l.indexOf(s); for (let k = i + 1; k < l.length; k++) if (hasLL(l[k])) return [l[k], k + 1]; return null; };
// botão de trecho "2 → 3" que abre o Google Maps do ponto anterior até este
// como chegar a um ponto: do ponto anterior, da hospedagem ou de onde estou — a principal muda conforme o contexto
function routeButtons(s, n, c) {
  const pv = prevOf(s), h = stayFor(s.day), home = atHome(s.day);
  const opts = [];
  if (pv) opts.push({ k: 'prev', main: `Trajeto ${pv[1]} → ${n} no Google Maps`, alt: `Do ponto ${pv[1]}`, icon: 'nav', url: gmLeg(pv[0], s), sub: `Saindo de ${pv[0].name}` });
  if (h) opts.push({ k: 'home', main: `Da hospedagem → ${n} no Google Maps`, alt: 'Da hospedagem', icon: 'home', url: gmLeg(h, s, s.day), sub: `Saindo de ${h.name}` });
  opts.push({ k: 'gps', main: `Ir até o ponto ${n} no Google Maps`, alt: 'De onde estou', icon: 'locate', url: gmTo(s), sub: 'Saindo da sua localização atual' });
  const pk = home ? 'home' : pv ? 'prev' : h ? 'home' : 'gps', p = opts.find(o => o.k === pk), rest = opts.filter(o => o !== p);
  return `<a class="btn pri" style="width:100%;background:${c}" href="${p.url}" target="_blank" rel="noopener">${ico(p.icon === 'home' ? 'home' : 'nav')}${esc(p.main)}</a>
  <p class="tiny mut" style="margin:6px 0 10px;text-align:center">${esc(p.sub)}</p>
  <div class="btns alt" style="margin-bottom:8px">${rest.map(o => `<a class="btn line sm" href="${o.url}" target="_blank" rel="noopener">${ico(o.icon, 'sm')}${esc(o.alt)}</a>`).join('')}</div>
  <div class="btns alt" style="margin-bottom:10px">${uberBtn(s, `Uber até o ponto ${n}`)}${btn99(s)}<a class="btn line sm" href="${wazeTo(s)}" target="_blank" rel="noopener">Waze</a></div>`;
}
// trecho até a hospedagem (marca que você foi para lá)
function homeLink(from, day, label, lg) { const h = stayFor(day); if (!h || !from || !hasLL(from)) return '';
  return `<div class="hlw"><a class="legl" href="${gmLeg(from, { ...h, legm: 'car' }, day)}" data-at="home" target="_blank" rel="noopener"><b>${label} → ${ico('home', 'sm')}</b><span>${legTxt(lg || uberLeg(from, h), day)}</span><em>${ico('nav', 'sm')}Maps</em></a><a class="btn uber sm homeuber" href="${uberTo(h)}" data-at="home" target="_blank" rel="noopener">${ico('car', 'sm')}Uber para a hospedagem</a></div>`; }
const LM = [['foot', 'walk', 'A pé'], ['bike', 'bike', 'Bike'], ['car', 'car', 'Carro']];
function legModeSel(s, legs, n) {
  const fx = legMode(s), eff = legs[s.id] ? legs[s.id][3] : null;
  return `<div class="lms in" role="group" aria-label="Como chegar até ${esc(s.name)}"><span>${fx ? `Chego no ${n} de` : `Chegar no ${n} de`}</span>${LM.map(([m, ic, t]) => `<button class="${fx === m ? 'on' : !fx && eff === m ? 'auto' : ''}" data-act="legm" data-id="${esc(s.id)}" data-m="${m}" aria-pressed="${fx === m}">${ico(ic, 'sm')}${t}</button>`).join('')}${fx ? `<button class="clr" data-act="legm" data-id="${esc(s.id)}" data-m="">Auto</button>` : ''}</div>`;
}
function legLink(s, j, legs, cls = 'legl') {
  const p = prevOf(s); if (!p || !hasLL(s)) return '';
  return `<a class="${cls}" href="${gmLeg(p[0], s)}" target="_blank" rel="noopener" aria-label="Trajeto do ponto ${p[1]} ao ${j + 1} no Google Maps"><b>${p[1]} → ${j + 1}</b>${legs[s.id] ? `<span>${legTxt(legs[s.id], s.day)}</span>` : ''}<em>${ico('nav', 'sm')}Maps</em></a>`;
}
const wazeTo = s => `https://waze.com/ul?ll=${ll(s)}&navigate=yes`;
// abre o app do Uber (ou o site, se não tiver o app) com partida na sua localização e destino no ponto
const uberTo = s => `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${s.lat}&dropoff[longitude]=${s.lng}&dropoff[nickname]=${encodeURIComponent(String(s.name || 'Destino').slice(0, 60))}${s.addr ? `&dropoff[formatted_address]=${encodeURIComponent(String(s.addr).slice(0, 140))}` : ''}`;
// 99: não existe link público que já preencha o destino, então o app copia o destino e abre a 99 para você colar
const btn99 = (s, home) => `<button class="btn b99 sm" data-act="ride99" data-name="${esc(s.name || '')}" data-addr="${esc(s.addr || '')}" data-lat="${s.lat}" data-lng="${s.lng}"${home ? ' data-home="1"' : ''}>99</button>`;
const uberBtn = (s, label = 'Uber até aqui') => `<a class="btn uber sm" href="${uberTo(s)}" target="_blank" rel="noopener">${ico('car', 'sm')}${esc(label)}</a>`;
const gmDay = (list, fromHere) => { const p = list.filter(hasLL); if (!p.length) return null; const mode = MODE_GM[modeOf(p[0].day)] || 'driving';
  if (mode === 'transit') return gmTo(p[0]);
  const dest = p[p.length - 1]; let w, o = '';
  if (fromHere || p.length === 1) w = p.slice(0, -1); else { o = '&origin=' + ll(p[0]); w = p.slice(1, -1); }
  w = w.slice(0, 9); return `https://www.google.com/maps/dir/?api=1${o}&destination=${ll(dest)}${w.length ? '&waypoints=' + encodeURIComponent(w.map(ll).join('|')) : ''}&travelmode=${mode}`; };

/* ================= mapa ================= */
const STYLE = {
  padrao: 'https://tiles.openfreemap.org/styles/liberty',
  claro: 'https://tiles.openfreemap.org/styles/positron',
  sat: { version: 8, sources: { sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imagens © Esri, Maxar, Earthstar Geographics' } }, layers: [{ id: 'sat', type: 'raster', source: 'sat' }] }
};
const STYLE_NAMES = { padrao: 'Padrão', claro: 'Claro', sat: 'Satélite' };
let map = null, markers = [], stayMarkers = [], meMarker = null, dropMarker = null, mapReady = false;
function initMap() {
  if (!window.maplibregl) { toast('Não foi possível carregar o mapa'); return; }
  map = new maplibregl.Map({ container: 'map', style: STYLE[D.style] || STYLE.padrao, center: [-43.2, -22.92], zoom: 10, attributionControl: false, pitchWithRotate: false, dragRotate: false, maxBounds: [[-47.5, -25], [-38.5, -19]] });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  map.touchZoomRotate.disableRotation();
  map.on('style.load', () => { addLayers(); mapReady = true; drawRoutes(); });
  map.on('load', () => { fitView(true); });
  map.on('click', onMapClick);
  let bkT = null; map.on('moveend', () => { if (!BK.on) return; clearTimeout(bkT); bkT = setTimeout(drawBikes, 120); });
  let lp = null;
  map.on('touchstart', e => { if (e.originalEvent.touches.length !== 1) { clearTimeout(lp); return; } const pt = e.lngLat; lp = setTimeout(() => onLongPress(pt), 550); });
  ['touchend', 'touchmove', 'movestart', 'touchcancel'].forEach(ev => map.on(ev, () => clearTimeout(lp)));
  map.on('contextmenu', e => onLongPress(e.lngLat));
}
function addLayers() {
  if (!map.getSource('bikes')) { map.addSource('bikes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'bike-dot', type: 'circle', source: 'bikes', maxzoom: 11.8, paint: { 'circle-color': ['case', ['==', ['get', 'e'], 1], '#98a2b3', '#ec7000'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3, 13, 6], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } }); setTimeout(drawBikes, 0); }
  if (map.getSource('routes')) return;
  map.addSource('routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'route-case', type: 'line', source: 'routes', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 5, 15, 10], 'line-opacity': ['get', 'o'] } });
  map.addLayer({ id: 'route-line', type: 'line', source: 'routes', filter: ['!', ['get', 'est']], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 3, 15, 6], 'line-opacity': ['get', 'o'] } });
  map.addLayer({ id: 'route-est', type: 'line', source: 'routes', filter: ['get', 'est'], layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 3, 15, 5], 'line-opacity': ['get', 'o'], 'line-dasharray': [1.6, 1.4] } });
}
const visibleDays = () => U.view === 'all' ? days().map(d => d.id) : [curDay()].filter(Boolean);
function drawRoutes() {
  if (!map || !mapReady || !map.getSource('routes')) return;
  const feats = [];
  for (const id of visibleDays()) {
    const p = stopsOf(id).filter(hasLL); if (p.length < 2) continue;
    if (hasFixed(id)) { // cada trecho com o seu meio de transporte
      const dm = modeOf(id);
      for (let i = 1; i < p.length; i++) { const m = legMode(p[i]) || dm, lk = legKey(m, p[i - 1], p[i]), lr = RT[lk];
        if (lr) feats.push({ type: 'Feature', properties: { c: dcol(id), o: .95, est: false }, geometry: { type: 'LineString', coordinates: lr.g } });
        else { feats.push({ type: 'Feature', properties: { c: dcol(id), o: .8, est: true }, geometry: { type: 'LineString', coordinates: [[p[i - 1].lng, p[i - 1].lat], [p[i].lng, p[i].lat]] } }); if (navigator.onLine) fetchRoute(lk); } }
      continue;
    }
    const k = routeKey(id), r = RT[k];
    if (r) feats.push({ type: 'Feature', properties: { c: dcol(id), o: .95, est: false }, geometry: { type: 'LineString', coordinates: r.g } });
    else { feats.push({ type: 'Feature', properties: { c: dcol(id), o: .8, est: true }, geometry: { type: 'LineString', coordinates: p.map(s => [s.lng, s.lat]) } }); if (navigator.onLine) fetchRoute(k); }
  }
  map.getSource('routes').setData({ type: 'FeatureCollection', features: feats });
}
function drawMarkers() {
  if (!map) return;
  markers.forEach(m => m.remove()); markers = [];
  for (const id of visibleDays()) {
    const list = stopsOf(id), nx = list.find(s => !isDone(s.id)), c = dcol(id), scm = schedule(id);
    list.forEach((s, i) => {
      if (!hasLL(s)) return;
      const el = document.createElement('div'); el.className = 'mk';
      el.innerHTML = `<button class="pin${isDone(s.id) ? ' done' : ''}${U.view !== 'all' && nx === s ? ' next' : ''}${U.sel === s.id ? ' sel' : ''}" style="--c:${c}" aria-label="${i + 1}. ${esc(s.name)}"><b>${isDone(s.id) ? '✓' : i + 1}</b>${isDone(s.id) ? '' : `<i class="pci">${ico(pinIcon(s))}</i>`}${!isDone(s.id) && scm.by[s.id].hw && scm.by[s.id].hw.lvl !== 'ok' ? `<i class="pal ${scm.by[s.id].hw.lvl}"></i>` : ''}</button>`;
      el.addEventListener('click', ev => { ev.stopPropagation(); openStop(s.id); });
      markers.push(new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -6] }).setLngLat([s.lng, s.lat]).addTo(map));
      el.removeAttribute('aria-label'); el.removeAttribute('role'); el.tabIndex = -1;
    });
  }
}
function padding() { const h = sheetVisible(); return { top: 140, bottom: Math.min(h, innerHeight * .6) + 30, left: 40, right: 70 }; }
function drawStays() {
  stayMarkers.forEach(m => m.remove()); stayMarkers = [];
  if (!map || !D.created) return;
  const list = U.view === 'all' ? stays().filter(hasLL) : [stayFor(curDay())].filter(Boolean);
  for (const h of list) {
    const el = document.createElement('div'); el.className = 'mk';
    el.innerHTML = `<button class="homepin" aria-label="Hospedagem: ${esc(h.name)}">${ico('home', 'sm')}</button>`;
    el.addEventListener('click', ev => { ev.stopPropagation(); openStay(h.id); });
    stayMarkers.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([h.lng, h.lat]).addTo(map));
    el.removeAttribute('aria-label'); el.removeAttribute('role'); el.tabIndex = -1;
  }
}
function fitView(instant) {
  if (!map) return;
  const pts = visibleDays().flatMap(id => stopsOf(id).filter(hasLL)); if (U.view !== 'all' && pts.length) { const h = stayFor(curDay()); if (h && pts.some(p => hav(p, h) < 40)) pts.push(h); }
  if (!pts.length) { map.easeTo({ center: [-43.2, -22.92], zoom: 10, padding: padding(), duration: instant ? 0 : 600 }); return; }
  const b = new maplibregl.LngLatBounds(); pts.forEach(s => b.extend([s.lng, s.lat]));
  map.fitBounds(b, { padding: padding(), maxZoom: 15.5, duration: instant ? 0 : 700 });
}
function flyTo(lng, lat, z = 15.5) { if (map) map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), z), padding: padding(), duration: 800 }); }
function setStyle(k) { if (!map || !STYLE[k]) return; D.style = k; save(); mapReady = false; map.setStyle(STYLE[k]); renderLayers(); }
function onMapClick(e) {
  if (U.pick || (e.originalEvent && e.originalEvent.target && e.originalEvent.target.closest && e.originalEvent.target.closest('.pin,.drop,.me,.homepin,.bkb'))) return;
  $('#layers').hidden = true;
  if (BK.on && map.getLayer('bike-dot')) { const bf = map.queryRenderedFeatures([[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]], { layers: ['bike-dot'] })[0]; if (bf) { openBike(String(bf.properties.id)); return; } }
  const f = map.queryRenderedFeatures(e.point).find(x => x.properties && x.properties.name && /poi|place|landuse|park|water_name|aeroway|transportation_name|mountain/.test((x.layer.id || '') + ' ' + (x.sourceLayer || '')));
  if (f) {
    const p = f.properties; const name = p['name:pt'] || p.name;
    showPlace({ name, lat: e.lngLat.lat, lng: e.lngLat.lng, sub: catLabelFromOSM(p.class, p.subclass), cat: catFromOSM(p.class, p.subclass) });
  } else if (U.place) { closePlace(); }
}
async function onLongPress(pt) {
  if (U.pick) return;
  showPlace({ name: 'Local marcado', lat: pt.lat, lng: pt.lng, sub: 'Buscando endereço…', cat: 'outro' });
  const r = await reverse(pt.lat, pt.lng);
  if (U.place && U.place.lat === pt.lat) { U.place = { ...U.place, ...r }; renderSheet(); }
}

/* ================= busca de lugares (Photon / Nominatim) ================= */
function catFromOSM(k, v) { k = k || ''; v = v || '';
  if (/beach/.test(v + k)) return 'praia';
  if (/viewpoint|peak|cliff|mountain/.test(v + k)) return 'mirante';
  if (/restaurant|cafe|bar|pub|fast_food|food|ice_cream|bakery/.test(v + k)) return 'comida';
  if (/hotel|hostel|guest_house|motel|apartment|lodging/.test(v + k)) return 'hotel';
  if (/station|bus|ferry|terminal|aerodrome|airport|railway|transport/.test(v + k)) return 'transp';
  if (/shop|mall|marketplace|supermarket/.test(v + k)) return 'compras';
  if (/attraction|museum|monument|memorial|artwork|castle|church|park|zoo|garden|theatre|tourism|historic|island/.test(v + k)) return 'turismo';
  return 'outro'; }
function catLabelFromOSM(k, v) { const c = catFromOSM(k, v); return c === 'outro' ? (String(v || k || 'Lugar').replace(/_/g, ' ')) : CATS[c][0]; }
let qT = 0;
const aborts = {};
const photonMap = (j, q) => j.features.map(f => { const p = f.properties, [lng, lat] = f.geometry.coordinates;
  const sub = [p.street && (p.street + (p.housenumber ? ', ' + p.housenumber : '')), p.district || p.locality, p.city || p.county].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
  const nm = p.name || (p.street ? p.street + (p.housenumber ? ', ' + p.housenumber : '') : q);
  return { name: nm, lat, lng, sub, cat: catFromOSM(p.osm_key, p.osm_value), kind: p.name ? catLabelFromOSM(p.osm_key, p.osm_value) : 'Endereço' }; });
const nomiMap = j => j.map(x => { const a = x.address || {}; const road = [a.road, a.house_number].filter(Boolean).join(', ');
  return { name: x.name || road || x.display_name.split(',')[0], lat: +x.lat, lng: +x.lon, sub: [x.name ? road : '', a.suburb || a.neighbourhood, a.city || a.town || a.village].filter(Boolean).join(' · '), cat: catFromOSM(x.category, x.type), kind: x.name ? catLabelFromOSM(x.category, x.type) : 'Endereço' }; });
// busca de lugares por nome ou endereço no estado do RJ (Photon + Nominatim como complemento)
async function search(q, slot = 'top') {
  const pc = parseCoords(q); if (pc) return [pc];
  if (aborts[slot]) aborts[slot].abort(); const ac = aborts[slot] = new AbortController();
  const c = map ? map.getCenter() : { lat: -22.92, lng: -43.2 };
  let out = [];
  try { const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lat=${c.lat}&lon=${c.lng}&bbox=${RJ_BBOX.join(',')}`, { signal: ac.signal }); if (r.ok) out = photonMap(await r.json(), q); }
  catch (e) { if (e && e.name === 'AbortError') throw e; }
  if (out.length < 3) {
    try { const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=pt-BR&countrycodes=br&viewbox=${RJ_BBOX[0]},${RJ_BBOX[3]},${RJ_BBOX[2]},${RJ_BBOX[1]}&bounded=1&q=${encodeURIComponent(q)}`, { signal: ac.signal });
      if (r.ok) for (const x of nomiMap(await r.json())) if (!out.some(o => hav(o, x) < 0.05 && o.name === x.name)) out.push(x); }
    catch (e) { if (e && e.name === 'AbortError') throw e; if (!out.length) throw e; }
  }
  out = out.filter(x => inRJ(x.lat, x.lng));
  // nada? tenta por partes (lugares que mudaram de nome demoram a ser atualizados no mapa aberto)
  if (!out.length) {
    const words = q.split(/\s+/).filter(w => w.length >= 4);
    const tries = [...new Set([...words.map(w => w.replace(/s$/i, '')), ...words].filter(w => w.length >= 4))].slice(0, 3);
    for (const t of tries) {
      try { const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(t)}&limit=5&lat=${c.lat}&lon=${c.lng}&bbox=${RJ_BBOX.join(',')}`, { signal: ac.signal });
        if (r.ok) for (const x of photonMap(await r.json(), t)) if (inRJ(x.lat, x.lng) && !out.some(o => o.name === x.name)) out.push({ ...x, kind: 'Parecido · ' + x.kind }); }
      catch (e) { if (e && e.name === 'AbortError') throw e; }
      if (out.length >= 4) break;
    }
  }
  return out.slice(0, 8);
}
// coordenadas coladas ou link longo do Google Maps
function parseCoords(t) { t = String(t || '');
  const m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/^\s*(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\s*$/);
  if (!m) return null; const lat = +m[1], lng = +m[2]; return inRJ(lat, lng) ? { name: 'Local pelas coordenadas', lat, lng, sub: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, cat: 'outro', kind: 'Coordenadas' } : null; }
const notFound = q => `<div class="res-empty"><b style="color:var(--ink)">Não achei “${esc(q)}” no mapa.</b><br>Lugares que mudaram de nome há pouco podem não aparecer. Tente:<ul style="margin:6px 0 10px;padding-left:18px"><li>o endereço (ex.: <i>Rua Dois de Dezembro 63</i>)</li><li>o nome antigo do lugar</li><li>colar as coordenadas do Google Maps aqui</li></ul><a class="btn line sm" style="width:100%" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + ', Rio de Janeiro')}" target="_blank" rel="noopener">${ico('search', 'sm')}Procurar no Google Maps</a><span class="tiny" style="display:block;margin-top:8px">No Google Maps, toque e segure no lugar, copie os números que aparecem (ex.: -22.92997, -43.17658) e cole aqui.</span></div>`;
async function reverse(lat, lng) {
  try { const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=pt-BR&lat=${lat}&lon=${lng}`); const j = await r.json();
    const a = j.address || {}; const name = j.name || [a.road, a.house_number].filter(Boolean).join(', ') || a.suburb || 'Local marcado';
    return { name, sub: [a.road, a.suburb, a.city || a.town || a.village].filter(Boolean).join(' · '), cat: catFromOSM(j.category, j.type) };
  } catch (e) { return { sub: `${lat.toFixed(5)}, ${lng.toFixed(5)}` }; }
}
function showResults(list, q) {
  const R = $('#results');
  if (!list) { R.hidden = true; return; }
  R.hidden = false;
  R.innerHTML = list.length ? list.map((x, i) => `<button class="res" data-act="res" data-i="${i}"><span class="ri">${ico(CATS[x.cat][1], 'sm')}</span><span style="flex:1;min-width:0"><b>${esc(x.name)}</b><small>${esc(x.kind)}${x.sub ? ' · ' + esc(x.sub) : ''}</small></span></button>`).join('') : notFound(q);
  R._list = list;
}
$('#q').addEventListener('input', e => { const q = e.target.value.trim(); $('#qx').hidden = !q; clearTimeout(qT);
  if (q.length < 3) { showResults(null); return; }
  qT = setTimeout(async () => { try { showResults(await search(q), q); } catch (err) { if (err && err.name !== 'AbortError') { $('#results').hidden = false; $('#results').innerHTML = '<div class="res-empty">Sem conexão para buscar agora.</div>'; } } }, 320); });
let acT = 0;
document.addEventListener('input', e => {
  const inp = e.target; if (!inp.classList || !inp.classList.contains('acq')) return; const q = inp.value.trim(), A = inp.closest('.f').querySelector('.ac'), k = inp.dataset.k; clearTimeout(acT);
  if (q.length < 3) { A.hidden = true; return; }
  acT = setTimeout(async () => {
    A.hidden = false; A.innerHTML = '<div class="res-empty">Buscando…</div>';
    try { const l = await search(q, 'ed'); A._list = l;
      A.innerHTML = l.length ? l.map((x, i) => `<button type="button" class="res" data-act="acpick" data-k="${k}" data-i="${i}"><span class="ri">${ico(CATS[x.cat][1], 'sm')}</span><span style="flex:1;min-width:0"><b>${esc(x.name)}</b><small>${esc(x.kind)}${x.sub ? ' · ' + esc(x.sub) : ''}</small></span></button>`).join('') : notFound(q);
    } catch (err) { if (err && err.name !== 'AbortError') A.innerHTML = '<div class="res-empty">Sem internet para buscar. Marque no mapa.</div>'; }
  }, 300);
});
document.addEventListener('keydown', e => { if (e.target.classList && e.target.classList.contains('acq') && e.key === 'Enter') { e.preventDefault(); const l = e.target.closest('.f').querySelector('.ac')._list; if (l && l[0]) pickAny(e.target.dataset.k, l[0]); } });
function pickAny(k, x) {
  if (k === 'stop') return acPick(x);
  if (k === 'stay') { readStayKeep(); const auto = !draftStay.name || draftStay.name === draftStay._auto; Object.assign(draftStay, { lat: +x.lat.toFixed(6), lng: +x.lng.toFixed(6), addr: x.sub || '' }); if (auto) { draftStay.name = x.name; draftStay._auto = x.name; } editStay(draftStay); flyTo(x.lng, x.lat, 15); return; }
  if (k === 'new') { U.newStay = x; const box = $('#newStay'); const f = $('#fNew [data-k=new]'); if (f) f.value = ''; const A = $('#fNew .ac'); if (A) A.hidden = true;
    if (box) box.innerHTML = `<div class="locrow" style="margin:8px 0 0"><span style="color:var(--ok)">${ico('check')}</span><span class="tx"><b>${esc(x.name)}</b><span class="mut">${esc(x.sub || '')}</span></span></div>`; }
}
function acPick(x) {
  readStopKeep();
  const auto = !draft.name || draft.name === draft._auto;
  Object.assign(draft, { lat: +x.lat.toFixed(6), lng: +x.lng.toFixed(6), addr: x.sub || '', cat: x.cat !== 'outro' ? x.cat : draft.cat });
  if (auto && x.kind !== 'Coordenadas') { draft.name = x.name; draft._auto = x.name; }
  editStop(draft); flyTo(draft.lng, draft.lat, 15);
  if (x.kind === 'Coordenadas') reverse(x.lat, x.lng).then(r => { if (r.sub && draft.lat === +x.lat.toFixed(6)) { draft.addr = r.sub; if ($('#fStop')) { readStopKeep(); editStop(draft); } } });
}
$('#searchForm').addEventListener('submit', e => { e.preventDefault(); const l = $('#results')._list; if (l && l[0]) pickResult(l[0]); });
$('#qx').addEventListener('click', () => { $('#q').value = ''; $('#qx').hidden = true; showResults(null); });
function pickResult(x) { showResults(null); $('#q').blur(); showPlace(x); }

/* ================= lugar selecionado ================= */
function showPlace(p) {
  U.place = p; U.sel = null;
  if (dropMarker) dropMarker.remove();
  const el = document.createElement('div'); el.className = 'balloon'; el.innerHTML = '<div class="drop"></div>';
  dropMarker = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -6] }).setLngLat([p.lng, p.lat]).addTo(map);
  setSnap('peek'); renderSheet(); flyTo(p.lng, p.lat, 14.5); drawMarkers();
}
function closePlace() { const wasBike = U.place && U.place.bike; U.place = null; if (dropMarker) { dropMarker.remove(); dropMarker = null; } renderSheet(); if (wasBike) drawBikes(); }

/* ================= folha deslizante ================= */
const sheet = $('#sheet');
const sheetFull = () => sheet.offsetHeight;
const SNAPS = { peek: () => Math.min(250, sheetFull()), half: () => Math.round(sheetFull() * .52), full: () => sheetFull() };
let curY = 0;
const sheetVisible = () => sheetFull() - curY;
function applyY(y, anim = true) {
  curY = Math.max(0, Math.min(sheetFull() - 70, y));
  sheet.classList.toggle('drag', !anim);
  sheet.style.transform = `translateY(${curY}px)`;
  document.documentElement.style.setProperty('--sheetH', `calc(${Math.round(sheetVisible())}px + var(--navH))`);
  $('#sbody').style.maxHeight = (sheetVisible() - 26) + 'px';
}
function setSnap(s) { U.snap = s; applyY(sheetFull() - SNAPS[s]()); }
(() => {
  let st = null;
  const down = e => { if (e.button > 0) return; const head = e.target.closest('.grab,.shead'); if (!head) return; st = { y: e.clientY, y0: curY, t: Date.now(), moved: false, id: e.pointerId }; };
  const move = e => { if (!st || e.pointerId !== st.id) return; const dy = e.clientY - st.y; if (Math.abs(dy) > 5) { if (!st.moved) { st.moved = true; try { sheet.setPointerCapture(e.pointerId); } catch (_) { } } applyY(st.y0 + dy, false); } };
  const up = e => { if (!st || e.pointerId !== st.id) return; const s = st; st = null;
    if (!s.moved) { if (e.target.closest('.grab')) setSnap(U.snap === 'full' ? 'peek' : U.snap === 'peek' ? 'half' : 'full'); return; }
    const v = (e.clientY - s.y) / Math.max(1, Date.now() - s.t); const vis = sheetVisible() - v * 220;
    const best = Object.keys(SNAPS).map(k => [k, Math.abs(SNAPS[k]() - vis)]).sort((a, b) => a[1] - b[1])[0][0];
    setSnap(best); };
  sheet.addEventListener('pointerdown', down); sheet.addEventListener('pointermove', move);
  sheet.addEventListener('pointerup', up); sheet.addEventListener('pointercancel', up);
  $('#grab').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSnap(U.snap === 'full' ? 'half' : 'full'); } });
  addEventListener('resize', () => setSnap(U.snap));
})();

/* ================= telas da folha ================= */
function header() {
  const n = (D.trip.name || 'R').trim(); $('#avatar').textContent = (n[0] || 'R').toUpperCase();
  document.title = D.created ? D.trip.name + ' · Roteiro' : 'Roteiro Rio';
}
function modeSwitch() {
  const w = $('#modesw'); w.hidden = !D.created || !D.stops.some(hasLL);
  w.querySelectorAll('button').forEach(b => { const on = b.dataset.m === modeOf(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
function chips() {
  const C = $('#chips');
  if (!D.created || !days().length) { C.innerHTML = ''; return; }
  const cd = curDay();
  C.innerHTML = `<button class="chip${U.view === 'all' ? ' on' : ''}" data-act="view" data-id="all">Todos os dias</button>` +
    days().map((d, i) => `<button class="chip${U.view !== 'all' && cd === d.id ? ' on' : ''}" style="--c:${dcol(d.id)}" data-act="view" data-id="${esc(d.id)}"><i></i>Dia ${i + 1}<span style="opacity:.75;font-weight:500">· ${esc(fmtDay(d.date, { day: 'numeric', month: 'short' }))}</span>${(() => { const w = wxOf(d.id); return w ? `<span class="chipwx">${ico(wxInfo(w.c)[0], 'sm')}${w.max}°</span>` : ''; })()}</button>`).join('');
  const on = C.querySelector('.chip.on'); if (on && C._on !== (U.view === 'all' ? 'all' : cd)) { C._on = U.view === 'all' ? 'all' : cd; C.scrollTo({ left: Math.max(0, on.offsetLeft - (C.clientWidth - on.offsetWidth) / 2), behavior: 'smooth' }); }
}
function welcome() {
  return `<div class="empty"><div class="hero">${ico('route')}</div><h2>Monte sua viagem</h2><p class="mut" style="margin:0 0 16px">Dias, pontos no mapa, rotas e gastos — tudo num lugar só, funcionando até sem internet.</p></div>
  <form id="fNew" class="soft">
    <label class="f">Nome da viagem<input name="tname" required value="Férias no Rio" maxlength="60"></label>
    <div class="g2"><label class="f">Primeiro dia<input type="date" name="start" required value="2027-01-09"></label><label class="f">Quantos dias<input type="number" name="n" min="1" max="30" value="3" required></label></div>
    <div class="f">Onde vão se hospedar? <span class="mut" style="font-weight:400">(opcional)</span><div class="acw">${ico('home', 'sm')}<input class="acq" data-k="new" type="search" autocomplete="off" placeholder="Hotel, pousada ou endereço"></div><div class="ac" hidden></div><div id="newStay">${U.newStay ? `<div class="locrow" style="margin:8px 0 0"><span style="color:var(--ok)">${ico('check')}</span><span class="tx"><b>${esc(U.newStay.name)}</b><span class="mut">${esc(U.newStay.sub || '')}</span></span></div>` : ''}</div></div>
    <div class="g2"><label class="f">Seu nome<input name="p0" value="Eu" maxlength="24"></label><label class="f">Quem vai junto<input name="p1" value="Acompanhante" maxlength="24"></label></div>
    <div class="btns fill"><button class="btn pri">Criar viagem</button></div>
  </form>
  <div class="btns fill" style="margin-top:10px"><button class="btn line" data-act="example">Ver um roteiro de exemplo</button></div>
  <p class="tiny mut" style="text-align:center">Recebeu um link de roteiro? Abra o link neste celular que ele entra aqui.</p>`;
}
function renderHoje() {
  if (!D.created) return welcome();
  const id = curDay(); if (!id) return `<div class="empty"><h2>Sem dias ainda</h2><button class="btn pri" data-act="addday">${ico('plus')}Adicionar dia</button></div>`;
  const i = dayIdx(id), d = dayOf(id), c = dcol(id), list = stopsOf(id), done = list.filter(s => isDone(s.id)).length, nx = list.find(s => !isDone(s.id)), legs = legsOf(id);
  const spent = D.exps.filter(x => x.day === id).reduce((a, x) => a + num(x.amount), 0);
  const sc = schedule(id), tks = pendingTk();
  let h = `<div class="shead"><div><div class="eyebrow">Dia ${i + 1} · ${esc(fmtDay(d.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</div><h2>${esc(d.title || 'Roteiro do dia')}</h2></div><div class="ring" style="--p:${list.length ? done / list.length * 100 : 0};--c:${c}"><span>${done}/${list.length}</span></div></div>`;
  const wxc = wxChip(id, true); if (wxc || sc.start != null) h += `<div class="dayline">${wxc}${sc.start != null && list.length ? `<span class="wx">${ico('today', 'sm')}${sc.leave != null ? 'Sai ' + hm(sc.leave) : sc.arrive ? 'Chega ' + hm(sc.start) : hm(sc.start)} → ${sc.back != null ? 'volta ' + hm(sc.back) : hm(sc.end)}</span>` : ''}</div>`;
  h += rainAlert(id);
  h += dayAlerts(id);
  if (tks.length) h += `<button class="tkbar" data-act="tickets"><span>${ico('ticket', 'sm')}</span><b>${tks.length === 1 ? 'Falta 1 ingresso para comprar' : `Faltam ${tks.length} ingressos para comprar`}</b>${ico('chev', 'sm')}</button>`;
  if (d.date === TODAY && nx && sc.by[nx.id]) { const late = nowMin() - sc.by[nx.id].arr; if (late > 15) h += `<div class="banner warnb">${ico('info', 'sm')}<span>Você está cerca de <b>${fmtDur(late)}</b> atrasado em relação ao plano.${(() => { const z = list.slice(list.indexOf(nx)).find(s => s.time && sc.by[s.id].arr + late > toMin(s.time) + 10); return z ? ` Pode não dar tempo de chegar a <b>${esc(z.name)}</b> às ${esc(z.time)}.` : ''; })()}</span></div>`; }
  const stay = stayFor(id);
  h += stay ? `<button class="homebar" data-act="stay" data-id="${esc(stay.id)}"><span class="hi">${ico('home', 'sm')}</span><span class="ht"><small>${atHome(id) ? 'Você está na hospedagem' : 'Hospedagem'}</small><b>${esc(stay.name)}</b></span><span class="hgo">${ico('nav', 'sm')}Ir</span></button>`
    : `<button class="homebar ghost" data-act="addstay"><span class="hi">${ico('home', 'sm')}</span><span class="ht"><b>Adicionar hospedagem</b><small>Aparece em todos os dias e leva você de volta</small></span>${ico('plus', 'sm')}</button>`;
  if (!list.length) return h + `<div class="soft"><b>Nenhum ponto neste dia.</b><p class="mut tiny" style="margin:4px 0 12px">Busque um lugar lá em cima ou adicione direto.</p><button class="btn pri" data-act="addstop" data-id="${esc(id)}">${ico('plus')}Adicionar ponto</button></div>`;
  if (nx) {
    const n = list.indexOf(nx) + 1, lg = legs[nx.id], away = U.pos && hasLL(nx) ? hav(U.pos, nx) : null;
    const after = list[list.indexOf(nx) + 1];
    h += `<div class="nextc" style="--c:${c}">${wkImg(nx, 'nxph')}<div class="row"><span class="badge">${n}</span><div style="flex:1"><div class="eyebrow">${isArr(nx) ? 'Chegada na cidade' : done ? 'Próxima parada' : 'Primeira parada'}${nx.time ? ' · ' + esc(nx.time) : ''}</div><h3>${esc(nx.name)}</h3>
      <div class="meta"><span>${ico(pinIcon(nx), 'sm')}${esc(CATS[nx.cat]?.[0] || '')}</span><span>${ico('clock', 'sm')}${sc.by[nx.id].auto ? '≈ ' : ''}${fmtDur(sc.by[nx.id].dur)} no local</span>${away != null ? `<span>${ico('locate', 'sm')}a ${fmtKm(away)} de você</span>` : (lg && done ? `<span>${legTxt(lg, id)}</span>` : '')}${tkBadge(nx)}</div>
      <p class="tiny" style="margin:6px 0 0;color:var(--ink-2)">Chegada prevista <b>${hm(sc.by[nx.id].arr)}</b> · saída <b>${hm(sc.by[nx.id].dep)}</b>${sc.by[nx.id].late ? ` <span style="color:var(--acc)">· ${fmtDur(sc.by[nx.id].late)} depois do horário marcado</span>` : ''}${sc.by[nx.id].hrs && sc.by[nx.id].hrs.last ? ` · última entrada <b>${esc(sc.by[nx.id].hrs.last)}</b>` : ''}</p>${sc.by[nx.id].hw ? `<div style="margin-top:8px">${urgPill(sc.by[nx.id].hw)}</div>` : ''}
      ${nx.note ? `<p class="tiny" style="margin:8px 0 0;color:var(--ink-2)">${esc(nx.note)}</p>` : ''}</div></div>
      ${hasLL(nx) && !isArr(nx) ? liveBox(id) : ''}
      ${hasLL(nx) && BK.on && !isArr(nx) ? (() => { const pv = prevOf(nx), st = stayFor(id), f = U.pos && hav(U.pos, nx) < 40 ? [U.pos, 'Saindo de onde você está'] : pv ? [pv[0], `Do ponto ${pv[1]}`] : st ? [st, 'Da hospedagem'] : null; return f ? bikeCompareBox(f[0], nx, f[1]) : ''; })() : ''}
      ${isArr(nx) ? `<div class="banner">${ico('flag', 'sm')}<span>Local de chegada na cidade: o roteiro do dia começa aqui, às <b>${hm(sc.by[nx.id].arr)}</b>.</span></div><div class="btns fill"><button class="btn pri" style="background:${c}" data-act="done" data-id="${esc(nx.id)}">${ico('check')}Cheguei em ${esc(nx.name)}</button></div>` : hasLL(nx) ? routeButtons(nx, n, c) + `<div class="btns fill"><button class="btn tonal" data-act="done" data-id="${esc(nx.id)}">${ico('check')}Cheguei no ${n}</button></div>` : `<div class="btns fill"><button class="btn pri" data-act="edit" data-id="${esc(nx.id)}">${ico('pin')}Definir local</button><button class="btn tonal" data-act="done" data-id="${esc(nx.id)}">${ico('check')}Cheguei</button></div>`}
      ${after ? `<p class="tiny mut" style="margin:12px 0 0">Depois: <b style="color:var(--ink)">${esc(after.name)}</b>${after.time ? ' às ' + esc(after.time) : ''}${legs[after.id] ? ' · ' + fmtMin(legs[after.id][0]) : ''}</p>` : '<p class="tiny mut" style="margin:12px 0 0">Última parada do dia</p>'}</div>`;
  } else {
    const nd = days()[i + 1];
    h += `<div class="nextc" style="--c:var(--ok)"><div class="row"><span class="badge">${ico('check')}</span><div><div class="eyebrow">Dia ${i + 1} completo</div><h3>Todos os ${list.length} pontos visitados</h3></div></div>${nd ? `<button class="btn tonal" data-act="view" data-id="${esc(nd.id)}">Ver o dia ${i + 2}</button>` : '<p class="tiny mut" style="margin:0">Fim do roteiro. Boa volta!</p>'}</div>`;
  }
  h += `<div class="sec"><h3>Linha do tempo</h3><button class="link" data-act="addstop" data-id="${esc(id)}">${ico('plus', 'sm')}Ponto</button></div><ol class="tl" style="--c:${c}">`;
  const firstLL = list.find(hasLL), lastLL = [...list].reverse().find(hasLL);
  if ((sc.leaveStay || stay) && firstLL && !sc.arrive) h += `<li class="hrow"><time${sc.leave != null ? ' class="est"' : ''}>${sc.leave != null ? hm(sc.leave) : 'Saída'}</time><button class="dot hdot" data-act="stay" data-id="${esc((sc.leaveStay || stay).id)}" aria-label="Hospedagem">${ico('home', 'sm')}</button><button class="tb" data-act="stay" data-id="${esc((sc.leaveStay || stay).id)}"><b>${esc((sc.leaveStay || stay).name)}</b><small>${sc.leave != null ? `Sair às <b>${hm(sc.leave)}</b> para chegar ${hm(sc.by[list[0].id].arr)} no ponto 1` : 'Hospedagem'}</small></button></li><li class="leg"><span></span><i></i><a class="legl" href="${gmLeg(sc.leaveStay || stay, firstLL, id)}" target="_blank" rel="noopener"><b>${ico('home', 'sm')} → ${list.indexOf(firstLL) + 1}</b><span>${sc.leaveLeg ? legTxt(sc.leaveLeg, id) : esc(firstLL.name)}</span><em>${ico('nav', 'sm')}Maps</em></a></li>`;
  list.forEach((s, j) => {
    if (j) { const lk = legLink(s, j, legs); if (lk) h += `<li class="leg"><span></span><i></i>${lk}</li>`; }
    const P = sc.by[s.id];
    h += `<li class="${isDone(s.id) ? 'done' : ''}${s === nx ? ' now' : ''}"><time${s.time ? '' : ' class="est" title="horário previsto"'}>${esc(s.time || hm(P.arr))}</time><button class="dot" data-act="toggle" data-id="${esc(s.id)}" aria-label="${isDone(s.id) ? 'Desmarcar' : 'Marcar visitado'}: ${esc(s.name)}">${isDone(s.id) ? ico('check', 'sm') : j + 1}</button><button class="tb" data-act="stop" data-id="${esc(s.id)}"><b>${esc(s.name)}</b><small>${hm(P.arr)}–${hm(P.dep)} · ${P.auto ? '≈ ' : ''}${fmtDur(P.dur)} no local${hasLL(s) ? '' : ' · <span style="color:var(--acc)">sem local</span>'}</small>${P.hw && P.hw.lvl !== 'ok' ? urgPill(P.hw) : ''}${P.late ? `<small class="late">Chega ${fmtDur(P.late)} depois do horário marcado</small>` : P.wait >= 30 ? `<small class="free">${fmtDur(P.wait)} livres antes</small>` : ''}${P.hw && P.hw.lvl === 'ok' ? `<small class="hrs">${ico('check', 'sm')}${esc(P.hw.msg)}</small>` : ''}${tkBadge(s)}</button></li>`;
  });
  if (stay && lastLL && sc.back != null) h += `<li class="leg"><span></span><i></i>${homeLink(lastLL, id, list.indexOf(lastLL) + 1, sc.backLeg)}</li><li class="hrow"><time class="est">${hm(sc.back)}</time><button class="dot hdot" data-act="stay" data-id="${esc(stay.id)}" aria-label="Hospedagem">${ico('home', 'sm')}</button><button class="tb" data-act="stay" data-id="${esc(stay.id)}"><b>${esc(stay.name)}</b><small>Chegada prevista na hospedagem: <b>${hm(sc.back)}</b>${sc.back >= 1440 ? ' (depois da meia-noite)' : ''}</small></button></li>`;
  else if (stay && lastLL) h += `<li class="leg"><span></span><i></i>${homeLink(lastLL, id, list.indexOf(lastLL) + 1)}</li><li class="hrow"><time>Fim</time><button class="dot hdot" data-act="editday" data-id="${esc(id)}" aria-label="Editar dia">${ico('home', 'sm')}</button><button class="tb" data-act="editday" data-id="${esc(id)}"><b>Sem volta à hospedagem</b><small>Último dia da viagem · toque para mudar</small></button></li>`;
  h += `</ol>`;
  const url = gmDay(list.filter(s => !isDone(s.id)), true);
  h += `<div class="btns fill" style="margin-top:16px">${url ? `<a class="btn line sm" href="${url}" target="_blank" rel="noopener">${ico('nav', 'sm')}Rota do restante</a>` : ''}<button class="btn line sm" data-act="addexp" data-id="${esc(id)}">${ico('wallet', 'sm')}Gasto · ${brl(spent)}</button></div>`;
  return h;
}
function renderRoteiro() {
  if (!D.created) return welcome();
  // os botões de dia lá em cima mandam: um dia por vez, ou todos em "Todos os dias"
  const all = days(), cd = curDay(), ds = U.view === 'all' ? all : all.filter(d => d.id === cd), total = D.stops.length;
  const one = U.view !== 'all' && ds[0], oi = one ? dayIdx(one.id) : -1;
  let h = `<div class="shead"><div><div class="eyebrow">${one ? `Dia ${oi + 1} de ${all.length} · ${stopsOf(one.id).length} pontos` : `${all.length} ${all.length === 1 ? 'dia' : 'dias'} · ${total} ${total === 1 ? 'ponto' : 'pontos'}`}</div><h2>${one ? 'Roteiro do dia' : 'Roteiro completo'}</h2></div><button class="btn tonal sm" style="margin-left:auto" data-act="share">${ico('share', 'sm')}Enviar</button></div>`;
  h += ds.map(d => {
    const i = dayIdx(d.id), c = dcol(d.id), list = stopsOf(d.id), legs = legsOf(d.id), m = modeOf(d.id), url = gmDay(list);
    const sc = schedule(d.id), wxc = wxChip(d.id, false);
    return `<section class="day" style="--c:${c}"><div class="dhead"><span class="dnum"><b>${i + 1}</b>dia</span><div><h3>${esc(d.title || fmtDay(d.date))}</h3><small>${esc(fmtDay(d.date, { weekday: 'long', day: 'numeric', month: 'short' }))}</small>${list.length ? `<small class="dsum">${sc.leave != null ? 'Sai ' + hm(sc.leave) + ' da hospedagem' : sc.arrive ? 'Chega ' + hm(sc.start) + ' em ' + esc(sc.arrive.name) : hm(sc.start)} → ${sc.back != null ? 'volta ' + hm(sc.back) : hm(sc.end) + (stayFor(d.id) && !returnsHome(d.id) ? ' (sem volta)' : '')} · ${fmtDur(sc.visit)} nos lugares${sc.travel ? ' · ' + fmtDur(sc.travel) + ' de deslocamento' + (modeOf(d.id) === 'car' ? ' (com espera)' : modeOf(d.id) === 'bike' ? ' (com estações)' : '') : ''}</small>` : ''}${wxc ? `<div class="dayline" style="margin:6px 0 0">${wxc}</div>` : (wxChip(d.id, true) ? `<div class="dayline" style="margin:6px 0 0">${wxChip(d.id, true)}</div>` : '')}</div><button class="btn line ic sm" data-act="editday" data-id="${esc(d.id)}" aria-label="Editar dia ${i + 1}">${ico('edit', 'sm')}</button></div>
    <ol class="stops">${list.map((s, j) => `${j && legLink(s, j, legs) ? `<li class="sleg">${legLink(s, j, legs)}</li>` : ''}<li class="stop"><span class="n">${isDone(s.id) ? ico('check', 'sm') : j + 1}</span><button class="tx" data-act="stop" data-id="${esc(s.id)}"><b>${esc(s.name)}</b><small>${s.time ? esc(s.time) : '≈ ' + hm(sc.by[s.id].arr)} · ${sc.by[s.id].auto ? '≈ ' : ''}${fmtDur(sc.by[s.id].dur)} no local${hasLL(s) ? '' : ' · <span class="warn">sem local</span>'}</small>${sc.by[s.id].hw && sc.by[s.id].hw.lvl !== 'ok' ? urgPill(sc.by[s.id].hw) : sc.by[s.id].hw ? `<small class="hrs">${esc(sc.by[s.id].hw.msg)}</small>` : ''}${sc.by[s.id].late ? `<small class="late">Chega ${fmtDur(sc.by[s.id].late)} depois do horário marcado</small>` : ''}${tkBadge(s)}</button>${wkImg(s, 'sth')}<span class="ord"><button data-act="up" data-id="${esc(s.id)}" ${j ? '' : 'disabled'} aria-label="Subir">${ico('up', 'sm')}</button><button data-act="down" data-id="${esc(s.id)}" ${j < list.length - 1 ? '' : 'disabled'} aria-label="Descer">${ico('down', 'sm')}</button></span>${j && legLink(s, j, legs) ? legModeSel(s, legs, j + 1) : ''}</li>`).join('')}</ol>
    ${dayAlerts(d.id) ? `<div style="padding:4px 14px 0">${dayAlerts(d.id)}</div>` : ''}${rainAlert(d.id) ? `<div style="padding:0 14px">${rainAlert(d.id)}</div>` : ''}<div class="dfoot"><button class="btn pri sm" data-act="addstop" data-id="${esc(d.id)}">${ico('plus', 'sm')}Ponto</button>${url ? `<a class="btn line sm" href="${url}" target="_blank" rel="noopener">${ico('nav', 'sm')}Maps</a>` : ''}</div></section>`;
  }).join('');
  h += `<div class="btns fill">${one ? `<button class="btn line" data-act="view" data-id="all">Ver todos os dias</button>` : ''}<button class="btn line" data-act="addday">${ico('plus')}Adicionar dia</button></div>
  <div class="btns fill" style="margin-top:10px"><button class="btn tonal" data-act="txtai">${ico('copy')}Copiar roteiro em texto para IA</button></div>`;
  return h;
}
function balance() { const paid = [0, 0], owe = [0, 0]; for (const x of D.exps) { const a = num(x.amount), p = x.payer === 1 ? 1 : 0; paid[p] += a; if (x.split === 'p0') owe[0] += a; else if (x.split === 'p1') owe[1] += a; else { owe[0] += a / 2; owe[1] += a / 2; } } return { paid, owe, net: paid[0] - owe[0] }; }
function bars(rows) { const mx = Math.max(1, ...rows.map(r => r[1])); return `<div class="bars">${rows.map(r => `<div class="bar" style="--c:${r[2]}"><span>${esc(r[0])}</span><span>${brl(r[1])}</span><i><b style="width:${r[1] / mx * 100}%"></b></i></div>`).join('')}</div>`; }
function renderGastos() {
  if (!D.created) return welcome();
  const p = people(), tot = D.exps.reduce((a, x) => a + num(x.amount), 0), bud = num(D.trip.budget), { paid, owe, net } = balance();
  let h = `<div class="shead"><div><div class="eyebrow">Total gasto</div><div class="total">${brl(tot)}</div></div><button class="btn acc sm" style="margin-left:auto" data-act="addexp">${ico('plus', 'sm')}Gasto</button></div>`;
  if (bud) { const pc = tot / bud * 100; h += `<div class="meter"><i class="${pc > 100 ? 'over' : ''}" style="width:${Math.min(100, pc)}%"></i></div><p class="tiny mut" style="margin:6px 0 0">${pc > 100 ? 'Passou ' + brl(tot - bud) + ' do' : 'Restam ' + brl(bud - tot) + ' do'} orçamento de ${brl(bud)} · ${brl(tot / 2)} por pessoa</p>`; }
  else h += `<button class="link" data-act="trip">Definir orçamento</button>`;
  h += Math.abs(net) < .01 ? `<div class="settle ok">${ico('check')}Contas em dia entre vocês</div>` : `<div class="settle">${ico('wallet')}<span>Para acertar: <b>${esc(p[net > 0 ? 1 : 0])} → ${esc(p[net > 0 ? 0 : 1])}</b> · ${brl(Math.abs(net))}</span></div>`;
  h += `<div class="split"><div class="soft"><span class="tiny mut">${esc(p[0])} pagou</span><b>${brl(paid[0])}</b><span class="tiny mut">parte: ${brl(owe[0])}</span></div><div class="soft"><span class="tiny mut">${esc(p[1])} pagou</span><b>${brl(paid[1])}</b><span class="tiny mut">parte: ${brl(owe[1])}</span></div></div>`;
  if (!D.exps.length) return h + `<div class="empty" style="padding-top:22px"><p class="mut">Nenhum gasto ainda. Lance o primeiro — o app divide entre vocês automaticamente.</p></div>`;
  const bc = {}; for (const x of D.exps) bc[x.cat] = (bc[x.cat] || 0) + num(x.amount);
  h += `<div class="sec"><h3>Por categoria</h3></div>` + bars(Object.entries(bc).sort((a, b) => b[1] - a[1]).map(([k, v]) => [(ECATS[k] || ECATS.outro)[0], v, (ECATS[k] || ECATS.outro)[2]]));
  const byDay = days().map((d, i) => ['Dia ' + (i + 1) + ' · ' + fmtDay(d.date, { day: 'numeric', month: 'short' }), D.exps.filter(x => x.day === d.id).reduce((a, x) => a + num(x.amount), 0), dcol(d.id)]);
  byDay.push(['Geral / antes da viagem', D.exps.filter(x => dayIdx(x.day) < 0).reduce((a, x) => a + num(x.amount), 0), '#98a2b3']);
  h += `<div class="sec"><h3>Por dia</h3></div>` + bars(byDay.filter(r => r[1] > 0));
  h += `<div class="sec"><h3>Lançamentos</h3><span class="tiny mut">${D.exps.length}</span></div><ul class="exl">` + D.exps.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map(x => { const e = ECATS[x.cat] || ECATS.outro, di = dayIdx(x.day);
    return `<li><button data-act="editexp" data-id="${esc(x.id)}"><span class="ei" style="background:${e[2]}">${ico(e[1], 'sm')}</span><span class="t"><b>${esc(x.desc || e[0])}</b><small>${di >= 0 ? 'Dia ' + (di + 1) : 'Geral'} · ${esc(p[x.payer === 1 ? 1 : 0])} pagou${x.split === 'p0' ? ' · só ' + esc(p[0]) : x.split === 'p1' ? ' · só ' + esc(p[1]) : ''}</small></span><span class="v">${brl(x.amount)}</span></button></li>`; }).join('') + `</ul>`;
  return h;
}
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function renderMais() {
  let h = `<div class="shead"><div><div class="eyebrow">${D.created ? esc(D.trip.name) : 'Roteiro Rio'}</div><h2>Mais</h2></div></div>`;
  const inst = standalone() ? ['Aplicativo instalado', 'Você já está usando o app no celular'] : ['Instalar no celular', isIOS ? 'Safari › Compartilhar › Adicionar à Tela de Início' : 'Coloca o ícone na tela inicial, abre em tela cheia'];
  h += `<div class="list"><button class="li" data-act="install"><span class="lic">${ico('phone')}</span><span><b>${inst[0]}</b><small>${inst[1]}</small></span>${ico('chev', 'chev')}</button>`;
  if (D.created) h += `<button class="li" data-act="txtai"><span class="lic">${ico('copy')}</span><span><b>Roteiro em texto para IA</b><small>Copie e cole no ChatGPT, Gemini ou Claude</small></span>${ico('chev', 'chev')}</button>`;
  if (D.created) h += `<button class="li" data-act="share"><span class="lic">${ico('share')}</span><span><b>Enviar roteiro para alguém</b><small>Link que abre o roteiro no celular da outra pessoa</small></span>${ico('chev', 'chev')}</button>
    <button class="li" data-act="offline"><span class="lic">${ico('cloud')}</span><span><b>Salvar mapas para usar offline</b><small>Baixa o mapa das regiões do roteiro</small></span>${ico('chev', 'chev')}</button>`;
  h += `</div>`;
  if (D.created) h += `<div class="sec"><h3>Viagem</h3></div><div class="list"><button class="li" data-act="trip"><span class="lic">${ico('gear')}</span><span><b>Viagem, pessoas, orçamento e trânsito</b><small>${esc(people().join(' e '))}${D.trip.budget ? ' · ' + brl(D.trip.budget) : ''} · Uber ${carWait()} min · trânsito ${TRAFFIC_TX[D.trip.traffic || 'normal'].toLowerCase()}</small></span>${ico('chev', 'chev')}</button>
    <button class="li" data-act="stays"><span class="lic">${ico('home')}</span><span><b>Hospedagem</b><small>${stays().length ? esc(stays().map(h => h.name).join(' · ')) : 'Onde vocês vão ficar'}</small></span>${ico('chev', 'chev')}</button>
    <div class="li" style="flex-wrap:wrap;cursor:default"><span class="lic">${ico('layers')}</span><span><b>Tipo de mapa</b><small>Toque para trocar: muda na hora</small></span><div class="layerrow">${layerTiles()}</div></div></div>`;
  h += `<div class="sec"><h3>Dados</h3></div><div class="list">${D.created ? `<button class="li" data-act="export"><span class="lic">${ico('download')}</span><span><b>Baixar cópia de segurança</b><small>Arquivo com todo o roteiro e gastos</small></span>${ico('chev', 'chev')}</button>` : ''}
    <label class="li" style="cursor:pointer"><span class="lic">${ico('upload')}</span><span><b>Restaurar de um arquivo</b><small>Abre uma cópia de segurança</small></span><input type="file" id="importFile" accept="application/json,.json" hidden></label>
    ${D.created ? `<button class="li" data-act="wipe"><span class="lic" style="background:#fff1ef;color:var(--acc)">${ico('trash')}</span><span><b>Apagar viagem deste aparelho</b><small>Não afeta o celular da outra pessoa</small></span></button>` : ''}</div>
    <p class="tiny mut" style="margin:16px 2px 0">Mapa © OpenStreetMap, OpenMapTiles, OpenFreeMap. Rotas: OSRM / FOSSGIS. Busca: Photon (Komoot) e Nominatim. Fotos e resumos: Wikipédia (CC BY-SA). Estações: Bike Itaú / Tembici (dados abertos GBFS). Os dados ficam salvos só neste aparelho.</p>`;
  return h;
}
function hoursBlock(s, P) {
  const h = P.hrs, wd = weekdayOf(s.day), dn = wd != null ? WD_PT[wd].toLowerCase() : 'neste dia', c = ohGet(s), loading = !h && hasLL(s) && !ohKnown(s) && navigator.onLine;
  let body;
  if (h && h.closed) body = `<b class="bad">Fechado ${wd != null ? 'às ' + ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'][wd] : 'neste dia'}</b>`;
  else if (h && (h.open || h.close || h.last)) body = `<b>${h.close ? esc(h.open || '?') + ' – ' + esc(h.close) : 'Abre ' + esc(h.open || '?')}</b><span>Última entrada: <b>${esc(h.last || '—')}</b>${h.lastEst ? ' <span class="mut">(estimada)</span>' : ''}</span>`;
  else if (h && h.raw) body = `<span class="mut">Horário no mapa: ${esc(h.raw)}</span>`;
  else body = `<span class="mut">${loading ? 'Procurando o horário…' : 'Horário não encontrado no mapa.'}</span>`;
  return `<div class="hours"><div class="hh">${ico('clock', 'sm')}<span>Funcionamento (${dn})</span></div><div class="hb">${body}</div>
    ${P.hw && !(h && h.closed) ? `<div style="margin-top:8px">${urgPill(P.hw)}</div>` : ''}
    <p class="tiny mut" style="margin:6px 0 0">${h && h.src === 'guia' ? `Horário oficial divulgado pelo local (conferido em dez/2026).${h.note ? ' ' + esc(h.note) + '.' : ''} Feriados e alta temporada podem mudar.` : h && h.src === 'osm' ? `Fonte: OpenStreetMap${c && c.n ? ' (' + esc(c.n) + ')' : ''}. Pode estar desatualizado.` : h && h.src === 'me' ? 'Horário salvo neste ponto.' : 'Este lugar não tem horário de visitação cadastrado.'}${h && h.lastEst ? ' A última entrada não é divulgada: estimamos 30 min antes de fechar.' : ''}</p>
    <div class="btns" style="margin-top:8px"><a class="btn line sm" href="https://www.google.com/search?q=${encodeURIComponent('horário de funcionamento ' + s.name + ' última entrada')}" target="_blank" rel="noopener">${ico('search', 'sm')}Confirmar no site oficial</a></div></div>`;
}
function renderStopCard(id) {
  const s = D.stops.find(x => x.id === id); if (!s) { U.sel = null; return renderTab(); }
  const list = stopsOf(s.day), n = list.indexOf(s) + 1, di = dayIdx(s.day), c = dcol(s.day), lg = legsOf(s.day)[s.id], away = U.pos && hasLL(s) ? hav(U.pos, s) : null, P = schedule(s.day).by[s.id];
  return `<div class="shead"><button class="btn line ic sm" data-act="back" aria-label="Voltar">${ico('back', 'sm')}</button><div style="flex:1"><div class="eyebrow" style="color:${c}">Dia ${di + 1} · Parada ${n}${s.time ? ' · ' + esc(s.time) : ''}</div><h2>${esc(s.name)}</h2></div></div>
  ${wikiBlock(s)}
  <div class="meta" style="margin:-6px 0 12px"><span>${ico(pinIcon(s), 'sm')}${esc(CATS[s.cat]?.[0] || '')}</span>${lg ? `<span>${legTxt(lg, s.day)} da parada anterior</span>` : ''}${away != null ? `<span>${ico('locate', 'sm')}a ${fmtKm(away)} de você</span>` : ''}${isDone(s.id) ? `<span style="color:var(--ok)">${ico('check', 'sm')}Visitado</span>` : ''}</div>
  ${(() => { if (isDone(s.id) || !U.pos || !hasLL(s) || isArr(s)) return ''; const L = liveLeg(s, s.day); if (!L || L[1] > 150000) return ''; return `<div class="live sm"><span class="lpulse"></span><div class="lt"><small>Saindo agora de onde você está</small><div class="lrow"><b>${hm(nowMin() + Math.round(L[0] / 60))}</b><em class="ok">chegada</em></div><span class="ls">${legTxt(L)}${L[2] ? '' : ' · estimado'}</span></div></div>`; })()}
  <div class="plan"><div><small>Chegada prevista</small><b>${hm(P.arr)}</b></div><div><small>${isArr(s) ? 'Desembarque' : 'Tempo no local'}</small><b>${P.auto ? '≈ ' : ''}${fmtDur(P.dur)}</b></div><div><small>Saída</small><b>${hm(P.dep)}</b></div></div>
  ${isArr(s) ? `<div class="banner">${ico('flag', 'sm')}<span><b>Local de chegada na cidade.</b> O dia ${di + 1} começa aqui, sem trajeto antes: os horários seguintes contam a partir da chegada.</span></div>` : hoursBlock(s, P)}
  ${P.late ? `<p class="tiny" style="margin:-4px 0 10px;color:var(--acc)">Pelo plano, você chega ${fmtDur(P.late)} depois do horário marcado (${esc(s.time)}).</p>` : ''}${P.auto ? `<p class="tiny mut" style="margin:-4px 0 10px">Tempo estimado pelo tipo de lugar. Ajuste em Editar se quiser.</p>` : ''}
  ${s.tk === 'buy' ? `<div class="tkrow">${ico('ticket', 'sm')}<span><b>Ingresso: falta comprar</b></span>${safeUrl(s.tkurl) ? `<a class="btn pri sm" href="${esc(safeUrl(s.tkurl))}" target="_blank" rel="noopener">Comprar</a>` : ''}<button class="btn tonal sm" data-act="tkok" data-id="${esc(s.id)}">Já comprei</button></div>`
    : s.tk === 'ok' ? `<div class="tkrow ok">${ico('ticket', 'sm')}<span><b>Ingresso comprado</b>${s.tkcode ? `<small>${esc(s.tkcode)}</small>` : ''}</span></div>`
    : !s.tk && paidHint(s) ? `<div class="tkrow hint">${ico('ticket', 'sm')}<span><b>Costuma precisar de ingresso</b></span><button class="btn line sm" data-act="tkbuy" data-id="${esc(s.id)}">Preciso comprar</button><button class="btn line sm" data-act="tkno" data-id="${esc(s.id)}">Não precisa</button></div>` : ''}
  ${s.addr ? `<p class="tiny mut" style="margin:0 0 10px">${esc(s.addr)}</p>` : ''}${s.note ? `<div class="soft tiny" style="margin:0 0 14px;white-space:pre-wrap">${esc(s.note)}</div>` : ''}
  ${(() => { if (!hasLL(s)) return `<div class="btns fill" style="margin-bottom:10px"><button class="btn pri" data-act="edit" data-id="${esc(s.id)}">${ico('pin')}Definir local no mapa</button></div>`;
    const nt = nextOf(s), hl = homeLink(s, s.day, n);
    const pv = prevOf(s), from = U.pos && !isDone(s.id) && hav(U.pos, s) < 40 ? [U.pos, 'Saindo de onde você está'] : pv ? [pv[0], `Do ponto ${pv[1]} (${pv[0].name})`] : stayFor(s.day) ? [stayFor(s.day), 'Da hospedagem'] : null;
    return `${isArr(s) ? '' : `<div class="eyebrow" style="margin:0 0 8px">Como chegar ao ponto ${n}</div>${from ? bikeCompareBox(from[0], s, from[1]) : ''}${routeButtons(s, n, c)}`}
    ${nt || hl ? `<div class="eyebrow" style="margin:14px 0 8px">Saindo daqui</div><div class="stack8">${nt ? `<a class="legl" href="${gmLeg(s, nt[0])}" target="_blank" rel="noopener"><b>${n} → ${nt[1]}</b><span>${esc(nt[0].name)}</span><em>${ico('nav', 'sm')}Maps</em></a>` : ''}${hl}</div>` : ''}<div style="height:12px"></div>`; })()}
  <div class="btns fill"><button class="btn tonal" data-act="toggle" data-id="${esc(s.id)}">${ico('check')}${isDone(s.id) ? 'Desmarcar visita' : 'Já visitei'}</button><button class="btn line" data-act="edit" data-id="${esc(s.id)}">${ico('edit')}Editar</button></div>`;
}
function renderStayCard(id) {
  const h = stays().find(x => x.id === id); if (!h) { U.stay = null; return renderTab(); }
  const day = curDay(), list = day ? stopsOf(day) : [], last = [...list].reverse().find(s => isDone(s.id) && hasLL(s)), ln = last ? list.indexOf(last) + 1 : 0;
  const range = h.from || h.to ? ` · ${h.from ? fmtDay(h.from, { day: 'numeric', month: 'short' }) : 'início'} a ${h.to ? fmtDay(h.to, { day: 'numeric', month: 'short' }) : 'fim'}` : ' · todos os dias';
  return `<div class="shead"><button class="btn line ic sm" data-act="closestay" aria-label="Voltar">${ico('back', 'sm')}</button><div style="flex:1"><div class="eyebrow">Hospedagem${esc(range)}</div><h2>${esc(h.name)}</h2></div></div>
  ${h.addr ? `<p class="tiny mut" style="margin:-6px 0 14px">${esc(h.addr)}</p>` : ''}
  <div class="eyebrow" style="margin:0 0 8px">Ir para a hospedagem</div>
  <a class="btn pri" style="width:100%;margin-bottom:8px;background:#0f1720" href="${gmTo(h, day)}" data-at="home" target="_blank" rel="noopener">${ico('home')}De onde estou até a hospedagem</a>
  <div class="btns fill" style="margin-bottom:12px">${last ? `<a class="btn line sm" href="${gmLeg(last, h, day)}" data-at="home" target="_blank" rel="noopener">${ico('nav', 'sm')}Do ponto ${ln}</a>` : ''}<a class="btn uber sm" href="${uberTo(h)}" data-at="home" target="_blank" rel="noopener">${ico('car', 'sm')}Uber</a>${btn99(h, true)}<a class="btn line sm" href="${wazeTo(h)}" data-at="home" target="_blank" rel="noopener">Waze</a></div>
  ${atHome(day) ? `<div class="banner">${ico('info', 'sm')}<span>Marcado que vocês foram para a hospedagem: o próximo trajeto já sai daqui.</span></div>` : ''}
  <div class="btns fill"><button class="btn tonal sm" data-act="athome">${ico('check', 'sm')}Estou na hospedagem</button><button class="btn line sm" data-act="editstay" data-id="${esc(h.id)}">${ico('edit', 'sm')}Editar</button></div>`;
}
function renderPlaceCard() {
  if (U.place.bike) return renderBikeCard();
  const p = U.place, ds = days(), cd = curDay();
  return `<div class="shead"><button class="btn line ic sm" data-act="closeplace" aria-label="Fechar">${ico('x', 'sm')}</button><div style="flex:1"><div class="eyebrow">${esc(p.kind || CATS[p.cat]?.[0] || 'Lugar')}</div><h2>${esc(p.name)}</h2></div></div>
  ${p.sub ? `<p class="tiny mut" style="margin:-6px 0 14px">${esc(p.sub)}</p>` : ''}
  ${D.created && ds.length ? `<div class="btns fill" style="margin-bottom:10px"><button class="btn pri" data-act="addplace">${ico('plus')}Adicionar ao Dia ${dayIdx(cd) + 1}</button></div><div class="btns fill"><button class="btn line sm" data-act="addplace" data-other="1">Escolher outro dia</button><a class="btn line sm" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank" rel="noopener">Ver no Google Maps</a></div><div class="btns fill" style="margin-top:8px">${uberBtn({ ...p, addr: p.sub }, 'Uber até aqui')}${btn99({ ...p, addr: p.sub })}</div>` : `<div class="btns fill"><a class="btn line" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank" rel="noopener">Ver no Google Maps</a></div>`}`;
}
function renderTab() { return { hoje: renderHoje, roteiro: renderRoteiro, gastos: renderGastos, mais: renderMais }[U.tab](); }
function renderSheet() {
  const b = $('#sbody'), st = b.scrollTop;
  b.innerHTML = U.place ? renderPlaceCard() : U.stay ? renderStayCard(U.stay) : U.sel ? renderStopCard(U.sel) : renderTab();
  const key = U.place ? 'p' + U.place.lat : U.stay ? 'h' + U.stay : U.sel ? 's' + U.sel : 't' + U.tab;
  b.scrollTop = key === U.lastCard ? st : 0; U.lastCard = key;
}
function render() {
  header(); chips(); modeSwitch(); renderSheet(); setTimeout(ensureWx, 50);
  if (D.created && (U.tab === 'hoje' || U.tab === 'roteiro')) setTimeout(() => { const l = visibleDays().flatMap(id => stopsOf(id)); queueOH(l); queueWiki(l); }, 300); drawMarkers(); drawStays(); drawRoutes();
  document.querySelectorAll('.nav button').forEach(x => x.classList.toggle('on', x.dataset.tab === U.tab));
  const key = U.view + '|' + visibleDays().map(id => stopsOf(id).filter(hasLL).map(s => s.id + s.lat + s.lng).join()).join('/');
  if (map && key !== U.fitted && !U.place && !U.pick) { U.fitted = key; fitView(); }
}
const LAYER_PREV = { padrao: 'linear-gradient(135deg,#f2efe9 0 50%,#aad3df 50%)', claro: 'linear-gradient(135deg,#fafafa 0 50%,#d4dadc 50%)', sat: 'linear-gradient(135deg,#3d5a3c 0 50%,#1e4a63 50%)' };
const layerTiles = () => Object.keys(STYLE_NAMES).map(k => `<button class="layer${D.style === k ? ' on' : ''}" data-act="style" data-id="${k}" aria-pressed="${D.style === k}"><span style="background:${LAYER_PREV[k]}"></span>${STYLE_NAMES[k]}</button>`).join('');
function renderLayers() { $('#layers').innerHTML = layerTiles(); }

/* ================= edição (modais) ================= */
const killPreview = () => { if (prevMap) { try { prevMap.remove(); } catch (e) { } prevMap = null; } };
const modal = html => { killPreview(); $('#mbody').innerHTML = html; $('#modal').hidden = false; };
const mclose = () => { killPreview(); $('#modal').hidden = true; $('#mbody').innerHTML = ''; };
let confirmCb = null;
const ask = (t, sub, ok, cb) => { confirmCb = cb; modal(`<h2>${esc(t)}</h2>${sub ? `<p class="mut" style="margin:-6px 0 16px">${esc(sub)}</p>` : ''}<div class="btns fill"><button class="btn line" data-act="mclose">Cancelar</button><button class="btn acc" data-act="confirm">${esc(ok)}</button></div>`); };
let draft = null;
function editStop(s) {
  draft = { ...s };
  const isNew = !D.stops.some(x => x.id === s.id);
  modal(`<h2>${isNew ? 'Novo ponto' : 'Editar ponto'}</h2><form id="fStop">
  <div class="f">Onde fica?<div class="acw">${ico('search', 'sm')}<input id="locq" class="acq" data-k="stop" type="search" autocomplete="off" enterkeyhint="search" placeholder="${hasLL(draft) ? 'Buscar outro local' : 'Ex.: AquaRio, Praia de Botafogo 300'}" aria-label="Buscar o local pelo nome ou endereço"></div><div class="ac" id="ac" hidden></div></div>
  ${previewBox(draft)}<div class="locrow"><span style="color:${hasLL(draft) ? 'var(--ok)' : 'var(--mut)'}">${ico(hasLL(draft) ? 'check' : 'pin')}</span><span class="tx"><b>${hasLL(draft) ? 'Local encontrado' : 'Digite o nome acima'}</b><span class="mut">${hasLL(draft) ? esc(draft.addr || `${draft.lat.toFixed(5)}, ${draft.lng.toFixed(5)}`) : 'O app acha o local sozinho. Se preferir, marque no mapa.'}</span></span><button type="button" class="btn line sm" data-act="pick">${hasLL(draft) ? 'Ajustar' : 'No mapa'}</button></div>
  <label class="arrchk"><input type="checkbox" name="arr" ${isArr(draft) ? 'checked' : ''}><span>${ico('flag', 'sm')}<b>Local de chegada na cidade</b><small>Rodoviária, aeroporto… Vira o 1º ponto do dia e não conta trajeto antes dele</small></span></label>
  <label class="f">Nome no roteiro<input name="sname" required maxlength="80" value="${esc(draft.name || '')}" placeholder="Preenchido ao escolher o local; pode mudar"></label>
  ${(() => { const l = stopsOf(draft.day), idx = l.findIndex(x => x.id === draft.id), tot = idx >= 0 ? l.length : l.length + 1, cur = draft._pos || (idx >= 0 ? idx + 1 : tot);
    return `<div class="g3"><label class="f">Dia<select name="day">${days().map((x, i) => `<option value="${esc(x.id)}" ${x.id === draft.day ? 'selected' : ''}>Dia ${i + 1}</option>`).join('')}</select></label><label class="f">Ordem<select name="pos">${Array.from({ length: tot }, (_, k) => `<option value="${k + 1}" ${k + 1 === cur ? 'selected' : ''}>${k + 1}º</option>`).join('')}</select></label><label class="f">Horário<input type="time" name="time" value="${esc(draft.time || '')}"></label></div>`; })()}
  <div class="g2"><label class="f">Tempo no local<select name="dur">${[0, 15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360].map(v => `<option value="${v}" ${(+draft.dur || 0) === v ? 'selected' : ''}>${v ? fmtDur(v) : `Auto · ≈ ${fmtDur(estDur(draft))}`}</option>`).join('')}</select></label>
  <label class="f">Ingresso<select name="tk"><option value="">${paidHint(draft) ? 'Costuma precisar' : 'Não sei'}</option>${Object.entries(TK).map(([k, v]) => `<option value="${k}" ${draft.tk === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  ${draft.tk === 'buy' || draft.tk === 'ok' ? `<div class="g2"><label class="f">Link para comprar<input name="tkurl" inputmode="url" maxlength="300" value="${esc(draft.tkurl || '')}" placeholder="https://..."></label><label class="f">Código / observação<input name="tkcode" maxlength="80" value="${esc(draft.tkcode || '')}" placeholder="Ex.: reserva 4821, 10h"></label></div>` : ''}
  <label class="f">Tipo<select name="cat">${Object.entries(CATS).filter(([k]) => k !== 'chegada').map(([k, v]) => `<option value="${k}" ${k === (isArr(draft) ? 'transp' : draft.cat || 'turismo') ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
  <label class="f">Anotações<textarea name="note" maxlength="500" placeholder="Ingresso, horário de funcionamento, dica…">${esc(draft.note || '')}</textarea></label>
  <div class="btns fill">${isNew ? '' : `<button type="button" class="btn line" data-act="delstop" data-id="${esc(draft.id)}">${ico('trash', 'sm')}Excluir</button>`}<button class="btn pri">Salvar</button></div></form>`);
  mountPreview(draft);
  if (hasLL(draft) && !ohKnown(draft)) { const d0 = { ...draft }; queueOH([d0], true); }
  if (isNew && !hasLL(draft)) setTimeout(() => $('#locq')?.focus(), 80);
}
const readExtra = f => { if (f.open) { draft.open = f.open.value; draft.close = f.close.value; draft.last = f.last.value; draft.offd = [...f.querySelectorAll('[name=offd]:checked')].map(x => +x.value); }
  draft.dur = +f.dur.value || 0; draft.tk = f.tk.value || ''; if (f.tkurl) draft.tkurl = f.tkurl.value.trim(); if (f.tkcode) draft.tkcode = f.tkcode.value.trim(); };
function readStop() { const f = $('#fStop'); if (!f) return; readExtra(f); draft.name = f.sname.value.trim(); draft._pos = +f.pos.value || 0; draft.day = f.day.value; draft.time = f.time.value; draft.cat = f.arr && f.arr.checked ? 'chegada' : f.cat.value; draft.note = f.note.value.trim(); }
function newStop(day, extra = {}) { const l = stopsOf(day); return { id: uid(), day, order: l.length ? Math.max(...l.map(s => s.order || 0)) + 1 : 0, name: '', cat: 'turismo', time: '', note: '', ...extra }; }
// mini mapa com balão para conferir (e ajustar arrastando) o local escolhido
let prevMap = null;
function mountPreview(obj) {
  if (prevMap) { try { prevMap.remove(); } catch (e) { } prevMap = null; }
  const el = $('#prevMap'); if (!el || !hasLL(obj) || !window.maplibregl) return;
  prevMap = new maplibregl.Map({ container: el, style: STYLE[D.style] || STYLE.padrao, center: [obj.lng, obj.lat], zoom: 16.3, attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: false });
  prevMap.touchZoomRotate.disableRotation();
  const pin = document.createElement('div'); pin.className = 'balloon'; pin.innerHTML = '<div class="drop"></div>';
  const mk = new maplibregl.Marker({ element: pin, anchor: 'bottom', offset: [0, -6], draggable: true }).setLngLat([obj.lng, obj.lat]).addTo(prevMap);
  mk.on('dragend', () => { const p = mk.getLngLat(); obj.lat = +p.lat.toFixed(6); obj.lng = +p.lng.toFixed(6); obj.addr = ''; const t = $('#prevTip'); if (t) t.textContent = 'Posição ajustada'; });
  setTimeout(() => prevMap && prevMap.resize(), 300);
}
const previewBox = o => hasLL(o) ? `<div class="prev"><div id="prevMap" aria-label="Mapa com o local escolhido"></div><span class="prevtip" id="prevTip">${ico('pin', 'sm')}Confira o balão. Arraste para ajustar</span></div>` : '';
let draftStay = null;
function editStay(h) {
  draftStay = { ...h }; const isNew = !stays().some(x => x.id === h.id);
  modal(`<h2>${isNew ? 'Hospedagem' : 'Editar hospedagem'}</h2><form id="fStay"><input type="hidden" name="xid" value="${esc(draftStay.id)}">
  <div class="f">Onde vocês vão ficar?<div class="acw">${ico('search', 'sm')}<input class="acq" data-k="stay" type="search" autocomplete="off" enterkeyhint="search" placeholder="Hotel, pousada ou endereço do Airbnb"></div><div class="ac" hidden></div></div>
  ${previewBox(draftStay)}<div class="locrow"><span style="color:${hasLL(draftStay) ? 'var(--ok)' : 'var(--mut)'}">${ico(hasLL(draftStay) ? 'check' : 'home')}</span><span class="tx"><b>${hasLL(draftStay) ? 'Local encontrado' : 'Busque acima'}</b><span class="mut">${hasLL(draftStay) ? esc(draftStay.addr || `${draftStay.lat.toFixed(5)}, ${draftStay.lng.toFixed(5)}`) : 'Ex.: Rua Barata Ribeiro 200, Copacabana'}</span></span></div>
  <label class="f">Nome<input name="hname" maxlength="60" required value="${esc(draftStay.name || '')}" placeholder="Ex.: Hotel em Copacabana"></label>
  <div class="g2"><label class="f">De (opcional)<input type="date" name="from" value="${esc(draftStay.from || '')}"></label><label class="f">Até (opcional)<input type="date" name="to" value="${esc(draftStay.to || '')}"></label></div>
  <p class="tiny mut" style="margin:-4px 0 14px">Sem datas, vale para a viagem toda. Vai trocar de hotel no meio? Adicione outra hospedagem com as datas.</p>
  <div class="btns fill">${isNew ? '' : `<button type="button" class="btn line" data-act="delstay" data-id="${esc(draftStay.id)}">${ico('trash', 'sm')}Excluir</button>`}<button class="btn pri">Salvar</button></div></form>`);
  mountPreview(draftStay);
  if (isNew && !hasLL(draftStay)) setTimeout(() => $('#fStay .acq')?.focus(), 80);
}
function readStayKeep() { const f = $('#fStay'); if (!f) return; const nm = f.hname.value.trim(); if (nm) draftStay.name = nm; draftStay.from = f.from.value; draftStay.to = f.to.value; }
function staysList() {
  modal(`<h2>Hospedagem</h2>${stays().length ? `<div class="list" style="margin-bottom:14px">${stays().map(h => `<button class="li" data-act="editstay" data-id="${esc(h.id)}"><span class="lic">${ico('home')}</span><span><b>${esc(h.name)}</b><small>${h.from || h.to ? `${h.from ? fmtDay(h.from, { day: 'numeric', month: 'short' }) : 'início'} a ${h.to ? fmtDay(h.to, { day: 'numeric', month: 'short' }) : 'fim'}` : 'Todos os dias'}</small></span>${ico('chev', 'chev')}</button>`).join('')}</div>` : '<p class="mut">Nenhuma hospedagem ainda.</p>'}
  <div class="btns fill"><button class="btn pri" data-act="addstay">${ico('plus')}Adicionar hospedagem</button></div>`);
}
function openStay(id) { closePlaceSilent(); U.sel = null; U.stay = id; render(); if (U.snap !== 'half') setSnap('half'); const h = stays().find(x => x.id === id); if (h) flyTo(h.lng, h.lat, 14); }
function editExp(x) {
  const p = people(), isNew = !D.exps.some(y => y.id === x.id);
  modal(`<h2>${isNew ? 'Novo gasto' : 'Editar gasto'}</h2><form id="fExp"><input type="hidden" name="xid" value="${esc(x.id)}">
  <label class="f">Valor (R$)<input name="amount" required inputmode="decimal" value="${x.amount ? String(x.amount).replace('.', ',') : ''}" placeholder="0,00" style="font:700 22px var(--head)"></label>
  <label class="f">Descrição<input name="desc" maxlength="60" value="${esc(x.desc || '')}" placeholder="Ex.: Almoço em Arraial"></label>
  <div class="g2"><label class="f">Categoria<select name="cat">${Object.entries(ECATS).map(([k, v]) => `<option value="${k}" ${k === (x.cat || 'comida') ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label><label class="f">Dia<select name="day"><option value="">Geral / antes</option>${days().map((d, i) => `<option value="${esc(d.id)}" ${d.id === x.day ? 'selected' : ''}>Dia ${i + 1}</option>`).join('')}</select></label></div>
  <div class="g2"><label class="f">Quem pagou<select name="payer"><option value="0">${esc(p[0])}</option><option value="1" ${x.payer === 1 ? 'selected' : ''}>${esc(p[1])}</option></select></label><label class="f">Dividir<select name="split"><option value="both">Meio a meio</option><option value="p0" ${x.split === 'p0' ? 'selected' : ''}>Só ${esc(p[0])}</option><option value="p1" ${x.split === 'p1' ? 'selected' : ''}>Só ${esc(p[1])}</option></select></label></div>
  <div class="btns fill">${isNew ? '' : `<button type="button" class="btn line" data-act="delexp" data-id="${esc(x.id)}">${ico('trash', 'sm')}Excluir</button>`}<button class="btn pri">Salvar</button></div></form>`);
  if (isNew && matchMedia('(pointer:fine)').matches) setTimeout(() => $('#fExp [name=amount]')?.focus(), 50);
}
function editDay(id) {
  const d = dayOf(id), i = dayIdx(id); if (!d) return;
  modal(`<h2>Dia ${i + 1}</h2><form id="fDay"><input type="hidden" name="xid" value="${esc(id)}"><label class="f">Título<input name="title" maxlength="50" value="${esc(d.title || '')}" placeholder="Ex.: Centro e Pão de Açúcar"></label><label class="f">Data<input type="date" name="date" value="${esc(d.date || '')}"></label>
  <label class="check"><input type="checkbox" name="ret" ${returnsHome(id) ? 'checked' : ''}>Voltar para a hospedagem no fim do dia</label>
  <p class="tiny mut" style="margin:-8px 0 14px">Padrão: volta todos os dias, menos no último (dia de ir embora).</p>
  <div class="btns fill"><button type="button" class="btn line" data-act="delday" data-id="${esc(id)}">${ico('trash', 'sm')}Excluir dia</button><button class="btn pri">Salvar</button></div></form>`);
}
function editTrip() {
  const t = D.trip, p = people();
  modal(`<h2>Viagem</h2><form id="fTrip"><label class="f">Nome da viagem<input name="tname" maxlength="60" value="${esc(t.name || '')}"></label>
  <div class="g2"><label class="f">Pessoa 1<input name="p0" maxlength="24" value="${esc(p[0])}"></label><label class="f">Pessoa 2<input name="p1" maxlength="24" value="${esc(p[1])}"></label></div>
  <div class="g2"><label class="f">Espera pelo Uber/táxi<select name="wait">${[0, 5, 8, 10, 15, 20].map(v => `<option value="${v}" ${carWait() === v ? 'selected' : ''}>${v ? v + ' min' : 'Carro próprio (0)'}</option>`).join('')}</select></label><label class="f">Trânsito<select name="traffic">${Object.entries(TRAFFIC_TX).map(([k, v]) => `<option value="${k}" ${(D.trip.traffic || 'normal') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  <p class="tiny mut" style="margin:-4px 0 12px">Usados no modo Carro/Uber: o tempo de cada trecho soma o trânsito e a espera pelo motorista.</p>
  <label class="f">Orçamento total (R$)<input name="budget" inputmode="decimal" value="${t.budget ? String(t.budget).replace('.', ',') : ''}" placeholder="Ex.: 3000"></label>
  <div class="btns fill"><button class="btn pri">Salvar</button></div></form>`);
}
const money = v => { v = String(v || '').trim().replace(/\s|R\$/g, ''); if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.'); else v = v.replace(/,/g, ''); return Math.round(num(v) * 100) / 100; };

/* ================= escolher no mapa ================= */
function startPick() {
  readStop(); mclose(); U.pick = true; closePlaceSilent();
  $('#pickpin').hidden = false; $('#pickbar').hidden = false; $('.top').style.visibility = 'hidden'; $('#modesw').style.visibility = 'hidden';
  sheet.style.visibility = 'hidden'; document.documentElement.style.setProperty('--sheetH', 'calc(150px + var(--navH))');
  if (hasLL(draft)) map.jumpTo({ center: [draft.lng, draft.lat], zoom: Math.max(map.getZoom(), 16), padding: { top: 0, bottom: 0, left: 0, right: 0 } });
  else { const p = stopsOf(draft.day).filter(hasLL).pop(); map.jumpTo({ center: p ? [p.lng, p.lat] : map.getCenter(), zoom: Math.max(map.getZoom(), 14), padding: { top: 0, bottom: 0, left: 0, right: 0 } }); }
}
function endPick() { U.pick = null; $('#pickpin').hidden = true; $('#pickbar').hidden = true; $('.top').style.visibility = ''; $('#modesw').style.visibility = ''; sheet.style.visibility = ''; setSnap(U.snap); }
function closePlaceSilent() { U.place = null; if (dropMarker) { dropMarker.remove(); dropMarker = null; } }

/* ================= compartilhar por link ================= */
const b64u = bytes => { let s = ''; bytes.forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
async function packTrip(withExp) {
  const o = { v: 2, t: D.trip, d: D.days, s: D.stops.map(({ id, day, order, name, cat, time, note, lat, lng, addr, dur, tk, tkurl, tkcode, open, close, last, offd, legm, u }) => ({ id, day, order, name, cat, time, note, lat, lng, addr, dur, tk, tkurl, tkcode, open, close, last, offd, legm, u })), x: D.del };
  o.h = stays(); if (withExp) o.e = D.exps;
  const json = JSON.stringify(o);
  try { const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer(); return 'z' + b64u(new Uint8Array(buf)); }
  catch (e) { return 'j' + b64u(new TextEncoder().encode(json)); }
}
async function unpackTrip(code) {
  const bytes = unb64u(code.slice(1));
  const json = code[0] === 'z' ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(bytes);
  return sanitize(JSON.parse(json));
}
function sanitize(o) {
  if (!o || typeof o !== 'object') throw new Error('inválido');
  const t = o.t || o.trip || {};
  const cleanStop = s => ({ id: str(s.id, 40), day: str(s.day, 40), order: num(s.order), name: str(s.name, 80), cat: CATS[s.cat] ? s.cat : 'outro', time: /^\d\d:\d\d$/.test(s.time) ? s.time : '', note: str(s.note, 500), lat: Number.isFinite(+s.lat) && s.lat !== null ? +s.lat : undefined, lng: Number.isFinite(+s.lng) && s.lng !== null ? +s.lng : undefined, addr: str(s.addr, 160), dur: Math.max(0, Math.min(900, Math.round(num(s.dur)))) || undefined, tk: TK[s.tk] ? s.tk : undefined, tkurl: safeUrl(str(s.tkurl, 300)) || undefined, tkcode: str(s.tkcode, 80) || undefined, open: /^\d\d:\d\d$/.test(s.open) ? s.open : undefined, close: /^\d\d:\d\d$/.test(s.close) ? s.close : undefined, last: /^\d\d:\d\d$/.test(s.last) ? s.last : undefined, offd: Array.isArray(s.offd) ? s.offd.filter(x => Number.isInteger(x) && x >= 0 && x <= 6).slice(0, 7) : undefined, legm: MODES.includes(s.legm) ? s.legm : undefined, u: num(s.u) });
  return {
    trip: { name: str(t.name, 60) || 'Viagem', people: [str(t.people?.[0], 24) || 'Eu', str(t.people?.[1], 24) || 'Acompanhante'], budget: num(t.budget), mode: MODES.includes(t.mode) ? t.mode : 'foot', wait: Number.isFinite(+t.wait) ? Math.max(0, Math.min(30, +t.wait)) : 8, traffic: TRAFFIC[t.traffic] ? t.traffic : 'normal', u: num(t.u) },
    days: (o.d || o.days || []).filter(d => d && d.id).map(d => ({ id: str(d.id, 40), date: pdate(d.date) ? d.date : '', title: str(d.title, 50), mode: d.mode === 'foot' ? 'foot' : d.mode === 'car' ? 'car' : undefined, ret: typeof d.ret === 'boolean' ? d.ret : undefined, u: num(d.u) })),
    stops: (o.s || o.stops || []).filter(s => s && s.id).map(cleanStop).map(s => { if (!(hasLL(s))) { delete s.lat; delete s.lng; } return s; }),
    exps: (o.e || o.exps) ? (o.e || o.exps).filter(x => x && x.id).map(x => ({ id: str(x.id, 40), desc: str(x.desc, 60), amount: Math.round(num(x.amount) * 100) / 100, cat: ECATS[x.cat] ? x.cat : 'outro', payer: x.payer === 1 ? 1 : 0, split: ['p0', 'p1'].includes(x.split) ? x.split : 'both', day: str(x.day, 40), at: num(x.at), u: num(x.u) })) : null,
    stays: (o.h || o.stays || []).filter(h => h && h.id && Number.isFinite(+h.lat) && Number.isFinite(+h.lng) && h.lat !== null).map(h => ({ id: str(h.id, 40), name: str(h.name, 60) || 'Hospedagem', lat: +h.lat, lng: +h.lng, addr: str(h.addr, 160), from: pdate(h.from) ? h.from : '', to: pdate(h.to) ? h.to : '', u: num(h.u) })),
    del: Object.fromEntries(Object.entries(o.x || o.del || {}).slice(0, 2000).map(([k, v]) => [str(k, 40), num(v)]))
  };
}
function mergeIn(o, replace) {
  if (replace || !D.created) { const keepDone = D.done, st = D.style; D = blank(); D.done = replace ? {} : keepDone; D.style = st; }
  const del = { ...D.del }; for (const k in o.del) del[k] = Math.max(del[k] || 0, o.del[k]);
  const mg = (a, b) => { const m = new Map(a.map(x => [x.id, x])); for (const x of b) { const y = m.get(x.id); if (!y || (x.u || 0) >= (y.u || 0)) m.set(x.id, x); } return [...m.values()].filter(x => !(del[x.id] > (x.u || 0))); };
  D.days = mg(D.days, o.days); D.stops = mg(D.stops, o.stops); D.stays = mg(stays(), o.stays || []); if (o.exps) D.exps = mg(D.exps, o.exps);
  if (!D.created || (o.trip.u || 0) >= (D.trip.u || 0)) D.trip = o.trip;
  D.del = del; D.created = true; U.view = null; U.fitted = ''; commit(); setSnap('half');
}
/* ---------- roteiro em texto (para colar numa IA) ---------- */
function tripText(o = {}) {
  const ds = days(), L = [], cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  if (o.ask) L.push('Este é o roteiro da minha viagem pelo estado do Rio de Janeiro. Use-o como base para responder minhas perguntas e me dar sugestões: o que encaixar em cada dia, onde comer perto dos pontos, se a ordem faz sentido e quanto tempo levo entre um lugar e outro.', '');
  L.push(`ROTEIRO: ${D.trip.name}`);
  const d0 = ds.find(d => d.date)?.date, d1 = [...ds].reverse().find(d => d.date)?.date;
  if (d0) L.push(`Período: ${fmtDay(d0, { day: 'numeric', month: 'long' })} a ${fmtDay(d1, { day: 'numeric', month: 'long', year: 'numeric' })} (${ds.length} ${ds.length === 1 ? 'dia' : 'dias'})`);
  L.push(`Viajantes: ${people().join(' e ')} · Deslocamento preferido: ${({ car: 'carro/Uber', bike: 'bicicleta (Bike Itaú)', foot: 'a pé' })[modeOf()]}`);
  const ss = stays().filter(hasLL);
  if (ss.length) L.push('Hospedagem: ' + ss.map(h => `${h.name}${h.addr ? ' (' + h.addr.replace(/ · /g, ', ') + ')' : ''}${h.from || h.to ? ` – de ${h.from ? fmtDay(h.from, { day: 'numeric', month: 'short' }) : 'início'} a ${h.to ? fmtDay(h.to, { day: 'numeric', month: 'short' }) : 'fim'}` : ''}`).join('; '));
  ds.forEach((d, i) => {
    L.push('', `DIA ${i + 1} – ${d.date ? cap(fmtDay(d.date, { weekday: 'long', day: 'numeric', month: 'long' })) : 'sem data'}${d.title ? ' – ' + d.title : ''}`);
    const l = stopsOf(d.id), scx = schedule(d.id);
    if (!l.length) L.push('(nenhum ponto ainda)');
    else if (scx.arrive) L.push(`Chegada na cidade: ${scx.arrive.name}, ~${hm(scx.start)}`);
    else if (scx.leave != null) L.push(`Saída da hospedagem: ~${hm(scx.leave)}`);
    l.forEach((s, j) => {
      L.push(`${j + 1}. ${s.time ? s.time + ' – ' : ''}${s.name} (${CATS[s.cat]?.[0] || 'Outro'}, ~${fmtDur(durOf(s))} no local)${s.tk === 'buy' ? ' [ingresso: falta comprar]' : s.tk === 'ok' ? ' [ingresso comprado]' : ''}${(() => { const h = hoursOf(s); return !h ? '' : h.closed ? ' [fechado neste dia]' : h.close ? ` [aberto ${h.open || '?'}–${h.close}${h.last ? ', última entrada ' + h.last : ''}]` : ''; })()}${o.addr && s.addr ? ' – ' + s.addr.replace(/ · /g, ', ') : ''}`);
      if (o.notes && s.note) L.push(`   Nota: ${s.note}`);
    });
    if (scx.back != null) L.push(`Volta à hospedagem de Uber: chegada ~${hm(scx.back)}`);
  });
  if (o.exp && D.exps.length) { const tot = D.exps.reduce((a, x) => a + num(x.amount), 0); L.push('', `GASTOS ATÉ AGORA: ${brl(tot)}${D.trip.budget ? ' de um orçamento de ' + brl(D.trip.budget) : ''}`); }
  return L.join('\n');
}
const TXT_OPTS = { ask: true, addr: true, notes: true, exp: false };
function shareAI() {
  const o = TXT_OPTS, box = (k, t) => `<label class="check"><input type="checkbox" data-txt="${k}" ${o[k] ? 'checked' : ''}>${t}</label>`;
  modal(`<h2>Roteiro em texto para IA</h2><p class="mut" style="margin:-6px 0 12px">Cole no ChatGPT, Gemini ou Claude e pergunte o que quiser. A IA vai saber os dias e tudo o que você vai fazer em cada um.</p>
  ${box('ask', 'Incluir pedido para a IA usar como base')}${box('addr', 'Incluir endereços')}${box('notes', 'Incluir anotações')}${box('exp', 'Incluir total de gastos')}
  <label class="f">Prévia<textarea id="txtPrev" readonly style="min-height:200px;font-size:13.5px;line-height:1.45">${esc(tripText(o))}</textarea></label>
  <div class="btns fill"><button class="btn line" data-act="txtcopy">${ico('copy')}Copiar</button><button class="btn pri" data-act="txtshare">${ico('share')}Compartilhar</button></div>
  <p class="tiny mut" style="margin:10px 0 0">Em "Compartilhar", escolha direto o app da IA (se aparecer na lista) ou o WhatsApp.</p>`);
}
async function share() {
  modal(`<h2>Enviar roteiro</h2><p class="mut" style="margin:-6px 0 14px">A pessoa abre o link no celular e o roteiro entra no app dela. Mudou alguma coisa? Envie de novo: o app junta as novidades sem apagar nada.</p>
  <label class="check"><input type="checkbox" id="shExp" checked>Incluir os gastos</label>
  <div class="btns fill"><button class="btn line" data-act="copylink">Copiar link</button><button class="btn pri" data-act="sharelink">${ico('share')}Compartilhar</button></div>
  <div class="btns fill" style="margin-top:10px"><button class="btn line sm" data-act="walink">Enviar pelo WhatsApp</button></div>`);
}
async function shareUrl() { return location.origin + location.pathname + '#r=' + await packTrip($('#shExp')?.checked); }
async function checkIncoming() {
  const h = location.hash; if (!h.startsWith('#r=')) return;
  history.replaceState(null, '', location.pathname);
  try {
    const o = await unpackTrip(h.slice(3)); U.incoming = o;
    const n = o.stops.length, e = o.exps ? o.exps.length : 0;
    modal(`<h2>Roteiro recebido</h2><div class="soft" style="margin-bottom:14px"><b style="font:800 18px var(--head)">${esc(o.trip.name)}</b><div class="tiny mut">${o.days.length} dias · ${n} pontos${o.exps ? ' · ' + e + ' gastos' : ''}</div></div>
    ${D.created ? `<p class="tiny mut" style="margin:0 0 14px">Você já tem um roteiro neste aparelho. Juntar mantém tudo e traz as novidades; substituir troca pelo recebido.</p><div class="btns fill"><button class="btn line" data-act="impreplace">Substituir</button><button class="btn pri" data-act="impmerge">Juntar</button></div>` : `<div class="btns fill"><button class="btn pri" data-act="impmerge">Abrir roteiro</button></div>`}`);
  } catch (e) { toast('Este link de roteiro não abriu. Peça para enviar de novo.'); }
}

/* ================= offline ================= */
const lon2t = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z);
const lat2t = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
async function saveOffline() {
  if (D.style === 'sat') { toast('Mude para o mapa Padrão ou Claro para salvar offline'); return; }
  const pts = D.stops.filter(hasLL); if (!pts.length) { toast('Adicione pontos com local primeiro'); return; }
  modal(`<h2>Salvando mapas</h2><p class="mut" id="offTxt" style="margin:-6px 0 6px">Preparando…</p><div class="progress"><i id="offBar"></i></div>`);
  try {
    const style = await (await fetch(STYLE[D.style])).json();
    const src = Object.values(style.sources).find(s => s.type === 'vector' && s.url);
    const tj = await (await fetch(src.url)).json(); const tpl = tj.tiles[0];
    const urls = new Set();
    const groups = days().map(d => stopsOf(d.id).filter(hasLL)).filter(g => g.length);
    for (const g of groups) {
      const lat0 = Math.min(...g.map(s => s.lat)) - .02, lat1 = Math.max(...g.map(s => s.lat)) + .02, ln0 = Math.min(...g.map(s => s.lng)) - .02, ln1 = Math.max(...g.map(s => s.lng)) + .02;
      for (let z = 8; z <= 14; z++) { const x0 = lon2t(ln0, z), x1 = lon2t(ln1, z), y0 = lat2t(lat1, z), y1 = lat2t(lat0, z);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) continue;
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) urls.add(tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y)); }
    }
    for (const s of pts) for (const z of [15, 16]) { const x = lon2t(s.lng, z), y = lat2t(s.lat, z); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) urls.add(tpl.replace('{z}', z).replace('{x}', x + dx).replace('{y}', y + dy)); }
    const list = [...urls].slice(0, 2500), cache = await caches.open('rr-tiles'); let n = 0, fail = 0;
    const work = async () => { while (list.length) { const u = list.pop(); try { if (!(await cache.match(u))) { const r = await fetch(u); if (r.ok) await cache.put(u, r); else fail++; } } catch (e) { fail++; } n++;
      const b = $('#offBar'), t = $('#offTxt'); if (b) b.style.width = (n / urls.size * 100) + '%'; if (t) t.textContent = `${n} de ${Math.min(urls.size, 2500)} partes do mapa`; } };
    await Promise.all([work(), work(), work(), work(), work(), work()]);
    if ($('#offTxt')) { $('#offTxt').textContent = fail ? `Pronto, com ${fail} falhas. Tente de novo com internet melhor.` : 'Pronto! O mapa das regiões do roteiro abre mesmo sem internet.'; $('#mbody').insertAdjacentHTML('beforeend', `<div class="btns fill" style="margin-top:16px"><button class="btn pri" data-act="mclose">Ok</button></div>`); }
  } catch (e) { if ($('#offTxt')) $('#offTxt').textContent = 'Não consegui baixar agora. Verifique a internet e tente de novo.'; }
}

/* ================= localização ================= */
function locate(silent) {
  if (!navigator.geolocation) { toast('Localização indisponível neste aparelho'); return; }
  if (U.pos && !silent) { flyTo(U.pos.lng, U.pos.lat, 15); }
  if (U.watch != null) return;
  $('#bLocate').classList.add('on');
  U.watch = navigator.geolocation.watchPosition(p => {
    const first = !U.pos; U.pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    if (!meMarker) { const el = document.createElement('div'); el.className = 'me'; meMarker = new maplibregl.Marker({ element: el }).setLngLat([U.pos.lng, U.pos.lat]).addTo(map); } else meMarker.setLngLat([U.pos.lng, U.pos.lat]);
    if (first) { if (!silent) flyTo(U.pos.lng, U.pos.lat, 15); U.rpos = U.pos; renderSheet(); }
    else if (hav(U.rpos || U.pos, U.pos) > 0.1 && (U.tab === 'hoje' || U.sel) && !U.place) { U.rpos = U.pos; renderSheet(); }
  }, err => { $('#bLocate').classList.remove('on'); U.watch = null; toast(err.code === 1 ? 'Permita o acesso à localização nas configurações' : 'Não consegui achar sua localização'); }, { enableHighAccuracy: true, maximumAge: 15000 });
}

/* ================= exemplo ================= */
const EX = [['Centro e Pão de Açúcar', [['AquaRio', -22.8935, -43.1924, '09:00', 'turismo', 'Aquário marinho na Gamboa. Compre o ingresso antes pelo site.'], ['Real Gabinete Português de Leitura', -22.9057, -43.1820, '11:45', 'turismo', 'Biblioteca histórica; entrada gratuita.'], ['Confeitaria Colombo', -22.9050, -43.1777, '12:30', 'comida', 'Almoço no Centro.'], ['Escadaria Selarón', -22.9153, -43.1791, '14:30', 'turismo', ''], ['Bondinho do Pão de Açúcar', -22.9550, -43.1650, '16:30', 'mirante', 'Fique até o pôr do sol.'], ['Praia de Copacabana', -22.9711, -43.1822, '20:00', 'praia', 'Jantar no calçadão.']]],
  ['Cristo e Zona Sul', [['Cristo Redentor', -22.9519, -43.2105, '08:00', 'turismo', 'Suba cedo pelo trem do Corcovado: menos fila e luz melhor.'], ['Jardim Botânico', -22.9674, -43.2245, '12:00', 'turismo', ''], ['Praia de Ipanema', -22.9868, -43.2045, '15:00', 'praia', 'Posto 9.'], ['Pedra do Arpoador', -22.9887, -43.1923, '19:00', 'mirante', 'Pôr do sol com aplausos.'], ['Arcos da Lapa', -22.9132, -43.1800, '21:30', 'comida', 'Samba à noite.']]],
  ['Arraial do Cabo', [['Rodoviária Novo Rio', -22.8990, -43.2090, '06:30', 'transp', 'Ônibus para Arraial (cerca de 3h).'], ['Praia do Forno', -22.9692, -42.0108, '10:30', 'praia', 'Trilha curta a partir da Praia dos Anjos.'], ['Prainhas do Pontal do Atalaia', -22.9927, -41.9969, '14:30', 'praia', ''], ['Mirante do Pontal do Atalaia', -22.9940, -41.9925, '17:45', 'mirante', '']]]];
function loadExample() {
  const st = D.style; D = blank(); D.style = st; D.created = true;
  D.trip = touch({ name: 'Rio + Arraial (exemplo)', people: ['Eu', 'Acompanhante'], budget: 2500, mode: 'foot' });
  EX.forEach((d, i) => { const id = 'd' + (i + 1); D.days.push(touch({ id, date: ymd(new Date(2027, 0, 6 + i)), title: d[0] }));
    d[1].forEach(([name, lat, lng, time, cat, note], j) => D.stops.push(touch({ id: uid(), day: id, order: j, name, lat, lng, time, cat, note, ...(/AquaRio|Pão de Açúcar/.test(name) ? { tk: 'buy' } : /Cristo/.test(name) ? { tk: 'ok', tkcode: 'Trem do Corcovado às 08:00' } : {}) }))); });
  D.stays.push(touch({ id: uid(), name: 'Hotel em Copacabana', lat: -22.9672, lng: -43.1789, addr: 'Av. Atlântica · Copacabana · Rio de Janeiro', from: ymd(new Date(2027, 0, 6)), to: ymd(new Date(2027, 0, 7)) }), touch({ id: uid(), name: 'Pousada na Praia dos Anjos', lat: -22.9727, lng: -42.0233, addr: 'Praia dos Anjos · Arraial do Cabo', from: ymd(new Date(2027, 0, 8)), to: '' }));
  [['Ingressos do AquaRio', 'ingresso', 300, 0, 'd1'], ['Almoço na Colombo', 'comida', 140, 1, 'd1'], ['Trem do Corcovado', 'ingresso', 180, 0, 'd2'], ['Ônibus para Arraial', 'transp', 190, 0, 'd3'], ['Hospedagem (3 noites)', 'hotel', 960, 1, '']].forEach(([desc, cat, amount, payer, day], k) => D.exps.push(touch({ id: uid(), desc, cat, amount, payer, split: 'both', day, at: Date.now() + k })));
  U.view = null; U.fitted = ''; commit(); setSnap('half'); toast('Exemplo carregado. Edite à vontade.');
}

/* ================= eventos ================= */
document.addEventListener('click', async e => {
  if (e.target.closest('[data-at=home]')) { D.at = { k: 'home', t: Date.now() }; save(); setTimeout(render, 400); }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  switch (a) {
    case 'tab': U.tab = b.dataset.tab; U.sel = null; U.stay = null; closePlaceSilent(); showResults(null); render(); setSnap(U.tab === 'gastos' || U.tab === 'mais' ? 'full' : U.tab === 'roteiro' ? 'half' : (U.snap === 'full' ? 'half' : U.snap)); $('#sbody').scrollTop = 0; break;
    case 'view': U.view = id; U.sel = null; U.stay = null; U.lastCard = ''; closePlaceSilent(); if (U.tab !== 'hoje' && U.tab !== 'roteiro') U.tab = 'hoje'; render(); if (U.snap === 'full') setSnap('half'); break;
    case 'res': pickResult($('#results')._list[+b.dataset.i]); break;
    case 'stop': openStop(id); break;
    case 'back': U.sel = null; drawMarkers(); renderSheet(); break;
    case 'stay': openStay(id); break;
    case 'closestay': U.stay = null; renderSheet(); break;
    case 'addstay': editStay({ id: uid(), name: '', from: '', to: '' }); break;
    case 'editstay': { const h = stays().find(x => x.id === id); if (h) editStay(h); break; }
    case 'delstay': ask('Excluir esta hospedagem?', null, 'Excluir', () => { remove('stays', id); U.stay = null; commit(); }); break;
    case 'stays': staysList(); break;
    case 'athome': D.at = { k: 'home', t: Date.now() }; commit(); toast('Certo! O próximo trajeto sai da hospedagem.'); break;
    case 'closeplace': closePlace(); break;
    case 'example': loadExample(); break;
    case 'toggle': if (D.done[id]) delete D.done[id]; else { D.done[id] = Date.now(); D.at = null; } commit(); break;
    case 'done': D.done[id] = Date.now(); D.at = null; commit(); toast('Boa! Próxima parada na tela.'); break;
    case 'edit': { const s = D.stops.find(x => x.id === id); if (s) editStop(s); break; }
    case 'addstop': editStop(newStop(id || curDay())); break;
    case 'addplace': { const p = U.place; const s = newStop(curDay(), { name: p.name, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), cat: p.cat || 'outro', addr: p.sub || '' });
      if (b.dataset.other) { editStop(s); } else { upsert('stops', s); closePlaceSilent(); U.sel = s.id; commit(); setSnap('half'); toast(`Adicionado ao Dia ${dayIdx(s.day) + 1}`); } break; }
    case 'up': case 'down': { const s = D.stops.find(x => x.id === id); if (!s) break; const l = stopsOf(s.day), i = l.indexOf(s), j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= l.length) break; if (isArr(l[Math.min(i, j)])) { toast('O local de chegada fica sempre como 1º ponto do dia'); break; }
      l.forEach((x, k) => x.order = k); [l[i].order, l[j].order] = [j, i]; touch(l[i]); touch(l[j]); commit(); break; }
    case 'mode': if (D.trip.mode !== b.dataset.m) { D.trip.mode = b.dataset.m; touch(D.trip); commit(); toast(b.dataset.m === 'car' ? `Carro/Uber: tempos com trânsito + ${carWait()} min de espera` : b.dataset.m === 'bike' ? 'Bike: tempo pedalando + caminhada até as estações' : 'Trajetos a pé'); if (b.dataset.m === 'bike' && !BK.st.length) loadBikes(true); } break;
    case 'pick': startPick(); break;
    case 'acpick': { const l = b.closest('.ac')?._list; if (l && l[+b.dataset.i]) pickAny(b.dataset.k || 'stop', l[+b.dataset.i]); break; }
    case 'pickcancel': endPick(); editStop(draft); break;
    case 'pickok': { const r = map.getContainer().getBoundingClientRect(), pin = $('#pickpin').getBoundingClientRect(); const c = map.unproject([pin.left + pin.width / 2 - r.left, pin.bottom - r.top]);
      draft.lat = +c.lat.toFixed(6); draft.lng = +c.lng.toFixed(6); draft.addr = ''; endPick(); editStop(draft);
      const rv = await reverse(draft.lat, draft.lng); if (rv.sub) draft.addr = rv.sub; if (!draft.name && rv.name && rv.name !== 'Local marcado') draft.name = rv.name; if ($('#fStop')) { readStopKeep(); editStop(draft); } break; }
    case 'delstop': ask('Excluir este ponto?', null, 'Excluir', () => { remove('stops', id); delete D.done[id]; U.sel = null; commit(); }); break;
    case 'addexp': editExp({ id: uid(), day: id || (U.tab === 'hoje' ? curDay() : ''), payer: 0, split: 'both', cat: 'comida' }); break;
    case 'editexp': { const x = D.exps.find(y => y.id === id); if (x) editExp(x); break; }
    case 'delexp': ask('Excluir este gasto?', null, 'Excluir', () => { remove('exps', id); commit(); }); break;
    case 'editday': editDay(id); break;
    case 'addday': { const ds = days(), last = ds[ds.length - 1]; const nd = last && pdate(last.date) ? pdate(last.date) : new Date(); if (last && pdate(last.date)) nd.setDate(nd.getDate() + 1);
      const d = { id: 'd' + uid(), date: ymd(nd), title: '' }; upsert('days', d); U.view = d.id; commit(); toast(`Dia ${dayIdx(d.id) + 1} criado`); break; }
    case 'delday': ask('Excluir este dia?', 'Os pontos deste dia também serão excluídos.', 'Excluir dia', () => { stopsOf(id).forEach(s => remove('stops', s.id)); remove('days', id); U.view = null; commit(); }); break;
    case 'trip': editTrip(); break;
    case 'layers': $('#layers').hidden = false; renderLayers(); break;
    case 'style': setStyle(id); $('#layers').hidden = true; render(); if (U.tab === 'mais' && U.snap === 'full') setSnap('half'); toast('Mapa: ' + STYLE_NAMES[id]); break;
    case 'share': share(); break;
    case 'tickets': ticketsModal(); break;
    case 'ohuse': { readStopKeep(); const c = OH[ohKey(draft)], r = c && parseOH(c.oh, weekdayOf(draft.day)); if (r && !r.closed) { draft.open = r.open; draft.close = r.close; } editStop(draft); break; }
    case 'bike': openBike(id); break;
    case 'legm': { const st = D.stops.find(x => x.id === id); if (st) { const m = b.dataset.m; st.legm = m && st.legm !== m ? m : undefined; touch(st); commit(); toast(st.legm ? `Trecho fixado: ${({ foot: 'a pé', bike: 'de bicicleta', car: 'de carro/Uber' })[st.legm]}` : 'Trecho voltou ao automático (segue o botão do mapa)'); if (st.legm === 'bike' && !BK.st.length) loadBikes(true); } break; }
    case 'live': locate(true); toast('Procurando sua localização…'); break;
    case 'wkhide': { const s = D.stops.find(x => x.id === id); if (s) { WK[wkKey(s)] = { hide: true, at: Date.now() }; saveWK(); renderSheet(); toast('Foto e resumo ocultados'); } break; }
    case 'tkok': case 'tkbuy': case 'tkno': { const s = D.stops.find(x => x.id === id); if (s) { s.tk = a === 'tkok' ? 'ok' : a === 'tkbuy' ? 'buy' : 'no'; touch(s); commit(); if (!$('#modal').hidden && a === 'tkok') ticketsModal(); toast(a === 'tkok' ? 'Ingresso marcado como comprado' : a === 'tkbuy' ? 'Adicionado aos ingressos para comprar' : 'Ok, sem ingresso'); } break; }
    case 'txtai': shareAI(); break;
    case 'txtcopy': { const t = tripText(TXT_OPTS); try { await navigator.clipboard.writeText(t); toast('Roteiro copiado! Cole na conversa com a IA.'); } catch (err) { const ta = $('#txtPrev'); if (ta) { ta.removeAttribute('readonly'); ta.focus(); ta.select(); } toast('Selecione o texto e copie'); } break; }
    case 'txtshare': { const t = tripText(TXT_OPTS); if (navigator.share) { try { await navigator.share({ title: 'Roteiro: ' + D.trip.name, text: t }); } catch (err) { } } else { try { await navigator.clipboard.writeText(t); toast('Roteiro copiado! Cole na conversa com a IA.'); } catch (err) { toast('Use o botão Copiar'); } } break; }
    case 'sharelink': { const url = await shareUrl(); if (navigator.share) { try { await navigator.share({ title: D.trip.name, text: `Roteiro: ${D.trip.name}`, url }); mclose(); } catch (err) { } } else { try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch (err) { toast('Não consegui copiar'); } } break; }
    case 'copylink': { const url = await shareUrl(); try { await navigator.clipboard.writeText(url); toast('Link copiado. Cole no WhatsApp.'); } catch (err) { $('#mbody').insertAdjacentHTML('beforeend', `<label class="f" style="margin-top:12px">Copie o link<textarea readonly>${esc(url)}</textarea></label>`); } break; }
    case 'walink': { const url = await shareUrl(); location.href = 'https://wa.me/?text=' + encodeURIComponent(`Roteiro da nossa viagem (${D.trip.name}): ${url}`); break; }
    case 'impmerge': if (U.incoming) { mergeIn(U.incoming, false); U.incoming = null; mclose(); toast('Roteiro atualizado'); } break;
    case 'impreplace': if (U.incoming) { mergeIn(U.incoming, true); U.incoming = null; mclose(); toast('Roteiro substituído'); } break;
    case 'install':
      if (standalone()) { toast('O app já está instalado'); break; }
      if (U.deferred) { U.deferred.prompt(); const r = await U.deferred.userChoice; U.deferred = null; if (r.outcome === 'accepted') toast('Instalando…'); break; }
      modal(`<h2>Instalar no celular</h2>${isIOS ? `<ol style="margin:0 0 16px;padding-left:20px;line-height:1.9"><li>Abra este endereço no <b>Safari</b></li><li>Toque em <b>Compartilhar</b> (quadrado com seta para cima)</li><li>Escolha <b>Adicionar à Tela de Início</b></li><li>Toque em <b>Adicionar</b></li></ol>` : `<ol style="margin:0 0 16px;padding-left:20px;line-height:1.9"><li>Abra este endereço no <b>Chrome</b></li><li>Toque no menu <b>⋮</b> no canto superior</li><li>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b></li></ol>`}<p class="tiny mut" style="margin:0 0 14px">Depois é só abrir pelo ícone “Roteiro Rio”. Funciona em tela cheia e sem internet para o que já foi aberto.</p><div class="btns fill"><button class="btn pri" data-act="mclose">Entendi</button></div>`); break;
    case 'offline': saveOffline(); break;
    case 'export': { const blob = new Blob([JSON.stringify({ ...D, done: undefined }, null, 1)], { type: 'application/json' }); const aEl = document.createElement('a'); aEl.href = URL.createObjectURL(blob); aEl.download = `roteiro-${ymd(new Date())}.json`; document.body.appendChild(aEl); aEl.click(); aEl.remove(); setTimeout(() => URL.revokeObjectURL(aEl.href), 4000); break; }
    case 'wipe': ask('Apagar a viagem deste aparelho?', 'Dias, pontos e gastos serão removidos daqui. Se quiser, baixe uma cópia antes.', 'Apagar', () => { const st = D.style; D = blank(); D.style = st; U.view = null; U.sel = null; U.fitted = ''; U.tab = 'hoje'; commit(); }); break;
    case 'ride99': {
      const name = b.dataset.name || ''; let addr = (b.dataset.addr || '').replace(/ · /g, ', ');
      if (!addr && b.dataset.lat) { const r = await Promise.race([reverse(+b.dataset.lat, +b.dataset.lng), new Promise(ok => setTimeout(() => ok({}), 2500))]); if (r.sub && !/^-?\d/.test(r.sub)) addr = r.sub.replace(/ · /g, ', '); }
      const dest = addr && !addr.toLowerCase().includes(name.toLowerCase()) ? `${name}, ${addr}` : (addr || name + ', Rio de Janeiro');
      try { await navigator.clipboard.writeText(dest); toast('Destino copiado! Na 99, cole em “Para onde vamos?”'); } catch (err) { toast('Na 99, digite: ' + dest); }
      if (b.dataset.home) { D.at = { k: 'home', t: Date.now() }; save(); }
      const isAndroid = /android/i.test(navigator.userAgent);
      setTimeout(() => { location.href = isAndroid ? `intent://#Intent;scheme=taxis99;package=com.taxis99;S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=com.taxis99')};end` : 'https://apps.apple.com/br/app/id553663691'; }, 900);
      break; }
    case 'confirm': { const cb = confirmCb; confirmCb = null; mclose(); if (cb) cb(); break; }
    case 'mclose': mclose(); break;
  }
});
function readStopKeep() { const f = $('#fStop'); if (!f) return; readExtra(f); const nm = f.sname.value.trim(); if (nm) draft.name = nm; draft._pos = +f.pos.value || 0; draft.day = f.day.value; draft.time = f.time.value; draft.cat = f.arr && f.arr.checked ? 'chegada' : f.cat.value; draft.note = f.note.value.trim(); }
function openStop(id) { const s = D.stops.find(x => x.id === id); if (!s) return; queueOH([s], true); queueWiki([s], true); closePlaceSilent(); U.stay = null; U.sel = id; if (U.view !== 'all' && s.day !== curDay()) U.view = s.day; render(); if (U.snap === 'full') setSnap('half'); else if (U.snap === 'peek') setSnap('half'); if (hasLL(s)) flyTo(s.lng, s.lat, 14); }
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, fid = f.getAttribute('id');
  if (fid === 'fNew') { const n = Math.max(1, Math.min(30, +f.n.value || 1)), s0 = pdate(f.start.value) || new Date(); const st = D.style; D = blank(); D.style = st; D.created = true;
    D.trip = touch({ name: f.tname.value.trim() || 'Minha viagem', people: [f.p0.value.trim() || 'Eu', f.p1.value.trim() || 'Acompanhante'], budget: 0, mode: 'foot' });
    for (let i = 0; i < n; i++) { const d = new Date(s0); d.setDate(d.getDate() + i); D.days.push(touch({ id: 'd' + uid() + i, date: ymd(d), title: '' })); }
    if (U.newStay) { const x = U.newStay; D.stays.push(touch({ id: uid(), name: x.name, lat: +x.lat.toFixed(6), lng: +x.lng.toFixed(6), addr: x.sub || '', from: '', to: '' })); U.newStay = null; }
    U.view = null; commit(); setSnap('half'); toast('Viagem criada! Busque um lugar para começar.'); return; }
  if (fid === 'fStop') { readStop(); if (!draft.name) { toast('Dê um nome ao ponto'); return; }
    const s = { ...draft }, pos = s._pos; delete s._auto; delete s._pos; if (!hasLL(s)) { delete s.lat; delete s.lng; }
    if (s.tkurl && !safeUrl(s.tkurl)) { if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(s.tkurl)) s.tkurl = 'https://' + s.tkurl; if (!safeUrl(s.tkurl)) { toast('O link do ingresso precisa começar com https://'); return; } }
    for (const k of ['open', 'close', 'last']) if (!s[k]) delete s[k]; if (!s.offd || !s.offd.length) delete s.offd;
    if (!s.dur) delete s.dur; if (!s.tk) { delete s.tk; delete s.tkurl; delete s.tkcode; } else if (s.tk === 'no') { delete s.tkurl; delete s.tkcode; }
    let others = stopsOf(s.day).filter(x => x.id !== s.id), at = Math.max(1, Math.min(others.length + 1, pos || others.length + 1));
    if (isArr(s)) { at = 1; const old = others.filter(isArr); old.forEach(x => { x.cat = 'transp'; touch(x); }); if (old.length) toast('Só um local de chegada por dia: o anterior virou Transporte'); }
    others.splice(at - 1, 0, s); others.forEach((x, k) => { if (x === s) s.order = k; else if (x.order !== k) { x.order = k; touch(x); } });
    upsert('stops', s); mclose(); commit(); toast(isArr(s) ? 'Local de chegada salvo: o dia começa aqui' : hasLL(s) ? 'Ponto salvo' : 'Ponto salvo. Falta escolher o local no mapa.'); return; }
  if (fid === 'fExp') { const amount = money(f.amount.value); if (!(amount > 0)) { toast('Informe um valor'); return; } const old = D.exps.find(y => y.id === f.xid.value);
    upsert('exps', { id: f.xid.value, desc: f.desc.value.trim(), amount, cat: f.cat.value, payer: +f.payer.value, split: f.split.value, day: f.day.value, at: old?.at || Date.now() }); mclose(); commit(); toast('Gasto salvo'); return; }
  if (fid === 'fStay') { readStayKeep(); if (!hasLL(draftStay)) { toast('Busque o endereço da hospedagem'); return; } if (!draftStay.name) { toast('Dê um nome'); return; }
    const h = { ...draftStay }; delete h._auto; upsert('stays', h); mclose(); commit(); toast('Hospedagem salva: aparece em todos os dias'); return; }
  if (fid === 'fDay') { const d = dayOf(f.xid.value); if (d) { d.title = f.title.value.trim(); d.date = f.date.value; d.ret = f.ret.checked; touch(d); } mclose(); commit(); return; }
  if (fid === 'fTrip') { D.trip = touch({ ...D.trip, name: f.tname.value.trim() || D.trip.name, people: [f.p0.value.trim() || 'Eu', f.p1.value.trim() || 'Acompanhante'], budget: money(f.budget.value), wait: +f.wait.value, traffic: TRAFFIC[f.traffic.value] ? f.traffic.value : 'normal' }); mclose(); commit(); return; }
});
document.addEventListener('change', async e => {
  if (e.target.dataset && e.target.dataset.txt) { TXT_OPTS[e.target.dataset.txt] = e.target.checked; const p = $('#txtPrev'); if (p) p.value = tripText(TXT_OPTS); return; }
  if (e.target.name === 'day' && e.target.closest('#fStop')) { readStopKeep(); draft._pos = 0; editStop(draft); return; }
  if (e.target.name === 'tk' && e.target.closest('#fStop')) { readStopKeep(); editStop(draft); return; }
  if (e.target.id !== 'importFile' || !e.target.files[0]) return;
  try { const o = sanitize(JSON.parse(await e.target.files[0].text())); U.incoming = o;
    modal(`<h2>Restaurar cópia</h2><p class="mut" style="margin:-6px 0 14px">${esc(o.trip.name)} · ${o.days.length} dias · ${o.stops.length} pontos</p><div class="btns fill">${D.created ? '<button class="btn line" data-act="impmerge">Juntar</button>' : ''}<button class="btn pri" data-act="impreplace">Restaurar</button></div>`);
  } catch (err) { toast('Arquivo inválido'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#modal').hidden) mclose(); else if (!$('#results').hidden) showResults(null); else if (!$('#layers').hidden) $('#layers').hidden = true; } });
$('#bLayers').addEventListener('click', () => { const L = $('#layers'); L.hidden = !L.hidden; renderLayers(); });
$('#bBike').addEventListener('click', toggleBikes);
$('#bFit').addEventListener('click', () => { closePlaceSilent(); fitView(); });
$('#bLocate').addEventListener('click', () => locate());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); U.deferred = e; });
addEventListener('online', () => { drawRoutes(); ensureWx(); });

// limpa dados do assistente de IA (removido)
try { ['rr-gemini-key', 'rr-gemini-model', 'rr-gemini-lite', 'rr-gemini-ok', 'rr-chat'].forEach(k => localStorage.removeItem(k)); } catch (e) { }

/* ================= início ================= */
initMap();
requestAnimationFrame(() => { setSnap(D.created ? 'half' : 'full'); render(); checkIncoming(); });
// localização já permitida antes: liga sozinha (sem mexer no mapa) para calcular a chegada ao vivo
try { if (navigator.permissions && navigator.geolocation) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted' && D.created) locate(true); }).catch(() => { }); } catch (e) { }
// a cada minuto, atualiza a tela Hoje (horário de chegada muda com o relógio)
bikeFab(); if (BK.on) { loadBikes(true); bikeTimer = setInterval(() => { if (!document.hidden) loadBikes(); }, 120000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && BK.on) loadBikes(); });
setInterval(() => { if (!document.hidden && D.created && (U.tab === 'hoje' || U.sel) && !U.place && $('#modal').hidden) renderSheet(); }, 60000);
addEventListener('online', () => { if (D.created) queueWiki(visibleDays().flatMap(id => stopsOf(id))); });
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadSW = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !reloaded && $('#modal').hidden) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => { });
}
})();
