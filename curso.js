'use strict';
/* =====================================================================
   CURSO: trilha de lições, exercícios, XP, sequência, meta, vidas, erros
   (usa $, $$, cfg, toast, hoje, mostrar, escolha, PERSONAS, IDIOMAS de app.js/personas.js)
   ===================================================================== */

const UNIDADES = [
  { t: 'Cumprimentos e apresentações', e: '👋', foco: 'oi, tchau, meu nome é, de onde você é, prazer, como vai' },
  { t: 'Números, idade e horas', e: '🔢', foco: 'números de 1 a 100, idade, que horas são, dias da semana' },
  { t: 'Família', e: '👨‍👩‍👧', foco: 'pai, mãe, irmãos, filhos, casado, ter (have), descrever pessoas' },
  { t: 'Comida e bebida', e: '🍽️', foco: 'comidas, bebidas, gostar/não gostar, pedir no restaurante, estou com fome' },
  { t: 'Rotina diária', e: '⏰', foco: 'acordar, trabalhar, almoçar, dormir, presente simples, frequência' },
  { t: 'Casa e cidade', e: '🏙️', foco: 'cômodos, lugares da cidade, onde fica, direções: direita, esquerda, em frente' },
  { t: 'Compras e preços', e: '🛍️', foco: 'quanto custa, roupas, cores, tamanhos, pagar com cartão' },
  { t: 'Viagem e hotel', e: '✈️', foco: 'aeroporto, passaporte, reserva, check-in, transporte' },
  { t: 'Trabalho', e: '💼', foco: 'profissões, escritório, reunião, e-mail, falar do próprio trabalho' },
  { t: 'O que você fez (passado)', e: '📅', foco: 'passado simples, ontem, fim de semana passado, verbos irregulares comuns' },
  { t: 'Planos e futuro', e: '🚀', foco: 'vou fazer (going to / ir a), amanhã, próximo ano, convites' },
  { t: 'Saúde e sentimentos', e: '❤️', foco: 'partes do corpo, estou doente, médico, feliz, cansado, preocupado' }
];
const LICOES_POR_UNIDADE = 5;
const MODELOS_TEXTO = ['gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];
const VIDAS_MAX = 5, MIN_RECARGA = 30;
const VOZ_LANG = { ingles: 'en-US', espanhol: 'es-ES' };

/* ---------- Estado persistente ---------- */
const P = {
  ler(k, d) { try { const v = localStorage.getItem('curso.' + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
  gravar(k, v) { try { localStorage.setItem('curso.' + k, JSON.stringify(v)); } catch (e) { toast('Memória do app cheia'); } }
};
const idiomaCurso = () => P.ler('idioma', 'ingles');
const progresso = () => P.ler('prog.' + idiomaCurso(), {}); // { "u-l": true }
const xpDia = () => P.ler('xpdia', {}); // { "2026-12-07": 30 }
const xpTotal = () => P.ler('xptotal', 0);
const metaDiaria = () => Number(cfg.get('meta', 20));
const vidasInfinitas = () => cfg.get('vidasInfinitas', '0') === '1';
const profCurso = () => cfg.get('profCurso', 'laurinha');

function ganharXP(n) {
  const d = xpDia(); d[hoje()] = (d[hoje()] || 0) + n; P.gravar('xpdia', d); P.gravar('xptotal', xpTotal() + n);
  // sequência: conta o dia em que ganhou qualquer XP
  const ult = P.ler('seqUltimoDia', null), seq = P.ler('seq', 0);
  if (ult !== hoje()) {
    const ontem = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE');
    P.gravar('seq', ult === ontem ? seq + 1 : 1); P.gravar('seqUltimoDia', hoje());
    if (P.ler('seq', 0) > P.ler('seqRecorde', 0)) P.gravar('seqRecorde', P.ler('seq', 0));
  }
}
function sequenciaAtual() {
  const ult = P.ler('seqUltimoDia', null); if (!ult) return 0;
  const ontem = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE');
  return ult === hoje() || ult === ontem ? P.ler('seq', 0) : 0;
}
function vidas() {
  if (vidasInfinitas()) return Infinity;
  let v = P.ler('vidas', VIDAS_MAX), t = P.ler('vidasT', Date.now());
  if (v < VIDAS_MAX) {
    const ganhas = Math.floor((Date.now() - t) / (MIN_RECARGA * 60000));
    if (ganhas > 0) { v = Math.min(VIDAS_MAX, v + ganhas); t += ganhas * MIN_RECARGA * 60000; P.gravar('vidas', v); P.gravar('vidasT', v >= VIDAS_MAX ? Date.now() : t); }
  }
  return v;
}
function mudarVidas(delta) {
  if (vidasInfinitas()) return;
  const v = vidas(); if (v >= VIDAS_MAX && delta < 0) P.gravar('vidasT', Date.now());
  P.gravar('vidas', Math.max(0, Math.min(VIDAS_MAX, v + delta)));
}
function minutosProxVida() { const t = P.ler('vidasT', Date.now()); return Math.max(1, Math.ceil((t + MIN_RECARGA * 60000 - Date.now()) / 60000)); }

/* ---------- Erros para revisão ---------- */
const erros = () => P.ler('erros.' + idiomaCurso(), []);
function registrarErro(ex, respondeu) {
  const lista = erros(); const chave = norm(ex.resposta || ex.frase);
  const ja = lista.find(e => norm(e.ex.resposta || e.ex.frase) === chave);
  if (ja) { ja.vezes++; ja.respondeu = respondeu; ja.data = hoje(); }
  else lista.unshift({ ex, vezes: 1, respondeu, data: hoje() });
  P.gravar('erros.' + idiomaCurso(), lista.slice(0, 120));
}
function acertouRevisao(ex) {
  const chave = norm(ex.resposta || ex.frase);
  const lista = erros().map(e => (norm(e.ex.resposta || e.ex.frase) === chave ? { ...e, vezes: e.vezes - 1 } : e)).filter(e => e.vezes > 0);
  P.gravar('erros.' + idiomaCurso(), lista);
}
// Usado pela aula por voz para a professora cobrar os erros recentes
function resumoErrosParaAula(idioma) {
  return P.ler('erros.' + idioma, []).slice(0, 8).map(e => `"${e.ex.resposta}"` + (e.respondeu ? ` (o aluno disse: "${e.respondeu}")` : '')).join('; ');
}

/* ---------- Texto ---------- */
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[.,!?¿¡;:"“”«»()]/g, ' ').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
}
const tokens = s => String(s || '').replace(/[.,!?¿¡;:"“”«»()]/g, ' ').split(/\s+/).filter(Boolean);
const embaralhar = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function similaridade(a, b) {
  const A = norm(a).split(' '), B = norm(b).split(' '); if (!A.length || !B.length) return 0;
  let hit = 0; const resto = [...B]; for (const w of A) { const i = resto.indexOf(w); if (i >= 0) { hit++; resto.splice(i, 1); } }
  return hit / Math.max(A.length, B.length);
}

/* ---------- Voz do iPhone (leitura e reconhecimento) ---------- */
// Vozes de brincadeira do iPhone que não servem para aula
const VOZES_RUINS = /bells|bad news|bahh|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;
const VOZES_BOAS = { 'en-US': /samantha|ava|allison|susan|nicky/i, 'es-ES': /m[oó]nica|marisol|paulina|lucia/i, 'pt-BR': /luciana|felipe/i };
let avisouSemSom = false;

function escolherVoz(lang) {
  const todas = speechSynthesis.getVoices().filter(v => v.lang && !VOZES_RUINS.test(v.name));
  const mesma = todas.filter(v => v.lang.replace('_', '-') === lang);
  const prefixo = todas.filter(v => v.lang.replace('_', '-').startsWith(lang.slice(0, 2)));
  const boa = VOZES_BOAS[lang];
  return (boa && (mesma.find(v => boa.test(v.name)) || prefixo.find(v => boa.test(v.name)))) || mesma.find(v => v.localService) || mesma[0] || prefixo[0] || null;
}

// Fala com proteção contra as falhas do Safari no iPhone
function falarUtterance(u) {
  if (!('speechSynthesis' in window)) return;
  try { if (navigator.audioSession && navigator.audioSession.type !== 'play-and-record') navigator.audioSession.type = 'playback'; } catch (_) {}
  let comecou = false;
  u.onstart = () => { comecou = true; };
  const dizer = () => { try { speechSynthesis.resume(); } catch (_) {} speechSynthesis.speak(u); };
  if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); setTimeout(dizer, 120); } // cancel + speak juntos falham no iPhone
  else dizer();
  setTimeout(() => {
    if (!comecou && !avisouSemSom) { avisouSemSom = true; toast('Sem som? Tire o iPhone do modo silencioso e aumente o volume 🔊', 5000); }
  }, 2500);
}

function falar(texto, lang, rate = 0.95) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(texto); u.lang = lang; u.rate = rate;
  const v = escolherVoz(lang); if (v) u.voice = v;
  falarUtterance(u);
}
const Reconhecedor = window.SpeechRecognition || window.webkitSpeechRecognition;

/* ---------- Geração de lições (Gemini, texto) ---------- */
const SCHEMA = {
  type: 'OBJECT', required: ['exercicios'],
  properties: { exercicios: { type: 'ARRAY', items: { type: 'OBJECT', required: ['tipo', 'frase', 'resposta'],
    properties: {
      tipo: { type: 'STRING', enum: ['escolha', 'traduzir_pt', 'traduzir_alvo', 'ouvir', 'pares', 'falar'] },
      frase: { type: 'STRING' }, resposta: { type: 'STRING' },
      aceitas: { type: 'ARRAY', items: { type: 'STRING' } },
      opcoes: { type: 'ARRAY', items: { type: 'STRING' } },
      distratores: { type: 'ARRAY', items: { type: 'STRING' } },
      pares: { type: 'ARRAY', items: { type: 'OBJECT', properties: { alvo: { type: 'STRING' }, pt: { type: 'STRING' } }, required: ['alvo', 'pt'] } },
      dica: { type: 'STRING' }
    } } } }
};

function promptLicao(idioma, u, l) {
  const unid = UNIDADES[u], nomeIdioma = IDIOMAS[idioma].nome, revisao = l === LICOES_POR_UNIDADE - 1;
  const anteriores = UNIDADES.slice(0, u).map(x => x.t).join(', ') || 'nenhuma';
  return `Crie a lição ${l + 1} de ${LICOES_POR_UNIDADE} da unidade "${unid.t}" de um curso de ${nomeIdioma} para brasileiros (português do Brasil).
Vocabulário e gramática da unidade: ${unid.foco}.
${revisao ? 'Esta é a lição de REVISÃO da unidade: misture tudo da unidade.' : `Dificuldade crescente: lição ${l + 1} deve ser ${['bem introdutória', 'um pouco mais', 'intermediária na unidade', 'a mais desafiadora da unidade'][l]}.`}
Unidades já estudadas (pode reaproveitar vocabulário): ${anteriores}.
${idioma === 'ingles' ? 'Use inglês americano.' : 'Use espanhol neutro (latino-americano), com ¿ e ¡ quando couber.'}

Gere EXATAMENTE 12 exercícios, nesta ordem de tipos:
escolha, pares, traduzir_pt, ouvir, traduzir_alvo, escolha, traduzir_pt, falar, ouvir, traduzir_alvo, traduzir_pt, falar.

Formato de cada tipo:
- escolha: "frase" = pergunta em português, ex.: Como se diz "bom dia"?; "resposta" = a forma certa em ${nomeIdioma}; "opcoes" = 4 opções em ${nomeIdioma} incluindo a resposta (as erradas plausíveis).
- pares: "frase" = "Toque nos pares"; "pares" = 5 pares {alvo: palavra em ${nomeIdioma}, pt: tradução}; "resposta" = "pares".
- traduzir_pt: "frase" = frase em português; "resposta" = tradução em ${nomeIdioma}; "aceitas" = outras traduções corretas; "distratores" = 4 palavras em ${nomeIdioma} que NÃO estão na resposta.
- traduzir_alvo: "frase" = frase em ${nomeIdioma}; "resposta" = tradução em português; "aceitas" = outras traduções corretas; "distratores" = 4 palavras em português que NÃO estão na resposta.
- ouvir: "frase" = frase em ${nomeIdioma} (o app lê em voz alta); "resposta" = a mesma frase; "distratores" = 4 palavras em ${nomeIdioma} parecidas que NÃO estão na resposta.
- falar: "frase" = frase curta em ${nomeIdioma} para o aluno falar; "resposta" = a mesma frase.
Todos os tipos: "dica" = explicação curta (máx. 15 palavras) em português da regra ou palavra-chave.
Frases curtas (3 a 8 palavras), naturais, do dia a dia brasileiro. Não repita frases dentro da lição.`;
}

async function chamarGemini(prompt, schema = SCHEMA) {
  const chave = cfg.get('chave', '');
  if (!chave) throw new Error('Cole a chave do Gemini em ⚙️ Ajustes');
  const escolhido = cfg.get('modeloTexto', '');
  const lista = escolhido ? [escolhido] : [cfg.get('modeloTextoOk', ''), ...MODELOS_TEXTO].filter((m, i, a) => m && a.indexOf(m) === i);
  const espera = ms => new Promise(r => setTimeout(r, ms));
  let ultimoErro = null;
  // Até 2 voltas pela lista de modelos; se o Google estiver sobrecarregado (503), tenta o próximo modelo
  for (let volta = 0; volta < 2; volta++) {
    for (const m of lista) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(chave)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.8 } })
      }).catch(() => null);
      if (!r) throw new Error('Sem internet para preparar a lição');
      if (r.ok) {
        const j = await r.json(); cfg.set('modeloTextoOk', m);
        const txt = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '';
        try { return JSON.parse(txt); } catch (_) { ultimoErro = 'A resposta veio cortada, tente de novo'; continue; }
      }
      const corpo = await r.text();
      if ((r.status === 400 && /API key/i.test(corpo)) || r.status === 403) throw new Error('Chave do Gemini inválida ou sem permissão (confira em Ajustes).');
      if (r.status === 404 || (r.status === 400 && /model/i.test(corpo))) { ultimoErro = 'Modelo indisponível'; continue; }
      if (r.status === 503 || r.status === 500 || r.status === 502 || r.status === 504) { ultimoErro = 'O Google está sobrecarregado agora. Tente de novo em 1 minuto.'; continue; }
      if (r.status === 429) { ultimoErro = 'Limite gratuito do Gemini atingido por agora. Tente em alguns minutos.'; continue; }
      throw new Error(`Gemini ${r.status}: ${corpo.slice(0, 100)}`);
    }
    if (volta === 0) await espera(2500);
  }
  throw new Error(ultimoErro || 'Falha ao gerar lição');
}

