'use strict';
/* Guia — assistente de viagem com IA (Gemini, plano gratuito do Google AI Studio).
   A chave fica só neste aparelho (localStorage) e nunca vai para o link de compartilhar nem para o backup. */
window.RRAI = (api) => {
  const { $, esc, ico, days, dayIdx, stopsOf, stays, stayFor, people, modeOf, brl, num, fmtDay, TODAY, CATS, ECATS, hasLL, hav, search, inRJ, curDay, U, toast } = api;
  const Dg = () => api.getD();
  const KEY = 'rr-gemini-key', MODEL = 'rr-gemini-model', LITE = 'rr-gemini-lite', OK = 'rr-gemini-ok', CHAT = 'rr-chat';
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const set = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { } };
  let chat = (() => { try { return JSON.parse(localStorage.getItem(CHAT) || '[]'); } catch (e) { return []; } })();
  const saveChat = () => { try { localStorage.setItem(CHAT, JSON.stringify(chat.slice(-40))); } catch (e) { } };
  let busy = false, draft = '';

  /* ---------- modelo ---------- */
  async function listModels(key) {
    const r = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
    if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error(j.error?.message || 'erro'); e.status = r.status; throw e; }
    const j = await r.json();
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
  }
  const ver = n => { const m = n.match(/(\d+(?:\.\d+)?)/); return m ? +m[1] : 0; };
  function best(names, lite) {
    const bad = /image|tts|live|audio|embed|vision|learnlm|gemma|robotics|computer|native/;
    const alias = lite ? 'gemini-flash-lite-latest' : 'gemini-flash-latest';
    if (names.includes(alias)) return alias;
    const c = names.filter(n => /flash/.test(n) && !bad.test(n) && (lite ? /lite/.test(n) : !/lite/.test(n)));
    c.sort((a, b) => (ver(b) - ver(a)) || (/preview|exp/.test(a) - /preview|exp/.test(b)));
    return c[0] || '';
  }

  /* ---------- contexto do roteiro ---------- */
  function context() {
    const L = [], ds = days(), t = Dg().trip, cd = curDay();
    L.push(`Viagem: ${t.name}. Pessoas: ${people().join(' e ')}. Orçamento total: ${t.budget ? brl(t.budget) : 'não definido'}. Deslocamento preferido: ${modeOf() === 'car' ? 'carro' : 'a pé'}.`);
    L.push(`Hoje é ${fmtDay(TODAY, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. Dia aberto no app: ${cd ? 'Dia ' + (dayIdx(cd) + 1) : 'nenhum'}.`);
    if (U.pos) L.push(`Localização atual do usuário: ${U.pos.lat.toFixed(5)}, ${U.pos.lng.toFixed(5)}.`);
    const ss = stays().filter(hasLL);
    if (ss.length) L.push('Hospedagem: ' + ss.map(h => `${h.name} (${h.lat.toFixed(5)}, ${h.lng.toFixed(5)})${h.addr ? ' – ' + h.addr : ''}${h.from || h.to ? ` [de ${h.from || 'início'} até ${h.to || 'fim'}]` : ' [toda a viagem]'}`).join('; '));
    ds.forEach((d, i) => {
      L.push(`\nDia ${i + 1} – ${d.date ? fmtDay(d.date, { weekday: 'long', day: 'numeric', month: 'long' }) : 'sem data'}${d.title ? ' – ' + d.title : ''}:`);
      const l = stopsOf(d.id); if (!l.length) L.push('  (sem pontos)');
      l.forEach((s, j) => L.push(`  ${j + 1}. ${s.time || 'sem horário'} – ${s.name} [${CATS[s.cat]?.[0] || 'Outro'}]${hasLL(s) ? ` (${s.lat.toFixed(5)}, ${s.lng.toFixed(5)})` : ' (sem local)'}${s.addr ? ' – ' + s.addr : ''}${s.note ? ' – nota: ' + s.note : ''}${Dg().done[s.id] ? ' – JÁ VISITADO' : ''}`));
    });
    const tot = Dg().exps.reduce((a, x) => a + num(x.amount), 0);
    if (Dg().exps.length) { const bc = {}; Dg().exps.forEach(x => bc[x.cat] = (bc[x.cat] || 0) + num(x.amount));
      L.push(`\nGastos: total ${brl(tot)}. Por categoria: ${Object.entries(bc).map(([k, v]) => (ECATS[k] || ECATS.outro)[0] + ' ' + brl(v)).join(', ')}.`); }
    return L.join('\n');
  }
  const SYSTEM = () => `Você é o Guia, o assistente de viagem dentro do app Roteiro Rio. Fale sempre em português do Brasil, com tom amigável e direto.
As respostas são lidas no celular: seja breve (até umas 8 linhas, ou uma lista curta). Use **negrito** só para nomes de lugares.
Você conhece bem a cidade e o estado do Rio de Janeiro: bairros, praias, trilhas, museus, restaurantes, transporte, segurança e clima.
O roteiro abaixo é a verdade sobre os planos do usuário. Use as coordenadas para estimar distâncias e tempos (a pé ~4,5 km/h; carro na cidade ~25 km/h).
Quando sugerir lugares concretos para visitar, comer ou passear, SEMPRE chame a função sugerir_pontos com esses lugares (até 5), para o usuário adicioná-los ao roteiro com um toque; no texto, explique em poucas palavras por que cada um vale a pena.
Não invente endereços nem horários. Quando falar de preço, horário de funcionamento ou ingressos, avise que pode ter mudado e sugira conferir.
Se pedirem para mudar a ordem do roteiro, explique a nova ordem sugerida; o usuário ajusta no app (campo Ordem).

ROTEIRO ATUAL:
${context()}`;
  const TOOLS = [{ functionDeclarations: [{
    name: 'sugerir_pontos',
    description: 'Mostra cartões com lugares sugeridos que o usuário pode adicionar ao roteiro com um toque.',
    parameters: { type: 'OBJECT', properties: { pontos: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      nome: { type: 'STRING', description: 'Nome do lugar como aparece no mapa' },
      local: { type: 'STRING', description: 'Bairro e cidade no estado do RJ, ex.: Botafogo, Rio de Janeiro' },
      tipo: { type: 'STRING', enum: ['turismo', 'praia', 'mirante', 'comida', 'hotel', 'transp', 'compras', 'outro'] },
      dia: { type: 'INTEGER', description: 'Número do dia do roteiro em que se encaixa (1, 2, 3...)' },
      horario: { type: 'STRING', description: 'Horário sugerido HH:MM' },
      motivo: { type: 'STRING', description: 'Uma frase curta do porquê' },
      lat: { type: 'NUMBER' }, lng: { type: 'NUMBER' } }, required: ['nome', 'local', 'tipo', 'motivo'] } } }, required: ['pontos'] }
  }] }];

  /* ---------- chamada ao Gemini ---------- */
  async function ask(model, key, withSearch) {
    const contents = chat.filter(m => !m.err).slice(-16).map(m => ({ role: m.r === 'u' ? 'user' : 'model', parts: [{ text: m.r === 'u' ? m.t : (m.t || '') + (m.s && m.s.length ? `\n[Sugeri nos cartões: ${m.s.map(x => x.nome).join(', ')}]` : '') || '…' }] }));
    while (contents.length && contents[0].role === 'model') contents.shift();
    let body;
    if (/gemma/.test(model)) { // Gemma não aceita instruções de sistema nem funções: vai tudo no texto
      const c = contents.slice(); if (c[0] && c[0].role === 'user') c[0] = { role: 'user', parts: [{ text: SYSTEM() + '\n\n(Não use cartões; liste os lugares no texto.)\n\n---\n' + c[0].parts[0].text }] };
      body = { contents: c, generationConfig: { temperature: 0.7, maxOutputTokens: 2048 } };
    } else body = { systemInstruction: { parts: [{ text: SYSTEM() }] }, contents, tools: withSearch ? [...TOOLS, { googleSearch: {} }] : TOOLS, generationConfig: { temperature: 0.7, maxOutputTokens: 2048 } };
    const r = await fetch(`${BASE}/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error?.message || 'erro'); e.status = r.status; e.reason = j.error?.status; throw e; }
    const parts = j.candidates?.[0]?.content?.parts || [];
    let text = parts.filter(p => p.text && !p.thought).map(p => p.text).join('\n').trim();
    const sug = [];
    for (const p of parts) if (p.functionCall && p.functionCall.name === 'sugerir_pontos') for (const x of (p.functionCall.args?.pontos || []).slice(0, 6)) sug.push({ nome: String(x.nome || '').slice(0, 80), local: String(x.local || '').slice(0, 80), tipo: CATS[x.tipo] ? x.tipo : 'outro', dia: Number.isInteger(x.dia) ? x.dia : null, horario: /^\d{1,2}:\d\d$/.test(x.horario || '') ? x.horario.padStart(5, '0') : '', motivo: String(x.motivo || '').slice(0, 200), lat: +x.lat || null, lng: +x.lng || null });
    if (!text && !sug.length) { const fr = j.candidates?.[0]?.finishReason; text = fr === 'SAFETY' ? 'Não consigo responder a isso. Tente perguntar de outro jeito.' : 'Não consegui gerar uma resposta. Tente de novo.'; }
    if (!text && sug.length) text = 'Separei algumas sugestões. Toque em **Adicionar** para colocar no roteiro:';
    return { text, sug };
  }
  // tenta combinações até achar uma liberada no plano gratuito (modelo × busca no Google) e lembra a que funcionou
  let modelsCache = null;
  const models = async key => modelsCache || (modelsCache = await listModels(key));
  async function plan(key) {
    const out = [], add = (m, s) => { if (m && !out.some(x => x[0] === m && x[1] === s)) out.push([m, s]); };
    try { const ok = JSON.parse(get(OK) || 'null'); if (ok && ok.m) add(ok.m, !!ok.s); } catch (e) { }
    const m0 = get(MODEL) || 'gemini-flash-latest', l0 = get(LITE) || 'gemini-flash-lite-latest';
    add(m0, false); add(l0, false); add(m0, true);
    try { const ms = await models(key); const bad = /image|tts|live|audio|embed|vision|learnlm|robotics|computer|native|pro/;
      ms.filter(n => /flash/.test(n) && !bad.test(n)).sort((x, y) => (/lite/.test(x) - /lite/.test(y)) || (ver(y) - ver(x)) || (/preview|exp/.test(x) - /preview|exp/.test(y))).forEach(n => add(n, false));
      ms.filter(n => /gemma/.test(n) && !/embed|nano/.test(n)).sort((x, y) => ver(y) - ver(x)).slice(0, 2).forEach(n => add(n, false));
    } catch (e) { }
    return out.slice(0, 9);
  }
  async function send(q) {
    const key = get(KEY); if (!key || busy || !q.trim()) return;
    chat.push({ r: 'u', t: q.trim().slice(0, 1500), ts: Date.now() }); draft = ''; busy = true; saveChat(); api.renderSheet(); bottom();
    let res = null, last = null;
    for (const [m, s] of await plan(key)) {
      try { res = await ask(m, key, s && !/gemma/.test(m)); set(OK, JSON.stringify({ m, s })); break; }
      catch (e) { last = e; if (e.status === 401 || e.status === 403 || (e.status === 400 && /api key|API_KEY|credential/i.test(e.message))) break; }
    }
    if (res) chat.push({ r: 'm', t: res.text, s: res.sug, ts: Date.now() });
    else {
      const e = last || {};
      const msg = e.status === 401 || e.status === 403 || (e.status === 400 && /key|credential/i.test(e.message || '')) ? 'A chave não foi aceita pelo Gemini. Crie uma nova chave no Google AI Studio e cole em Guia.' : e.status === 429 ? 'O Gemini recusou por limite do plano gratuito em todos os modelos. Espere alguns minutos e tente de novo.' : (!navigator.onLine ? 'Sem internet no momento. O Guia precisa de conexão.' : 'Não consegui falar com o Gemini agora. Tente de novo.');
      chat.push({ r: 'm', t: msg, err: 1, det: e.message ? `${e.status || ''} ${String(e.message).slice(0, 220)}` : '', ts: Date.now() });
    }
    busy = false; saveChat(); api.renderSheet(); bottom();
  }
  const bottom = () => requestAnimationFrame(() => { const b = $('#sbody'); if (b) b.scrollTop = b.scrollHeight; });

  /* ---------- texto com formatação simples ---------- */
  function md(t) {
    const out = []; let list = null;
    for (const raw of String(t || '').split('\n')) {
      const line = raw.trim(); let h = esc(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>');
      const li = line.match(/^([-*•]|\d+[.)])\s+/);
      if (li) { h = h.replace(/^([-*•]|\d+[.)])\s+/, ''); if (!list) { list = /^\d/.test(li[1]) ? 'ol' : 'ul'; out.push(`<${list}>`); } out.push(`<li>${h}</li>`); continue; }
      if (list) { out.push(`</${list}>`); list = null; }
      if (/^#{1,4}\s/.test(line)) out.push(`<p><b>${h.replace(/^#{1,4}\s/, '')}</b></p>`); else if (line) out.push(`<p>${h}</p>`);
    }
    if (list) out.push(`</${list}>`);
    return out.join('');
  }

  /* ---------- tela ---------- */
  const QUICK = ['O que fazer hoje à noite perto da hospedagem?', 'Onde almoçar perto do próximo ponto?', 'A ordem do meu dia faz sentido?', 'Sugira passeios para um dia de chuva', 'Quanto já gastamos e quanto falta?'];
  function setup() {
    return `<div class="shead"><div><div class="eyebrow">Assistente com IA · grátis</div><h2>Guia</h2></div></div>
    <div class="aihero"><span class="aiico">${ico('spark')}</span><p>O Guia conhece seu roteiro e responde perguntas, dá dicas e sugere lugares que você adiciona com um toque. Funciona com o <b>Gemini</b>, no plano gratuito do Google.</p></div>
    <div class="soft" style="margin-bottom:14px"><b>Para ativar (uma vez só):</b>
      <ol class="steps"><li>Abra o <a class="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> e entre com sua conta Google.</li><li>Toque em <b>Criar chave de API</b> (Create API key) e confirme.</li><li>Toque no ícone de copiar ao lado da <b>Chave de API</b> (começa com <b>AQ.</b> ou <b>AIza</b>) e cole abaixo.</li></ol>
      <p class="tiny mut" style="margin:6px 0 0">Não cadastre cartão nem ative faturamento: assim nunca há cobrança.</p></div>
    <form id="fKey"><label class="f">Chave do Gemini<input name="gkey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AQ.Ab... ou AIza..." required></label>
    <div class="btns fill"><button class="btn pri">${ico('check')}Ativar o Guia</button></div></form>
    <p class="tiny mut" style="margin:12px 2px 0">A chave fica salva só neste celular. Ela não vai junto no link do roteiro nem na cópia de segurança.</p>`;
  }
  function sugCard(s, mi, i) {
    const d = s.dia && days()[s.dia - 1] ? s.dia : null, added = s.added && Dg().stops.some(x => x.id === s.added);
    return `<div class="aisug"><span class="ri">${ico(CATS[s.tipo]?.[1] || 'pin', 'sm')}</span><div class="t"><b>${esc(s.nome)}</b><small>${esc(s.local)}${d ? ' · Dia ' + d : ''}${s.horario ? ' · ' + esc(s.horario) : ''}</small>${s.motivo ? `<p>${esc(s.motivo)}</p>` : ''}
      <div class="btns">${added ? `<span class="btn sm tonal" style="pointer-events:none">${ico('check', 'sm')}No roteiro</span>` : `<button class="btn pri sm" data-act="aiadd" data-m="${mi}" data-i="${i}">${ico('plus', 'sm')}Adicionar${d ? ' ao Dia ' + d : ''}</button>`}<button class="btn line sm" data-act="aimap" data-m="${mi}" data-i="${i}">${ico('map', 'sm')}Ver no mapa</button></div></div></div>`;
  }
  function render() {
    if (!get(KEY)) return setup();
    let h = `<div class="shead"><div><div class="eyebrow">IA do Gemini · conhece seu roteiro</div><h2>Guia</h2></div>${chat.length ? `<button class="btn line sm" style="margin-left:auto" data-act="ainew">Nova conversa</button>` : ''}</div><div class="aichat">`;
    if (!chat.length) h += `<div class="aihero"><span class="aiico">${ico('spark')}</span><p>Oi! Pergunte qualquer coisa sobre a viagem: o que fazer, onde comer, se a ordem do dia faz sentido, quanto já gastaram…</p></div><div class="aiquick">${QUICK.map(q => `<button class="chip" data-act="aiq" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
    chat.forEach((m, mi) => {
      if (m.r === 'u') h += `<div class="msg u">${esc(m.t)}</div>`;
      else h += `<div class="msg m${m.err ? ' err' : ''}">${md(m.t)}${m.det ? `<small class="det">Detalhe técnico: ${esc(m.det)}</small>` : ''}${(m.s || []).map((s, i) => sugCard(s, mi, i)).join('')}</div>`;
    });
    if (busy) h += `<div class="msg m typing"><i></i><i></i><i></i></div>`;
    else if (chat.length && chat[chat.length - 1].err) h += `<button class="btn line sm" style="align-self:flex-start" data-act="airetry">Tentar de novo</button>`;
    h += `</div><form id="fChat" class="aiin"><textarea name="q" rows="1" placeholder="Pergunte ao Guia…" enterkeyhint="send" aria-label="Mensagem para o Guia">${esc(draft)}</textarea><button class="btn pri ic" ${busy ? 'disabled' : ''} aria-label="Enviar">${ico('send')}</button></form>
    <p class="tiny mut" style="text-align:center;margin:8px 0 0">O Guia pode errar horários e preços. Confira antes de ir.</p>`;
    return h;
  }
  async function geo(s) {
    try { const l = await search(`${s.nome}, ${s.local}`, 'ai');
      if (l.length) { if (s.lat && s.lng) { const n = l.filter(x => hav(x, s) < 6).sort((a, b) => hav(a, s) - hav(b, s))[0]; if (n) return n; } return l[0]; } } catch (e) { }
    return s.lat && s.lng && inRJ(s.lat, s.lng) ? { name: s.nome, lat: s.lat, lng: s.lng, sub: s.local, cat: s.tipo } : null;
  }
  async function onClick(a, b) {
    if (a === 'aiq') { send(b.dataset.q); return true; }
    if (a === 'airetry') { const u = [...chat].reverse().find(m => m.r === 'u'); if (u && chat[chat.length - 1]?.err) { chat.pop(); chat.pop(); send(u.t); } return true; }
    if (a === 'ainew') { chat = []; saveChat(); api.renderSheet(); return true; }
    if (a === 'aiadd' || a === 'aimap') {
      const s = chat[+b.dataset.m]?.s?.[+b.dataset.i]; if (!s) return true;
      b.disabled = true; const old = b.innerHTML; b.textContent = 'Localizando…';
      const g = await geo(s);
      if (a === 'aimap') { b.disabled = false; b.innerHTML = old; if (g) api.showPlace({ name: s.nome, lat: g.lat, lng: g.lng, sub: g.sub || s.local, cat: s.tipo }); else toast('Não achei esse lugar no mapa'); return true; }
      const dayId = s.dia && days()[s.dia - 1] ? days()[s.dia - 1].id : curDay();
      const st = api.newStop(dayId, { name: s.nome, cat: s.tipo, time: s.horario || '', note: s.motivo || '', ...(g ? { lat: +g.lat.toFixed(6), lng: +g.lng.toFixed(6), addr: g.sub || s.local } : {}) });
      if (!g) { api.editStop(st); toast('Não achei o local: escolha no mapa'); b.disabled = false; b.innerHTML = old; return true; }
      api.upsert('stops', st); s.added = st.id; saveChat(); api.commit(); toast(`${s.nome} entrou no Dia ${dayIdx(dayId) + 1}`);
      return true;
    }
    if (a === 'aikeyoff') { set(KEY, ''); set(MODEL, ''); set(LITE, ''); set(OK, ''); api.renderSheet(); toast('Chave removida deste aparelho'); return true; }
    return false;
  }
  async function onSubmit(fid, f) {
    if (fid === 'fChat') { send(f.q.value); return true; }
    if (fid === 'fKey') {
      const k = f.gkey.value.trim(); const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Testando a chave…';
      try { const ms = await listModels(k); const m = best(ms); if (!m) throw Object.assign(new Error('sem modelo'), { status: 0 });
        set(KEY, k); set(MODEL, m); set(LITE, best(ms, true)); set(OK, ''); modelsCache = ms; toast('Guia ativado!'); api.renderSheet(); }
      catch (e) { btn.disabled = false; btn.innerHTML = 'Ativar o Guia'; toast(e.status === 400 || e.status === 403 ? 'Chave inválida. Copie de novo do AI Studio.' : 'Não consegui testar agora. Verifique a internet.'); }
      return true;
    }
    return false;
  }
  function onInput(e) {
    if (e.target.name === 'q' && e.target.closest('#fChat')) { draft = e.target.value; e.target.style.height = 'auto'; e.target.style.height = Math.min(120, e.target.scrollHeight) + 'px'; }
  }
  function onKey(e) { if (e.target.name === 'q' && e.target.closest('#fChat') && e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(e.target.value); } }
  const hasKey = () => !!get(KEY), modelName = () => get(MODEL);
  return { render, onClick, onSubmit, onInput, onKey, hasKey, modelName, isBusy: () => busy };
};
