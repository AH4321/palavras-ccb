import { state } from './state.js';
import { listaVideos } from '../data/videos.js';
let modoAleatorioContinuoAtivo = false;
let ytPlayerInstance = null;
let youtubeApiPromise = null;
let wakeLock = null;
let fullscreenDoPlayerAtivo = false;
let fullscreenNativoDoPlayer = false;
async function ativarBloqueioTela() {
try {
if ('wakeLock' in navigator) {
wakeLock = await navigator.requestWakeLock('screen');
}
} catch (err) {
console.log('Erro ao ativar Wake Lock:', err);
}
}
function libertarBloqueioTela() {
if (wakeLock !== null) {
wakeLock.release().then(() => {
wakeLock = null;
});
}
}
function carregarYouTubeAPI() {
if (window.YT && window.YT.Player) {
return Promise.resolve(window.YT);
}
if (youtubeApiPromise) {
return youtubeApiPromise;
}
youtubeApiPromise = new Promise((resolve, reject) => {
let finalizado = false;
const timeout = setTimeout(() => {
if (!finalizado) {
finalizado = true;
reject(new Error('A API do YouTube demorou muito para carregar.'));
}
}, 15000);
const callbackAnterior = window.onYouTubeIframeAPIReady;
window.onYouTubeIframeAPIReady = function () {
if (typeof callbackAnterior === 'function') {
callbackAnterior();
}
if (!finalizado) {
finalizado = true;
clearTimeout(timeout);
resolve(window.YT);
}
};
});
const scriptExistente = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
if (!scriptExistente) {
const tag = document.createElement('script');
tag.src = 'https://www.youtube.com/iframe_api';
tag.async = true;
document.head.appendChild(tag);
}
return youtubeApiPromise;
}
export function initPlayer() {
carregarYouTubeAPI().catch(error => {
console.error('Erro ao carregar a API do YouTube:', error);
});
}
window.onYouTubeIframeAPIReady = function () {
// Callback global do iframe API
};
// Resumo visual sem modificar o cadastro de videos.
export function resumirTituloVideo(titulo) {
  const texto = String(titulo || '').trim();
  const data = texto.match(/^(\d{4})\s+(\d{1,2})\s+(\d{1,2})\b/);
  const dataFormatada = data ? `${data[3].padStart(2,'0')}/${data[2].padStart(2,'0')}/${data[1]}` : '';
  const trecho = texto.match(/\b(?:dom|seg|ter|qua|qui|sex|sab|sáb)\s+\d{1,2}(?:\s*\d{2})?h?(?:\d{2})?\s+(.+)$/i);
  let referencia = trecho ? trecho[1] : '';
  referencia = referencia.split(/\s+Ir(?=[A-ZÀ-Ý])/)[0].trim();
  referencia = referencia.replace(/(\d)_(\d)/g, '$1:$2');
  return { resumo: [dataFormatada, referencia].filter(Boolean).join(' - ') || texto, completo: texto };
}

