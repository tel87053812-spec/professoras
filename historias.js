'use strict';
/* =====================================================================
   HISTÓRIAS: diálogos curtos com áudio e perguntas de compreensão
   (usa UNIDADES, P, chamarGemini, falar, VOZ_LANG, ganharXP, progresso, idiomaCurso, profCurso, fala, embaralhar, norm)
   ===================================================================== */

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const SCHEMA_HIST = {
  type: 'OBJECT', required: ['titulo', 'titulo_pt', 'personagens', 'falas', 'perguntas'],
  properties: {
    titulo: { type: 'STRING' }, titulo_pt: { type: 'STRING' },
    personagens: { type: 'ARRAY', items: { type: 'OBJECT', required: ['nome', 'emoji', 'voz'],
      properties: { nome: { type: 'STRING' }, emoji: { type: 'STRING' }, voz: { type: 'STRING', enum: ['feminina', 'masculina'] } } } },
    falas: { type: 'ARRAY', items: { type: 'OBJECT', required: ['personagem', 'texto', 'traducao'],
      properties: { personagem: { type: 'STRING' }, texto: { type: 'STRING' }, traducao: { type: 'STRING' } } } },
    perguntas: { type: 'ARRAY', items: { type: 'OBJECT', required: ['depois_da_fala', 'pergunta', 'opcoes', 'resposta'],
      properties: { depois_da_fala: { type: 'INTEGER' }, pergunta: { type: 'STRING' }, opcoes: { type: 'ARRAY', items: { type: 'STRING' } }, resposta: { type: 'STRING' } } } }
  }
};

function promptHistoria(idioma, u) {
  const un = UNIDADES[u], nomeIdioma = IDIOMAS[idioma].nome;
  return `Escreva uma história curta e divertida em ${nomeIdioma}, em forma de diálogo, para um aluno brasileiro que está na unidade ${u + 1} de um curso ("${un.t}": ${un.foco}).
${idioma === 'ingles' ? 'Inglês americano.' : 'Espanhol neutro (latino-americano), com ¿ e ¡.'}
- 2 personagens (nomes simples, um emoji para cada, informe se a voz é feminina ou masculina). Pode haver falas do "Narrador".
- 14 a 18 falas curtas (máx. 12 palavras cada), usando o vocabulário da unidade e das anteriores; nível de dificuldade compatível com a unidade ${u + 1} de 12.
- Situação do cotidiano, com uma reviravolta engraçada no final.
- "personagem" de cada fala = nome exato do personagem ou "Narrador". "traducao" = tradução natural para o português do Brasil.
- 4 perguntas de compreensão EM PORTUGUÊS, espalhadas pela história ("depois_da_fala" = índice da fala, começando em 0, depois da qual a pergunta aparece; a última pergunta depois da última fala). Cada uma com 3 opções curtas; "resposta" = texto exato de uma das opções. Pelo menos uma pergunta deve ser sobre o significado de uma expressão em ${nomeIdioma} usada na história.
- "titulo" no idioma estudado e "titulo_pt" em português.`;
}

function validarHistoria(h) {
  if (!h || !Array.isArray(h.falas) || h.falas.length < 6) throw new Error('A história veio incompleta, tente de novo');
  h.personagens = (h.personagens || []).slice(0, 3);
  h.perguntas = (h.perguntas || []).filter(q => q.pergunta && Array.isArray(q.opcoes) && q.opcoes.length >= 2 && q.resposta)
    .map(q => ({ ...q, depois_da_fala: Math.max(0, Math.min(h.falas.length - 1, Number(q.depois_da_fala) || 0)),
      opcoes: q.opcoes.some(o => norm(o) === norm(q.resposta)) ? q.opcoes : [...q.opcoes.slice(0, 2), q.resposta] }));
  return h;
}

async function obterHistoria(idioma, u, nova = false) {
  const chave = `hist.${idioma}.${u}`;
  if (!nova) { const c = P.ler(chave, null); if (c) return c; }
  const prompt = promptHistoria(idioma, u);
  const h = validarHistoria(await chamarGemini(prompt, SCHEMA_HIST));
  P.gravar(chave, h);
  return h;
}