function validar(lista, idioma) {
  return (lista || []).filter(ex => {
    if (!ex || !ex.tipo || !ex.frase) return false;
    if (ex.tipo === 'pares') return Array.isArray(ex.pares) && ex.pares.filter(p => p.alvo && p.pt).length >= 3;
    if (!ex.resposta) return false;
    if (ex.tipo === 'escolha') { ex.opcoes = (ex.opcoes || []).filter(Boolean); if (!ex.opcoes.some(o => norm(o) === norm(ex.resposta))) ex.opcoes.push(ex.resposta); return ex.opcoes.length >= 2; }
    if (['traduzir_pt', 'traduzir_alvo', 'ouvir'].includes(ex.tipo)) {
      const resp = new Set(tokens(ex.resposta).map(norm));
      ex.distratores = (ex.distratores || []).filter(d => d && !resp.has(norm(d))).slice(0, 5);
    }
    return true;
  }).map(ex => ({ ...ex, idioma }));
}

async function obterLicao(idioma, u, l) {
  const chaveCache = `licao.${idioma}.${u}.${l}`;
  const cache = P.ler(chaveCache, null);
  if (cache && cache.length >= 6) return cache;
  const j = await chamarGemini(promptLicao(idioma, u, l));
  const lista = validar(j.exercicios, idioma);
  if (lista.length < 6) throw new Error('A lição veio incompleta, tente de novo');
  P.gravar(chaveCache, lista);
  return lista;
}

