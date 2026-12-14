'use strict';
const VERSAO = '1.3.0';
const MODELO_PADRAO = 'gemini-3.8-live';
const WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
function toast(msg, ms = 3000) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms); }
const cfg = {
  get: (k, d) => { try { const v = localStorage.getItem('prof.' + k); return v === null ? d : v; } catch (_) { return d; } },
  set: (k, v) => { try { localStorage.setItem('prof.' + k, v); } catch (_) {} }
};
const hoje = () => new Date().toLocaleDateString('sv-SE');
const usoHoje = () => Number(cfg.get('uso.' + hoje(), 0));

/* ============ Telas ============ */
function mostrar(id) { $$('.tela').forEach(t => t.classList.toggle('ativa', t.id === 'tela-' + id)); window.scrollTo(0, 0); }
const escolha = { prof: cfg.get('ultimaProf', 'laurinha'), idioma: cfg.get('idioma', 'ingles'), nivel: cfg.get('nivel', 'iniciante'), tema: 'livre' };

function renderInicio() {
  $$('.prof').forEach(b => b.classList.toggle('on', b.dataset.prof === escolha.prof));
  $$('.chips').forEach(g => $$c('button', g).forEach(b => b.classList.toggle('on', b.dataset.v === escolha[g.dataset.grupo])));
  const lim = Number(cfg.get('limite', 15)); const min = Math.floor(usoHoje() / 60);
  $('#usoHoje').textContent = `Hoje: ${min} min de conversa` + (lim ? ` de ${lim}` : '');
}
// helper para $$ com contexto
function $$c(sel, el) { return [...el.querySelectorAll(sel)]; }

/* ============ Áudio ============ */
// Worklet: converte o microfone para PCM 16-bit, 16 kHz, em blocos de 100 ms
const WORKLET = `
class Captura extends AudioWorkletProcessor {
  constructor() { super(); this.razao = sampleRate / 16000; this.pos = 0; this.buf = new Int16Array(1600); this.n = 0; this.ult = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    let pos = this.pos;
    while (pos < ch.length) {
      const i = Math.floor(pos), f = pos - i;
      const a = ch[i], b = i + 1 < ch.length ? ch[i + 1] : ch[i];
      let s = a + (b - a) * f; s = Math.max(-1, Math.min(1, s));
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.buffer, [this.buf.buffer]); this.buf = new Int16Array(1600); this.n = 0; }
      pos += this.razao;
    }
    this.pos = pos - ch.length; this.ult = ch[ch.length - 1];
    return true;
  }
}
registerProcessor('captura', Captura);`;