/* ---------- Lista ---------- */
function renderHistorias() {
  const idi = idiomaCurso(), prog = progresso(), feitas = P.ler('histFeitas.' + idi, {});
  $('#histIdioma').textContent = idi === 'ingles' ? '🇺🇸 Inglês' : '🇪🇸 Espanhol';
  const cont = $('#listaHistorias'); cont.innerHTML = '';
  UNIDADES.forEach((un, u) => {
    const liberada = u === 0 || Object.keys(prog).some(k => k.startsWith(u + '-')) || Object.keys(prog).some(k => Number(k.split('-')[0]) > u);
    const cache = P.ler(`hist.${idi}.${u}`, null);
    const b = document.createElement('button');
    b.className = 'hist-card' + (liberada ? '' : ' bloqueada') + (feitas[u] ? ' feita' : '');
    b.innerHTML = `<span class="hist-emoji">${feitas[u] ? '✅' : liberada ? un.e : '🔒'}</span><div><small>Unidade ${u + 1}</small><b></b><small class="sub"></small></div>`;
    b.querySelector('b').textContent = cache ? cache.titulo : un.t;
    b.querySelector('.sub').textContent = cache ? cache.titulo_pt : (liberada ? 'Toque para criar a história' : 'Faça uma lição desta unidade para liberar');
    b.onclick = () => abrirHistoria(u, liberada);
    cont.appendChild(b);
  });
}

/* ---------- Leitura ---------- */
const H = { h: null, u: 0, i: -1, acertos: 0, respondidas: 0, aguardando: null, vozes: {} };

async function abrirHistoria(u, liberada, nova = false) {
  if (!liberada && !confirm('Essa história é de uma unidade mais à frente. Abrir mesmo assim?')) return;
  const idi = idiomaCurso();
  mostrar('historia');
  $('#hsTitulo').textContent = ''; $('#hsBarra').style.width = '0%';
  $('#hsCorpo').innerHTML = `<div class="carregando"><div class="avatar gigante ${profCurso()} falando">${PERSONAS[profCurso()].emoji}</div><p>${PERSONAS[profCurso()].nome} está escrevendo a história…</p></div>`;
  $('#hsContinuar').hidden = true;
  try {
    const h = await obterHistoria(idi, u, nova);
    Object.assign(H, { h, u, i: -1, acertos: 0, respondidas: 0, aguardando: null });
    escolherVozes(h, VOZ_LANG[idi]);
    $('#hsTitulo').textContent = h.titulo;
    const c = $('#hsCorpo'); c.innerHTML = '';
    const cab = document.createElement('div'); cab.className = 'hs-cabecalho';
    cab.innerHTML = `<div class="hs-elenco">${h.personagens.map(p => `<span><i>${esc(p.emoji)}</i>${esc(p.nome)}</span>`).join('')}</div><p class="ajuda"></p>`;
    cab.querySelector('.ajuda').textContent = h.titulo_pt + ' · toque numa fala para ver a tradução';
    c.appendChild(cab);
    $('#hsContinuar').hidden = false; $('#hsContinuar').textContent = 'Começar'; $('#hsContinuar').disabled = false;
  } catch (e) { toast(e.message, 5000); abrirAba('aprender'); }
}

function escolherVozes(h, lang) {
  const todas = ('speechSynthesis' in window ? speechSynthesis.getVoices() : []).filter(v => v.lang && !VOZES_RUINS.test(v.name) && v.lang.replace('_', '-').startsWith(lang.slice(0, 2)));
  const fem = /samantha|ava|allison|susan|zoe|karen|moira|tessa|victoria|nicky|monica|paulina|marisol|m[oó]nica|helena|lucia|female|mujer/i;
  const mas = /alex|aaron|daniel|tom|evan|nathan|rishi|jorge|juan|diego|carlos|male|hombre/i;
  H.vozes = {};
  h.personagens.forEach((p, k) => {
    const pref = p.voz === 'masculina' ? todas.filter(v => mas.test(v.name)) : todas.filter(v => fem.test(v.name));
    H.vozes[norm(p.nome)] = { voice: pref[k % Math.max(1, pref.length)] || null, pitch: p.voz === 'masculina' ? 0.85 : 1.15 };
  });
}
function falarFala(f) {
  if (!('speechSynthesis' in window)) return;
  const lang = VOZ_LANG[idiomaCurso()];
  const u = new SpeechSynthesisUtterance(f.texto); u.lang = lang; u.rate = 0.92;
  const v = H.vozes[norm(f.personagem)];
  if (v) { u.voice = v.voice || escolherVoz(lang); u.pitch = v.pitch; } else { const x = escolherVoz(lang); if (x) u.voice = x; }
  falarUtterance(u);
}