/* ---------- Comentários das professoras ---------- */
const FALAS = {
  laurinha: {
    acerto: ['Isso! Viu como você sabe?', 'AÍ SIM! Orgulho!', 'Certinho! Tô gostando de ver!', 'Muito bem! Nem acredito!', 'Arrasou! Continua assim!'],
    erro: ['Ai, não! Presta atenção, vai!', 'Gente, eu vou ter um treco!', 'Não acredito que você fez isso comigo!', 'Para tudo! Olha de novo a resposta certa!', 'Hmmm... errado! Mas eu não desisto de você.'],
    repetido: ['DE NOVO esse erro?! A gente acabou de ver!', 'Eu já te expliquei isso, meu filho!'],
    sequencia: ['Cinco seguidas! Quem é você?!', 'Tá on fire, hein! Não para!'],
    fimBom: ['Terminou e mandou bem! Amanhã eu quero mais!', 'Lição feita! Agora não vai sumir, hein?'],
    fimRuim: ['Terminou... mas a gente precisa conversar sobre esses erros!', 'Sobreviveu! Agora revisa esses erros, por favor!'],
    semVidas: ['Acabaram as vidas! Vai revisar os erros que eu te devolvo uma!']
  },
  elisa: {
    acerto: ['Muito bem! 😊', 'Perfeito, continue assim!', 'Ótimo trabalho!', 'Isso mesmo!', 'Você está indo muito bem!'],
    erro: ['Quase! Olha a forma certa.', 'Tudo bem errar, é assim que aprende.', 'Não foi dessa vez, mas você chega lá!', 'Vamos ver juntos a resposta certa.'],
    repetido: ['Esse aqui está difícil, né? Vamos devagar.', 'Calma, repete com atenção que você pega.'],
    sequencia: ['Que sequência linda! Parabéns!', 'Você está mandando muito bem hoje!'],
    fimBom: ['Lição concluída! Estou orgulhosa de você.', 'Que aula boa! Até amanhã.'],
    fimRuim: ['Lição concluída! Vamos revisar os erros com calma depois.', 'Você terminou, e isso é o mais importante!'],
    semVidas: ['Suas vidas acabaram. Revise os erros para recuperar uma, sem pressa.']
  }
};
const PESADAS = {
  acerto: ['{p}, acertou! Quem diria!', 'Isso, {p}! Agora sim!', 'AÍ SIM, {p}! Tô orgulhosa!'],
  erro: ['{p}! Que resposta foi essa?!', 'Ah, {p}... olha a resposta certa, vai!', '{p}, eu não acredito nisso!', 'Puta merda... quer dizer, {p}! Errou!'],
  repetido: ['DE NOVO, {p}?! A gente acabou de ver isso!', '{p}! Eu já te expliquei essa {p2}!'],
  sequencia: ['Cinco seguidas, {p}! Quem é você?!'],
  fimBom: ['Terminou, {p}! E mandou bem!'],
  fimRuim: ['Terminou, mas que {p} de lição, hein! Revisa esses erros!'],
  semVidas: ['Acabaram as vidas, {p}! Vai revisar os erros!']
};
const fala = tipo => {
  const sorteia = a => a[Math.floor(Math.random() * a.length)];
  const lista = typeof palavroesPermitidos === 'function' ? palavroesPermitidos() : [];
  if (profCurso() === 'laurinha' && typeof modoPesadoLigado === 'function' && modoPesadoLigado() && lista.length && PESADAS[tipo]) {
    return sorteia(PESADAS[tipo]).replace('{p}', sorteia(lista)).replace('{p2}', sorteia(lista)).replace(/^./, ch => ch.toUpperCase());
  }
  return sorteia(FALAS[profCurso()][tipo]);
};