function base64DeBytes(bytes) {
  let s = ''; const passo = 0x8000;
  for (let i = 0; i < bytes.length; i += passo) s += String.fromCharCode.apply(null, bytes.subarray(i, i + passo));
  return btoa(s);
}
function bytesDeBase64(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

/* ============ Aula (sessão Gemini Live) ============ */
const A = { ws: null, ctx: null, stream: null, node: null, pronto: false, mudo: false, fontes: new Set(), proximo: 0,
  timer: null, segundos: 0, bolhaEu: null, bolhaProf: null, wake: null, encerrando: false };

function status(t) { $('#aulaStatus').textContent = t; }
function bolha(tipo, texto) {
  const b = document.createElement('div'); b.className = 'bolha ' + tipo; b.textContent = texto;
  $('#conversa').appendChild(b); $('#conversa').scrollTop = 1e9; return b;
}
function falando(sim) { $('#aulaAvatar').classList.toggle('falando', sim); if (sim) status('Falando…'); else if (A.pronto) status(A.mudo ? 'Microfone desligado' : 'Ouvindo você…'); }

async function comecarAula() {
  const chave = cfg.get('chave', '');
  if (!chave) { toast('Cole a chave do Gemini em Ajustes primeiro'); abrirAjustes(); return; }
  const lim = Number(cfg.get('limite', 15));
  if (lim && usoHoje() >= lim * 60) { toast(`Você já usou os ${lim} min de hoje. Dá para mudar o limite em Ajustes.`, 4500); return; }

  const p = PERSONAS[escolha.prof];
  cfg.set('ultimaProf', escolha.prof); cfg.set('idioma', escolha.idioma); cfg.set('nivel', escolha.nivel);
  $('#aulaNome').textContent = p.nome; $('#aulaAvatar').textContent = p.emoji;
  $('#aulaAvatar').className = 'avatar gigante ' + escolha.prof;
  $('#conversa').innerHTML = ''; $('#cronometro').textContent = '00:00';
  Object.assign(A, { pronto: false, mudo: false, proximo: 0, segundos: 0, bolhaEu: null, bolhaProf: null, encerrando: false });
  $('#btnMudo').classList.remove('desligado'); $('#btnMudo').textContent = '🎙️';
  mostrar('aula'); status('Pedindo o microfone…');

  try {
    // Precisa acontecer dentro do toque do usuário (regra do iPhone)
    if (navigator.audioSession) { try { navigator.audioSession.type = 'play-and-record'; } catch (_) {} }
    A.ctx = new (window.AudioContext || window.webkitAudioContext)();
    await A.ctx.resume();
    A.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    await A.ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    const src = A.ctx.createMediaStreamSource(A.stream);
    A.node = new AudioWorkletNode(A.ctx, 'captura');
    const mudo = A.ctx.createGain(); mudo.gain.value = 0;
    src.connect(A.node); A.node.connect(mudo); mudo.connect(A.ctx.destination);
    A.node.port.onmessage = e => enviarAudio(e.data);
  } catch (e) {
    console.error(e);
    encerrar(e.name === 'NotAllowedError' ? 'Permita o microfone para a aula (Ajustes do iPhone › Safari › Microfone).' : 'Não consegui ligar o microfone: ' + e.message);
    return;
  }
  try { A.wake = await navigator.wakeLock.request('screen'); } catch (_) {}
  conectar(chave, p);
}

function conectar(chave, p) {
  status('Conectando…');
  const idioma = IDIOMAS[escolha.idioma];
  const vozes = { laurinha: cfg.get('vozLaurinha', PERSONAS.laurinha.vozPadrao), elisa: cfg.get('vozElisa', PERSONAS.elisa.vozPadrao) };
  const modelo = cfg.get('modelo', MODELO_PADRAO) || MODELO_PADRAO;
  const ws = new WebSocket(`${WS_BASE}?key=${encodeURIComponent(chave)}`);
  A.ws = ws;
  ws.onopen = () => {
    ws.send(JSON.stringify({ setup: {
      model: 'models/' + modelo,
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: vozes[escolha.prof] } } } },
      systemInstruction: { parts: [{ text: p.prompt(idioma, escolha.nivel, escolha.tema) + errosRecentes() }] },
      inputAudioTranscription: {}, outputAudioTranscription: {}
    } }));
  };
  ws.onmessage = async ev => {
    const txt = typeof ev.data === 'string' ? ev.data : await ev.data.text();
    let m; try { m = JSON.parse(txt); } catch (_) { return; }
    tratarMensagem(m);
  };
  ws.onerror = () => console.warn('ws erro');
  ws.onclose = ev => {
    if (A.encerrando) return;
    let motivo = ev.reason || '';
    if (/API key|API_KEY|permission|unauth/i.test(motivo)) motivo = 'Chave do Gemini inválida ou sem permissão. Confira em Ajustes.';
    else if (/not found|is not supported|model/i.test(motivo)) motivo = 'Modelo não encontrado: confira o nome em Ajustes. (' + ev.reason + ')';
    else if (/quota|exhaust|rate/i.test(motivo)) motivo = 'Limite gratuito do Gemini atingido por agora. Tente mais tarde.';
    encerrar(A.pronto ? 'A aula foi encerrada pela conexão.' + (motivo ? ' ' + motivo : '') : 'Não consegui conectar. ' + (motivo || `(código ${ev.code})`));
  };
}

function errosRecentes() {
  const r = typeof resumoErrosParaAula === 'function' ? resumoErrosParaAula(escolha.idioma) : '';
  return r ? `\n\nERROS RECENTES DO ALUNO NOS EXERCÍCIOS DO APP (frases certas que ele errou): ${r}.\nEm algum momento da aula, de forma natural, faça o aluno usar essas frases e cobre se ele errar de novo.` : '';
}