function avancarHistoria() {
  if (H.aguardando) return;
  const h = H.h;
  if (H.i >= h.falas.length - 1) return fimHistoria();
  H.i++;
  const f = h.falas[H.i];
  const p = h.personagens.find(x => norm(x.nome) === norm(f.personagem));
  const nar = !p;
  const d = document.createElement('div'); d.className = 'hs-fala' + (nar ? ' narrador' : '') + (p && h.personagens.indexOf(p) % 2 ? ' dir' : '');
  d.innerHTML = `${nar ? '' : `<span class="hs-quem">${esc(p.emoji)}</span>`}<div class="hs-balao"><small></small><div class="hs-txt"></div><div class="hs-trad" hidden></div></div><button class="som mini">🔊</button>`;
  d.querySelector('small').textContent = nar ? 'Narrador' : p.nome;
  d.querySelector('.hs-txt').textContent = f.texto; d.querySelector('.hs-trad').textContent = f.traducao;
  d.querySelector('.hs-balao').onclick = () => { const t = d.querySelector('.hs-trad'); t.hidden = !t.hidden; };
  d.querySelector('.som').onclick = () => falarFala(f);
  $('#hsCorpo').appendChild(d); d.scrollIntoView({ block: 'end', behavior: 'smooth' });
  falarFala(f);
  $('#hsBarra').style.width = Math.round((H.i + 1) / h.falas.length * 100) + '%';
  $('#hsContinuar').textContent = 'Continuar';
  const q = h.perguntas.find(x => x.depois_da_fala === H.i && !x._feita);
  if (q) mostrarPergunta(q);
  else if (H.i === h.falas.length - 1) $('#hsContinuar').textContent = 'Concluir';
}

function mostrarPergunta(q) {
  H.aguardando = q; q._feita = true;
  $('#hsContinuar').disabled = true;
  const card = document.createElement('div'); card.className = 'hs-pergunta';
  card.innerHTML = '<b></b><div class="opcoes"></div>';
  card.querySelector('b').textContent = '❓ ' + q.pergunta;
  embaralhar(q.opcoes).forEach(o => {
    const b = document.createElement('button'); b.className = 'opcao'; b.textContent = o;
    b.onclick = () => {
      if (!H.aguardando) return;
      const certo = norm(o) === norm(q.resposta);
      H.respondidas++; if (certo) H.acertos++;
      card.querySelectorAll('.opcao').forEach(x => { if (norm(x.textContent) === norm(q.resposta)) x.classList.add('certa'); });
      if (!certo) b.classList.add('errada');
      const fb = document.createElement('div'); fb.className = 'hs-fb';
      fb.innerHTML = `<span class="avatar ${profCurso()}">${PERSONAS[profCurso()].emoji}</span><span></span>`;
      fb.lastChild.textContent = certo ? fala('acerto') : fala('erro');
      card.appendChild(fb);
      H.aguardando = null; $('#hsContinuar').disabled = false;
      if (H.i === H.h.falas.length - 1) $('#hsContinuar').textContent = 'Concluir';
      card.scrollIntoView({ block: 'end', behavior: 'smooth' });
    };
    card.querySelector('.opcoes').appendChild(b);
  });
  $('#hsCorpo').appendChild(card); setTimeout(() => card.scrollIntoView({ block: 'end', behavior: 'smooth' }), 50);
}

function fimHistoria() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  const idi = idiomaCurso(), todas = H.respondidas && H.acertos === H.respondidas;
  const xp = 15 + (todas ? 5 : 0); ganharXP(xp);
  const feitas = P.ler('histFeitas.' + idi, {}); feitas[H.u] = true; P.gravar('histFeitas.' + idi, feitas);
  const p = PERSONAS[profCurso()];
  $('#hsCorpo').innerHTML = `<div class="fim"><div class="avatar gigante ${profCurso()}">${p.emoji}</div><h2>História concluída!</h2><p class="fim-fala"></p>
    <div class="fim-stats"><div><b>⚡ ${xp}</b><small>XP</small></div><div><b>❓ ${H.acertos}/${H.respondidas}</b><small>Perguntas</small></div><div><b>🔥 ${sequenciaAtual()}</b><small>Dias seguidos</small></div></div>
    <button id="hsNova" class="link">🔄 Gerar outra história desta unidade</button></div>`;
  $('#hsCorpo .fim-fala').textContent = todas ? fala('fimBom') : fala('fimRuim');
  $('#hsNova').onclick = () => abrirHistoria(H.u, true, true);
  $('#hsBarra').style.width = '100%';
  $('#hsContinuar').textContent = 'Voltar às histórias'; $('#hsContinuar').disabled = false;
  H.h = null;
}

(function iniciarHistorias() {
  $('#btnHistorias').onclick = () => { mostrar('historias'); renderHistorias(); };
  $('#hsVoltarLista').onclick = () => abrirAba('aprender');
  $('#hsFechar').onclick = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); mostrar('historias'); renderHistorias(); };
  $('#hsContinuar').onclick = () => { if (!H.h) { mostrar('historias'); renderHistorias(); return; } avancarHistoria(); };
})();