/* =====================================================================
   TELA: Trilha (Aprender)
   ===================================================================== */
function renderBarraStatus(el) {
  const v = vidas(), xh = xpDia()[hoje()] || 0;
  el.innerHTML = `<span title="Sequência">🔥 <b>${sequenciaAtual()}</b></span><span title="XP hoje">⚡ <b>${xh}</b>/${metaDiaria()}</span><span title="Vidas">❤️ <b>${v === Infinity ? '∞' : v}</b></span>`;
}
function renderAprender() {
  const idi = idiomaCurso();
  $$('[data-curso-idioma]').forEach(b => b.classList.toggle('on', b.dataset.cursoIdioma === idi));
  renderBarraStatus($('#statusAprender'));
  const nErros = erros().length;
  $('#btnRevisarErros').hidden = !nErros; $('#btnRevisarErros').textContent = `🔁 Erros (${nErros})`;
  const prog = progresso(); const cont = $('#trilha'); cont.innerHTML = '';
  let proxima = null;
  UNIDADES.forEach((un, u) => {
    const card = document.createElement('div'); card.className = 'unidade';
    const feitas = Array.from({ length: LICOES_POR_UNIDADE }, (_, l) => !!prog[`${u}-${l}`]).filter(Boolean).length;
    card.innerHTML = `<div class="un-topo"><span class="un-emoji">${un.e}</span><div><small>Unidade ${u + 1}</small><b>${un.t}</b></div><span class="un-prog">${feitas}/${LICOES_POR_UNIDADE}</span></div><div class="caminho"></div>`;
    const cam = card.querySelector('.caminho');
    for (let l = 0; l < LICOES_POR_UNIDADE; l++) {
      const feita = !!prog[`${u}-${l}`];
      const b = document.createElement('button');
      b.className = 'no' + (feita ? ' feito' : '') + (l === LICOES_POR_UNIDADE - 1 ? ' bau' : '');
      b.style.marginLeft = [0, 46, 70, 46, 0][l] + 'px';
      b.textContent = feita ? '✓' : (l === LICOES_POR_UNIDADE - 1 ? '🏆' : '★');
      if (!feita && !proxima) { proxima = b; b.classList.add('atual'); }
      b.onclick = () => abrirLicao(u, l, feita || b === proxima);
      cam.appendChild(b);
    }
    cont.appendChild(card);
  });
  if (proxima) setTimeout(() => proxima.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
}

async function abrirLicao(u, l, liberada) {
  if (!liberada && !confirm(`Pular para a Unidade ${u + 1}, lição ${l + 1}? Você pode fazer as anteriores depois.`)) return;
  if (vidas() <= 0) { toast(`Sem vidas! ${fala('semVidas')} (próxima vida em ${minutosProxVida()} min)`, 5000); return; }
  const idi = idiomaCurso();
  mostrar('licao'); prepararTelaLicao(); $('#lxCorpo').innerHTML = `<div class="carregando"><div class="avatar gigante ${profCurso()} falando">${PERSONAS[profCurso()].emoji}</div><p>${PERSONAS[profCurso()].nome} está preparando sua lição…</p></div>`;
  try {
    const lista = await obterLicao(idi, u, l);
    iniciarSessao(lista, { tipo: 'licao', u, l });
  } catch (e) { toast(e.message, 5000); sairLicao(); }
}
function revisarErros() {
  const lista = embaralhar(erros().map(e => e.ex)).slice(0, 12);
  if (!lista.length) return;
  mostrar('licao'); prepararTelaLicao(); iniciarSessao(lista, { tipo: 'revisao' });
}

/* =====================================================================
   TELA: Lição (motor de exercícios)
   ===================================================================== */
const S = { fila: [], i: 0, total: 0, acertos: 0, erros: 0, seguidas: 0, ctx: null, resp: null, errados: new Set(), rec: null };

function prepararTelaLicao() { $('#lxBarra').style.width = '0%'; $('#lxRodape').className = 'lx-rodape'; $('#lxFeedback').hidden = true; atualizarVidasLicao(); }
function atualizarVidasLicao() { const v = vidas(); $('#lxVidas').textContent = '❤️ ' + (v === Infinity ? '∞' : v); }

function iniciarSessao(lista, ctx) {
  Object.assign(S, { fila: lista.map(ex => ({ ...ex })), i: 0, total: lista.length, acertos: 0, erros: 0, seguidas: 0, ctx, errados: new Set() });
  mostrarExercicio();
}

const TITULOS = { escolha: 'Escolha a resposta certa', traduzir_pt: 'Traduza esta frase', traduzir_alvo: 'Traduza para o português',
  ouvir: 'Toque no que você ouvir', pares: 'Toque nos pares', falar: 'Fale esta frase' };

function mostrarExercicio() {
  pararReconhecimento();
  const ex = S.fila[S.i]; if (!ex) return fimSessao();
  S.resp = null;
  $('#lxBarra').style.width = Math.round(Math.min(S.i, S.total) / S.total * 100) + '%';
  $('#lxFeedback').hidden = true; $('#lxRodape').className = 'lx-rodape';
  const btn = $('#lxVerificar'); btn.textContent = 'Verificar'; btn.disabled = true; btn.hidden = false; btn.onclick = verificar;
  $('#lxPular').hidden = ex.tipo !== 'falar';
  const lang = VOZ_LANG[ex.idioma || idiomaCurso()];
  const c = $('#lxCorpo'); c.innerHTML = '';
  const h = document.createElement('h2'); h.className = 'lx-titulo'; h.textContent = TITULOS[ex.tipo] || 'Exercício'; c.appendChild(h);

  const linhaFrase = (texto, comAudio) => {
    const d = document.createElement('div'); d.className = 'lx-frase';
    if (comAudio) { const b = document.createElement('button'); b.className = 'som'; b.textContent = '🔊'; b.onclick = () => falar(texto, lang); d.appendChild(b); }
    const s = document.createElement('span'); s.textContent = texto; d.appendChild(s); c.appendChild(d);
  };

  if (ex.tipo === 'escolha') {
    linhaFrase(ex.frase, false);
    const ops = document.createElement('div'); ops.className = 'opcoes';
    embaralhar(ex.opcoes).forEach(o => {
      const b = document.createElement('button'); b.className = 'opcao'; b.textContent = o;
      b.onclick = () => { $$('.opcao').forEach(x => x.classList.remove('on')); b.classList.add('on'); S.resp = o; btn.disabled = false; falar(o, lang); };
      ops.appendChild(b);
    });
    c.appendChild(ops);
  } else if (['traduzir_pt', 'traduzir_alvo', 'ouvir'].includes(ex.tipo)) {
    if (ex.tipo === 'ouvir') {
      const d = document.createElement('div'); d.className = 'ouvir';
      d.innerHTML = '<button class="som grande">🔊</button><button class="som lento">🐢</button>';
      d.children[0].onclick = () => falar(ex.frase, lang); d.children[1].onclick = () => falar(ex.frase, lang, 0.6);
      c.appendChild(d); setTimeout(() => falar(ex.frase, lang), 250);
    } else linhaFrase(ex.frase, ex.tipo === 'traduzir_alvo');
    if (ex.tipo === 'traduzir_alvo') setTimeout(() => falar(ex.frase, lang), 250);
    const area = document.createElement('div'); area.className = 'area-resposta'; c.appendChild(area);
    const banco = document.createElement('div'); banco.className = 'banco'; c.appendChild(banco);
    const pecas = embaralhar([...tokens(ex.resposta), ...(ex.distratores || [])]);
    const escolhidas = [];
    const atualizar = () => { S.resp = escolhidas.map(b => b.textContent).join(' '); btn.disabled = !escolhidas.length; };
    pecas.forEach(p => {
      const b = document.createElement('button'); b.className = 'peca'; b.textContent = p;
      b.onclick = () => {
        if (b.parentNode === banco) {
          const ph = document.createElement('span'); ph.className = 'peca fantasma'; ph.textContent = p; banco.replaceChild(ph, b); b._ph = ph;
          area.appendChild(b); escolhidas.push(b);
          if (ex.tipo !== 'traduzir_alvo') falar(p, lang, 1);
        } else {
          area.removeChild(b); banco.replaceChild(b, b._ph); escolhidas.splice(escolhidas.indexOf(b), 1);
        }
        atualizar();
      };
      banco.appendChild(b);
    });
  } else if (ex.tipo === 'pares') {
    btn.hidden = true;
    const grade = document.createElement('div'); grade.className = 'pares'; c.appendChild(grade);
    const pares = ex.pares.slice(0, 5);
    const col1 = embaralhar(pares.map((p, k) => ({ txt: p.alvo, k, lado: 'a' })));
    const col2 = embaralhar(pares.map((p, k) => ({ txt: p.pt, k, lado: 'p' })));
    let sel = null, feitos = 0, errou = false;
    const mk = it => {
      const b = document.createElement('button'); b.className = 'par'; b.textContent = it.txt;
      b.onclick = () => {
        if (b.classList.contains('ok')) return;
        if (it.lado === 'a') falar(it.txt, lang, 1);
        if (!sel || sel.it.lado === it.lado) { $$('.par.on').forEach(x => x.classList.remove('on')); sel = { b, it }; b.classList.add('on'); return; }
        if (sel.it.k === it.k) {
          [sel.b, b].forEach(x => { x.classList.remove('on'); x.classList.add('ok'); }); feitos++; sel = null;
          if (feitos === pares.length) { S.resp = errou ? '__parcial' : 'pares'; setTimeout(verificar, 350); }
        } else {
          errou = true; [sel.b, b].forEach(x => { x.classList.add('errado'); setTimeout(() => x.classList.remove('errado', 'on'), 450); }); sel = null;
        }
      };
      return b;
    };
    for (let k = 0; k < pares.length; k++) { grade.appendChild(mk(col1[k])); grade.appendChild(mk(col2[k])); }
  } else if (ex.tipo === 'falar') {
    linhaFrase(ex.frase, true);
    const d = document.createElement('div'); d.className = 'falar';
    if (!Reconhecedor) {
      d.innerHTML = '<p class="ajuda">Este aparelho não reconhece fala no navegador. Leia em voz alta e toque em Verificar.</p>';
      S.resp = ex.resposta; btn.disabled = false;
    } else {
      d.innerHTML = '<button class="mic">🎤</button><p class="ouvido">Toque no microfone e fale</p>';
      d.querySelector('.mic').onclick = () => ouvirFala(ex, lang, d);
    }
    c.appendChild(d);
  }
}

function ouvirFala(ex, lang, d) {
  pararReconhecimento();
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (_) {}
  const r = new Reconhecedor(); S.rec = r;
  r.lang = lang; r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
  const mic = d.querySelector('.mic'), txt = d.querySelector('.ouvido');
  mic.classList.add('ouvindo'); txt.textContent = 'Ouvindo…';
  let melhor = '';
  r.onresult = e => {
    const res = e.results[e.results.length - 1];
    const alts = [...res].map(a => a.transcript);
    melhor = alts.reduce((m, a) => (similaridade(a, ex.resposta) > similaridade(m, ex.resposta) ? a : m), alts[0] || '');
    txt.textContent = '“' + melhor + '”';
    if (res.isFinal) { S.resp = melhor; $('#lxVerificar').disabled = false; }
  };
  r.onerror = e => { txt.textContent = e.error === 'not-allowed' ? 'Permita o microfone e o reconhecimento de fala.' : 'Não entendi, tente de novo.'; };
  r.onend = () => { mic.classList.remove('ouvindo'); if (melhor && !S.resp) { S.resp = melhor; $('#lxVerificar').disabled = false; } };
  try { r.start(); } catch (_) {}
}
function pararReconhecimento() { if (S.rec) { try { S.rec.abort(); } catch (_) {} S.rec = null; } }

function verificar() {
  pararReconhecimento();
  const ex = S.fila[S.i]; let certo;
  if (ex.tipo === 'pares') certo = S.resp === 'pares';
  else if (ex.tipo === 'falar') certo = similaridade(S.resp, ex.resposta) >= 0.75;
  else certo = [ex.resposta, ...(ex.aceitas || [])].some(a => norm(a) === norm(S.resp));
  const repetido = S.errados.has(S.i) || (S.ctx.tipo === 'revisao');

  if (certo) {
    S.acertos++; S.seguidas++;
    if (S.ctx.tipo === 'revisao') acertouRevisao(ex);
  } else {
    S.erros++; S.seguidas = 0;
    if (ex.tipo !== 'pares') registrarErro(ex, ex.tipo === 'falar' ? S.resp : S.resp);
    if (S.ctx.tipo !== 'revisao') { mudarVidas(-1); atualizarVidasLicao(); }
    if (!S.errados.has(S.i) && ex.tipo !== 'pares') { S.errados.add(S.i); S.fila.push({ ...ex }); } // repete no fim
  }
  // Feedback
  const fb = $('#lxFeedback'); fb.hidden = false;
  $('#lxRodape').className = 'lx-rodape ' + (certo ? 'certo' : 'errado');
  const tituloFb = certo ? (ex.tipo === 'falar' && norm(S.resp) !== norm(ex.resposta) ? 'Boa! Deu para entender.' : 'Muito bem!') : 'Resposta certa:';
  let msgProf = certo ? (S.seguidas > 0 && S.seguidas % 5 === 0 ? fala('sequencia') : fala('acerto')) : (repetido ? fala('repetido') : fala('erro'));
  const p = PERSONAS[profCurso()];
  fb.innerHTML = `<div class="fb-titulo">${certo ? '✅' : '❌'} ${tituloFb}</div>
    ${!certo && ex.tipo !== 'pares' ? `<div class="fb-resp"></div>` : ''}
    ${ex.dica ? `<div class="fb-dica"></div>` : ''}
    <div class="fb-prof"><span class="avatar ${profCurso()}">${p.emoji}</span><span class="fb-fala"></span></div>`;
  if (fb.querySelector('.fb-resp')) {
    const alvoEhResposta = ['traduzir_pt', 'ouvir', 'falar', 'escolha'].includes(ex.tipo);
    fb.querySelector('.fb-resp').innerHTML = ''; const s = document.createElement('span'); s.textContent = ex.resposta; fb.querySelector('.fb-resp').appendChild(s);
    if (alvoEhResposta) { const b = document.createElement('button'); b.className = 'som'; b.textContent = '🔊'; b.onclick = () => falar(ex.resposta, VOZ_LANG[ex.idioma || idiomaCurso()]); fb.querySelector('.fb-resp').prepend(b); }
  }
  if (fb.querySelector('.fb-dica')) fb.querySelector('.fb-dica').textContent = '💡 ' + ex.dica;
  fb.querySelector('.fb-fala').textContent = msgProf;
  if (cfg.get('vozExercicios', '0') === '1') falar(msgProf, 'pt-BR', 1.05);
  else if (!certo && ['traduzir_pt', 'ouvir', 'falar', 'escolha'].includes(ex.tipo)) falar(ex.resposta, VOZ_LANG[ex.idioma || idiomaCurso()]);

  $('#lxPular').hidden = true;
  const btn = $('#lxVerificar'); btn.hidden = false; btn.disabled = false; btn.textContent = 'Continuar';
  btn.onclick = () => {
    if (!certo && vidas() <= 0 && S.ctx.tipo !== 'revisao') { toast(fala('semVidas'), 4500); fimSessao(true); return; }
    S.i++; mostrarExercicio();
  };
}

function pularFala() {
  // Sem penalidade: o exercício de fala é descartado
  pararReconhecimento(); S.fila.splice(S.i, 1); S.total = Math.max(S.total - 1, 1); mostrarExercicio();
}

function fimSessao(semVidas = false) {
  pararReconhecimento();
  const c = $('#lxCorpo'); $('#lxFeedback').hidden = true; $('#lxRodape').className = 'lx-rodape'; $('#lxPular').hidden = true;
  $('#lxBarra').style.width = '100%';
  const precisao = Math.round(S.acertos / Math.max(1, S.acertos + S.erros) * 100);
  let xp = 0;
  if (!semVidas) {
    xp = S.ctx.tipo === 'revisao' ? 10 : 10 + (S.erros === 0 ? 5 : 0);
    ganharXP(xp);
    if (S.ctx.tipo === 'licao') { const pr = progresso(); pr[`${S.ctx.u}-${S.ctx.l}`] = true; P.gravar('prog.' + idiomaCurso(), pr); }
    if (S.ctx.tipo === 'revisao') mudarVidas(+1);
  }
  const p = PERSONAS[profCurso()];
  const metaOk = (xpDia()[hoje()] || 0) >= metaDiaria();
  c.innerHTML = `<div class="fim">
    <div class="avatar gigante ${profCurso()}">${p.emoji}</div>
    <h2>${semVidas ? 'Suas vidas acabaram' : S.ctx.tipo === 'revisao' ? 'Revisão concluída!' : 'Lição concluída!'}</h2>
    <p class="fim-fala"></p>
    <div class="fim-stats">
      <div><b>⚡ ${xp}</b><small>XP</small></div>
      <div><b>🎯 ${precisao}%</b><small>Acertos</small></div>
      <div><b>🔥 ${sequenciaAtual()}</b><small>Dias seguidos</small></div>
    </div>
    ${metaOk && !semVidas ? '<p class="meta-ok">🎉 Meta diária batida!</p>' : ''}
    ${S.ctx.tipo === 'revisao' && !semVidas && !vidasInfinitas() ? '<p class="meta-ok">❤️ +1 vida recuperada</p>' : ''}
  </div>`;
  c.querySelector('.fim-fala').textContent = semVidas ? fala('semVidas') : (precisao >= 80 ? fala('fimBom') : fala('fimRuim'));
  const btn = $('#lxVerificar'); btn.hidden = false; btn.disabled = false; btn.textContent = 'Continuar'; btn.onclick = sairLicao;
}

function sairLicao() { pararReconhecimento(); if ('speechSynthesis' in window) speechSynthesis.cancel(); abrirAba('aprender'); }

/* =====================================================================
   TELA: Progresso
   ===================================================================== */
function renderProgresso() {
  renderBarraStatus($('#statusProgresso'));
  const d = xpDia(), meta = metaDiaria(), xh = d[hoje()] || 0;
  $('#pgSeq').textContent = sequenciaAtual(); $('#pgRecorde').textContent = P.ler('seqRecorde', 0);
  $('#pgXpTotal').textContent = xpTotal();
  $('#pgMetaTxt').textContent = `${xh} / ${meta} XP hoje`; $('#pgMetaBarra').style.width = Math.min(100, xh / meta * 100) + '%';
  const dias = []; for (let i = 6; i >= 0; i--) { const dt = new Date(Date.now() - i * 864e5); dias.push({ k: dt.toLocaleDateString('sv-SE'), rot: dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') }); }
  const max = Math.max(meta, ...dias.map(x => d[x.k] || 0));
  $('#pgSemana').innerHTML = dias.map(x => `<div class="col"><b>${d[x.k] || ''}</b><i style="height:${(d[x.k] || 0) / max * 100}%" class="${(d[x.k] || 0) >= meta ? 'ok' : ''}"></i>${x.rot}</div>`).join('');
  const lic = ['ingles', 'espanhol'].map(i => `${IDIOMAS[i].nome}: ${Object.keys(P.ler('prog.' + i, {})).length} lições`).join(' · ');
  $('#pgLicoes').textContent = lic;
  const lista = erros().slice().sort((a, b) => b.vezes - a.vezes).slice(0, 8);
  $('#pgErros').innerHTML = lista.length ? '' : '<p class="ajuda">Nenhum erro guardado. 👏</p>';
  lista.forEach(e => { const li = document.createElement('div'); li.className = 'erro-item'; li.innerHTML = '<span></span><small></small>'; li.firstChild.textContent = e.ex.resposta; li.lastChild.textContent = `${e.vezes}x`; $('#pgErros').appendChild(li); });
  $('#pgRevisar').hidden = !lista.length;
}

/* =====================================================================
   Navegação por abas
   ===================================================================== */
function abrirAba(aba) {
  $$('.abas button').forEach(b => b.classList.toggle('on', b.dataset.aba === aba));
  $('.abas').hidden = false;
  if (aba === 'aprender') { mostrar('aprender'); renderAprender(); }
  else if (aba === 'conversar') { mostrar('inicio'); renderInicio(); }
  else if (aba === 'progresso') { mostrar('progresso'); renderProgresso(); }
}
// As telas de aula, lição e ajustes escondem as abas
const _mostrarOriginal = mostrar;
mostrar = function (id) { _mostrarOriginal(id); const abas = $('.abas'); if (abas) abas.hidden = !['aprender', 'inicio', 'progresso'].includes(id); };

(function iniciarCurso() {
  const destravar = () => { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (_) {} document.removeEventListener('touchend', destravar); document.removeEventListener('click', destravar); };
  document.addEventListener('touchend', destravar); document.addEventListener('click', destravar);
  $$('.abas button').forEach(b => b.onclick = () => abrirAba(b.dataset.aba));
  $$('[data-curso-idioma]').forEach(b => b.onclick = () => { P.gravar('idioma', b.dataset.cursoIdioma); renderAprender(); });
  $('#btnRevisarErros').onclick = revisarErros; $('#pgRevisar').onclick = revisarErros;
  $('#lxFechar').onclick = () => { if (S.ctx && S.i < S.fila.length && !confirm('Sair da lição? O progresso desta lição será perdido.')) return; sairLicao(); };
  $('#lxPular').onclick = pularFala;
  $$('.btnAjustesGlobal').forEach(b => b.onclick = abrirAjustes);
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  abrirAba(cfg.get('chave', '') ? 'aprender' : 'conversar');
})();