function tratarMensagem(m) {
  if (m.setupComplete) {
    A.pronto = true; status('Ouvindo você…'); $('#aulaAvatar').classList.add('ouvindo');
    A.timer = setInterval(tique, 1000);
    // Dá a deixa para a professora começar
    A.ws.send(JSON.stringify({ realtimeInput: { text: '(O aluno entrou na aula. Comece agora: apresente-se em português do Brasil e depois faça a primeira pergunta no idioma da aula.)' } }));
    return;
  }
  if (m.goAway) { bolha('sistema', 'A sessão vai acabar em instantes (limite de tempo do Google). Depois é só começar outra aula.'); }
  const sc = m.serverContent; if (!sc) return;
  if (sc.interrupted) { pararFala(); A.bolhaProf = null; }
  if (sc.inputTranscription && sc.inputTranscription.text) {
    A.bolhaProf = null;
    if (!A.bolhaEu) A.bolhaEu = bolha('eu', '');
    A.bolhaEu.textContent += sc.inputTranscription.text; $('#conversa').scrollTop = 1e9;
  }
  if (sc.outputTranscription && sc.outputTranscription.text) {
    A.bolhaEu = null;
    if (!A.bolhaProf) A.bolhaProf = bolha('prof', '');
    A.bolhaProf.textContent += sc.outputTranscription.text; $('#conversa').scrollTop = 1e9;
  }
  if (sc.modelTurn && sc.modelTurn.parts) {
    for (const part of sc.modelTurn.parts) {
      const d = part.inlineData;
      if (d && d.data && /^audio\//.test(d.mimeType || 'audio/pcm')) tocar(d.data, d.mimeType);
    }
  }
  if (sc.turnComplete) { A.bolhaProf = null; A.bolhaEu = null; }
}

function enviarAudio(buffer) {
  if (!A.pronto || A.mudo || !A.ws || A.ws.readyState !== 1) return;
  A.ws.send(JSON.stringify({ realtimeInput: { audio: { data: base64DeBytes(new Uint8Array(buffer)), mimeType: 'audio/pcm;rate=16000' } } }));
}

function tocar(b64, mime) {
  const taxa = Number(((mime || '').match(/rate=(\d+)/) || [])[1]) || 24000;
  const bytes = bytesDeBase64(b64);
  const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  const buf = A.ctx.createBuffer(1, pcm.length, taxa);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
  const src = A.ctx.createBufferSource(); src.buffer = buf; src.connect(A.ctx.destination);
  const agora = A.ctx.currentTime;
  if (A.proximo < agora + 0.02) A.proximo = agora + 0.05;
  src.start(A.proximo); A.proximo += buf.duration;
  A.fontes.add(src); falando(true);
  src.onended = () => { A.fontes.delete(src); if (!A.fontes.size) falando(false); };
}
function pararFala() { A.fontes.forEach(s => { try { s.stop(); } catch (_) {} }); A.fontes.clear(); A.proximo = 0; falando(false); }

function tique() {
  A.segundos++; cfg.set('uso.' + hoje(), usoHoje() + 1);
  if (A.segundos % 60 === 0 && typeof ganharXP === 'function') ganharXP(2);
  const mm = String(Math.floor(A.segundos / 60)).padStart(2, '0'), ss = String(A.segundos % 60).padStart(2, '0');
  $('#cronometro').textContent = `${mm}:${ss}`;
  const lim = Number(cfg.get('limite', 15));
  if (lim && usoHoje() >= lim * 60) encerrar(`Acabaram os ${lim} min de hoje. Bom trabalho! 👏`);
}

function encerrar(msg) {
  A.encerrando = true; A.pronto = false;
  clearInterval(A.timer);
  try { A.ws && A.ws.close(); } catch (_) {}
  pararFala();
  if (A.stream) A.stream.getTracks().forEach(t => t.stop());
  try { A.node && A.node.disconnect(); } catch (_) {}
  try { A.ctx && A.ctx.close(); } catch (_) {}
  try { A.wake && A.wake.release(); } catch (_) {}
  Object.assign(A, { ws: null, ctx: null, stream: null, node: null, wake: null });
  $('#aulaAvatar').classList.remove('ouvindo', 'falando');
  status('Aula encerrada');
  if (msg) { bolha('sistema', msg); toast(msg, 4500); }
}

/* ============ Ajustes ============ */
let abaAntesAjustes = 'conversar';
function voltarDosAjustes() { abrirAba(abaAntesAjustes); }
function abrirAjustes() {
  $('#cfgChave').value = cfg.get('chave', '');
  $('#cfgModelo').value = cfg.get('modelo', MODELO_PADRAO);
  $('#cfgLimite').value = cfg.get('limite', 15);
  $('#cfgProfCurso').value = cfg.get('profCurso', 'laurinha');
  $('#cfgMeta').value = cfg.get('meta', '20');
  $('#cfgVidasInf').checked = cfg.get('vidasInfinitas', '0') === '1';
  $('#cfgVozEx').checked = cfg.get('vozExercicios', '0') === '1';
  $('#cfgModoPesado').checked = cfg.get('modoPesado', '0') === '1';
  $('#cfgPalavroes').value = cfg.get('palavroes', '');
  $('#lblPalavroes').hidden = !$('#cfgModoPesado').checked;
  $('#cfgModoPesado').onchange = e => { $('#lblPalavroes').hidden = !e.target.checked; };
  $('#cfgModeloTexto').value = cfg.get('modeloTexto', '');
  abaAntesAjustes = $('.abas button.on') ? $('.abas button.on').dataset.aba : 'conversar';
  for (const [id, prof] of [['#cfgVozLaurinha', 'laurinha'], ['#cfgVozElisa', 'elisa']]) {
    const sel = $(id); sel.innerHTML = VOZES.map(v => `<option>${v}</option>`).join('');
    sel.value = cfg.get(prof === 'laurinha' ? 'vozLaurinha' : 'vozElisa', PERSONAS[prof].vozPadrao);
  }
  mostrar('ajustes');
}

/* ============ Eventos ============ */
function ligar() {
  $$('.prof').forEach(b => b.onclick = () => { escolha.prof = b.dataset.prof; renderInicio(); });
  $$('.chips').forEach(g => $$c('button', g).forEach(b => b.onclick = () => { escolha[g.dataset.grupo] = b.dataset.v; renderInicio(); }));
  $('#btnComecar').onclick = comecarAula;
  $('#btnAjustes').onclick = abrirAjustes;
  $('#btnVoltarAjustes').onclick = voltarDosAjustes;
  $('#btnSalvarAjustes').onclick = () => {
    cfg.set('chave', $('#cfgChave').value.trim());
    cfg.set('modelo', $('#cfgModelo').value.trim() || MODELO_PADRAO);
    cfg.set('limite', Math.max(0, Number($('#cfgLimite').value) || 0));
    cfg.set('vozLaurinha', $('#cfgVozLaurinha').value); cfg.set('vozElisa', $('#cfgVozElisa').value);
    cfg.set('profCurso', $('#cfgProfCurso').value); cfg.set('meta', $('#cfgMeta').value);
    cfg.set('vidasInfinitas', $('#cfgVidasInf').checked ? '1' : '0'); cfg.set('vozExercicios', $('#cfgVozEx').checked ? '1' : '0');
    cfg.set('modoPesado', $('#cfgModoPesado').checked ? '1' : '0'); cfg.set('palavroes', $('#cfgPalavroes').value.trim());
    cfg.set('modeloTexto', $('#cfgModeloTexto').value.trim());
    toast('Salvo'); voltarDosAjustes();
  };
  const sair = () => { if (A.ws || A.stream) encerrar(); abrirAba('conversar'); };
  $('#btnSair').onclick = sair;
  $('#btnEncerrar').onclick = sair;
  $('#btnMudo').onclick = () => {
    A.mudo = !A.mudo;
    $('#btnMudo').classList.toggle('desligado', A.mudo); $('#btnMudo').textContent = A.mudo ? '🔇' : '🎙️';
    if (A.mudo && A.ws && A.ws.readyState === 1) A.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    if (!A.fontes.size && A.pronto) status(A.mudo ? 'Microfone desligado' : 'Ouvindo você…');
  };
  $('#btnLegenda').onclick = () => { const c = $('#conversa').classList.toggle('oculta'); toast(c ? 'Legenda escondida — treine o ouvido!' : 'Legenda visível'); };
  // Se o app for para o fundo, encerra para não gastar minutos à toa
  document.addEventListener('visibilitychange', () => { if (document.hidden && A.ws) encerrar('Aula encerrada porque o app saiu da tela.'); });
}

(function iniciar() {
  $('#versao').textContent = VERSAO;
  ligar(); renderInicio();
  if ('serviceWorker' in navigator) (navigator.serviceWorker.controller && navigator.serviceWorker.addEventListener('controllerchange', () => { if (!window._recarregou) { window._recarregou = true; location.reload(); } }), navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })).catch(() => {});
})();