export function renderizarLista(videos) {
  const playlistEl = document.getElementById('playlist');
  if (!playlistEl) return;
  playlistEl.innerHTML = '';
  let cartaoSelecionadoPorToque = null;
  videos.forEach((video, index) => {
    const videoId = video.youtubeId || video.youtubeld || video.youtube_id;
    const { resumo, completo } = resumirTituloVideo(video.title);
    const card = document.createElement('div');
    card.className = 'video-card-item';
    card.tabIndex = 0;
    card.dataset.index = String(index);
    card.setAttribute('aria-label', completo);
    const thumb = document.createElement('div');
    thumb.className = 'video-thumbnail-wrapper';
    const img = document.createElement('img');
    img.src = `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
    img.alt = '';
    img.addEventListener('error', () => {
      if (!img.dataset.fallback) {
        img.dataset.fallback = '1';
        img.src = `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/default.jpg`;
      }
    });
    thumb.appendChild(img);
    const titulo = document.createElement('div');
    titulo.className = 'video-card-title';
    const curto = document.createElement('span');
    curto.className = 'video-card-summary';
    curto.textContent = resumo;
    const inteiro = document.createElement('span');
    inteiro.className = 'video-card-full-title';
    inteiro.textContent = completo;
    titulo.append(curto, inteiro);
    card.append(thumb, titulo);

    let toquePendente = false;
    card.addEventListener('pointerdown', e => { toquePendente = e.pointerType === 'touch'; });
    card.addEventListener('touchstart', () => { toquePendente = true; }, { passive: true });
    card.addEventListener('click', e => {
      e.preventDefault();
      if (toquePendente) {
        toquePendente = false;
        if (cartaoSelecionadoPorToque !== card) {
          if (cartaoSelecionadoPorToque && cartaoSelecionadoPorToque !== card) {
            cartaoSelecionadoPorToque.classList.remove('touch-selected');
            cartaoSelecionadoPorToque.blur();
          }
          cartaoSelecionadoPorToque = card;
          card.classList.add('touch-selected');
          return;
        }
      }
      state.kbPlaylistIndex = index;
      pararModoAleatorio();
      const indexOriginal = listaVideos.findIndex(v =>
        (v.youtubeId || v.youtubeld || v.youtube_id) === videoId);
      tocarVideo(indexOriginal !== -1 ? indexOriginal : index);
    });
    playlistEl.appendChild(card);
  });
}

export function carregarPlaylist() {
// Ordena rigorosamente a lista em ordem decrescente (mais recente primeiro) baseada no título (datas)
const listaOrdenada = [...listaVideos].sort((a, b) => b.title.localeCompare(a.title));
renderizarLista(listaOrdenada);
if (listaOrdenada.length > 0) {
if (state.currentVideoIndex < 0) {
state.currentVideoIndex = 0;
state.kbPlaylistIndex = 0;
}
const playlistElement = document.getElementById('playlist');
if (playlistElement) {
playlistElement.setAttribute('tabindex', '0');
playlistElement.scrollTop = 0;
playlistElement.focus();
// Em telas de toque, a grade inicia sem cartao selecionado.
// O menu.js tambem foca a grade, mas nao seleciona um cartao.
if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
  document.querySelectorAll('#playlist .video-card-item').forEach(card => {
    card.classList.remove('kb-focus', 'touch-selected');
  });
} else {
  focarCartaoVideo(0);
}
}
}
}
export function focarCartaoVideo(index) {
const cards = document.querySelectorAll('.video-card-item');
cards.forEach((card, i) => {
if (i === index) {
card.classList.add('kb-focus');
card.scrollIntoView({
behavior: 'smooth',
block: 'nearest'
});
} else {
card.classList.remove('kb-focus');
}
});
}
export async function tocarVideo(index) {
if (!listaVideos || listaVideos.length === 0) return;
if (index < 0 || index >= listaVideos.length) return;
state.currentVideoIndex = index;
const video = listaVideos[index];
const videoId = video.youtubeId || video.youtubeld;
if (!videoId) {
console.error('Vídeo sem ID do YouTube:', video);
return;
}
// Ativa o bloqueio para evitar que o monitor/ecrã apague durante a reprodução
ativarBloqueioTela();
let playerOverlay = document.getElementById('fullscreen-player-overlay');
if (!playerOverlay) {
playerOverlay = document.createElement('div');
playerOverlay.id = 'fullscreen-player-overlay';
playerOverlay.style.cssText = `
position: fixed;
top: 0;
left: 0;
width: 100vw;
height: 100vh;
background: #000;
z-index: 9999;
display: flex;
flex-direction: column;
justify-content: center;
align-items: center;
`;
playerOverlay.innerHTML = `
<button
id="close-fullscreen-player"
style="
position: absolute;
top: 40px;
right: 25px;
background: rgba(0, 0, 0, 0.1);
color: #fff;
border: 2px solid #c59f5993;
font-size: 1.2rem;
padding: 2px 9px;
border-radius: 6px;
cursor: pointer;
z-index: 10000;
"
>
✕
</button>
<div style="position: relative; width: 100%; height: 100%;">
<div id="youtube-player-div" style="width: 100%; height: 100%;"></div>
</div>
`;
document.body.appendChild(playerOverlay);
document.getElementById('close-fullscreen-player').addEventListener('click', () => {
fecharPlayerFullscreen();
});
}
playerOverlay.style.display = 'flex';
fullscreenDoPlayerAtivo = true;
// Solicita tela cheia nativa do navegador imediatamente
if (playerOverlay.requestFullscreen) {
playerOverlay.requestFullscreen().then(() => {
  fullscreenNativoDoPlayer = document.fullscreenElement === playerOverlay;
}).catch(err => console.log('Fullscreen recusado:', err));
}
try {
await carregarYouTubeAPI();
} catch (error) {
console.error('Não foi possível carregar a API do YouTube:', error);
alert('Não foi possível carregar o player do YouTube.');
return;
}
const playerContainer = document.getElementById('youtube-player-div');
if (!playerContainer) return;
if (ytPlayerInstance && typeof ytPlayerInstance.loadVideoById === 'function') {
// Carrega o vídeo explicitamente solicitando a melhor qualidade disponível ('highres')
ytPlayerInstance.loadVideoById({
videoId: videoId,
suggestedQuality: 'highres'
});
return;
}
ytPlayerInstance = new window.YT.Player('youtube-player-div', {
height: '100%',
width: '100%',
videoId: videoId,
playerVars: {
autoplay: 1,
enablejsapi: 1,
vq: 'highres',
hd: 1,
playsinline: 0,
rel: 0
},
events: {
onReady: (event) => {
event.target.setPlaybackQuality('highres');
event.target.playVideo();
},
onStateChange: (event) => {
if (event.data === window.YT.PlayerState.BUFFERING || event.data ===
window.YT.PlayerState.PLAYING) {
if (typeof event.target.setPlaybackQuality === 'function') {
event.target.setPlaybackQuality('highres');
}
}
if (event.data === window.YT.PlayerState.ENDED) {
verificarFimDeVideoNoModoContinuo();
}
},
onError: onPlayerError
}
});
}
function onPlayerError(event) {
console.error('Erro no player do YouTube:', event.data);
if (modoAleatorioContinuoAtivo) {
setTimeout(() => {
verificarFimDeVideoNoModoContinuo();
}, 1000);
}
}
export function fecharPlayerFullscreen() {
fullscreenDoPlayerAtivo = false;
fullscreenNativoDoPlayer = false;
modoAleatorioContinuoAtivo = false;
if (typeof state !== 'undefined') {
state.modoAleatorioAtivo = false;
}
// Liberta o bloqueio da tela para o monitor voltar a gerir o consumo de energia normalmente
libertarBloqueioTela();
const playerOverlay = document.getElementById('fullscreen-player-overlay');
if (playerOverlay) {
playerOverlay.style.display = 'none';
}
if (ytPlayerInstance && typeof ytPlayerInstance.stopVideo === 'function') {
ytPlayerInstance.stopVideo();
}
if (document.fullscreenElement && document.exitFullscreen) {
document.exitFullscreen().catch(err => console.log(err));
}
const playlistElement = document.getElementById('playlist');
if (playlistElement) {
playlistElement.focus();
if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
  playlistElement.querySelectorAll('.video-card-item').forEach(card => {
    card.classList.remove('kb-focus', 'touch-selected');
  });
  // Retira foco de um cartao tocado, evitando :focus persistente no CSS.
  if (document.activeElement?.matches?.('#playlist .video-card-item')) {
    document.activeElement.blur();
  }
} else if (typeof state.kbPlaylistIndex === 'number') {
  focarCartaoVideo(state.kbPlaylistIndex);
  const cards = playlistElement.querySelectorAll('.video-card-item');
  const alvo = cards[state.kbPlaylistIndex];
  if (alvo) alvo.focus({ preventScroll: true });
}
}
}
export function iniciarVideosAleatoriosContinuos() {
if (!listaVideos || listaVideos.length === 0) return;
modoAleatorioContinuoAtivo = true;
if (typeof state !== 'undefined') {
state.modoAleatorioAtivo = true;
}
const randomIndex = Math.floor(Math.random() * listaVideos.length);
tocarVideo(randomIndex);
}
export function verificarFimDeVideoNoModoContinuo() {
if (!modoAleatorioContinuoAtivo) return;
if (!listaVideos || listaVideos.length === 0) return;
const proximoAleatorio = Math.floor(Math.random() * listaVideos.length);
setTimeout(() => {
if (modoAleatorioContinuoAtivo) {
tocarVideo(proximoAleatorio);
}
}, 300);
}
export function pararModoAleatorio() {
modoAleatorioContinuoAtivo = false;
if (typeof state !== 'undefined') {
state.modoAleatorioAtivo = false;
}
}
/*
=========
FILTRA OS VÍDEOS
============ */
export function filtrarVideos() {
const searchInput = document.getElementById('search-input');
if (!searchInput) return;
const termoBruto = searchInput.value;
const termos = termoBruto
? termoBruto
.normalize('NFD')
.replace(/[\u0300-\u036f]/g, "")
.toLowerCase()
.split(/\s+/)
: [];
// Ordena rigorosamente a lista original em ordem decrescente pelo título antes de filtrar
const listaOrdenada = [...listaVideos].sort((a, b) => b.title.localeCompare(a.title));
const listaFiltrada = listaOrdenada.filter(video => {
const tituloEl = video.title;
if (!tituloEl) return false;
const titulo = tituloEl
.normalize('NFD')
.replace(/[\u0300-\u036f]/g, "")
.toLowerCase();
const atendeTodos = termos.every((t, index) => {
if (/^\d{1,2}$/.test(t)) {
const termoAnterior = index > 0 ? termos[index - 1] : null;
if (termoAnterior && /^\d{4}$/.test(termoAnterior)) {
const regexAnoMes = new RegExp(`\\b${termoAnterior}\\s+0?${parseInt(t, 10)}\\b`);
return regexAnoMes.test(titulo);
}
if (index === termos.length - 1 && termos.length >= 3) {
const regex = new RegExp(`\\b${t}\\b(?!\\s*\\d{2})`);
return regex.test(titulo);
}
const regex = new RegExp(`\\b${t}\\b`);
return regex.test(titulo);
}
if (/^\d{4}$/.test(t)) {
if (index === termos.length - 1 && termos.length >= 3) {
const regex = new RegExp(`\\b${t}\\b(?!\\s*\\d{2})`);
return regex.test(titulo);
}
const regex = new RegExp(`\\b${t}\\b`);
return regex.test(titulo);
}
return titulo.includes(t);
});
return atendeTodos || termos.length === 0;
});
// Renderiza a lista filtrada mantendo a ordem decrescente
renderizarLista(listaFiltrada);
}

// Esc nativo encerra o fullscreen sem necessariamente gerar keydown.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && fullscreenDoPlayerAtivo && fullscreenNativoDoPlayer) {
    fecharPlayerFullscreen();
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !fullscreenDoPlayerAtivo) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  fecharPlayerFullscreen();
}, true);
