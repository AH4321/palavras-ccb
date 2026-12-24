import { state } from './state.js';
import { listaVideos } from '../data/videos.js';

let modoAleatorioContinuoAtivo = false;
let ytPlayerInstance = null;
let youtubeApiPromise = null;
let wakeLock = null;

function escaparHtml(texto) {
  return String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const LIVROS_BIBLICOS_REGEX = [
  'Gênesis', 'Genesis', 'Êxodo', 'Exodo', 'Levítico', 'Levitico', 'Números', 'Numeros',
  'Deuteronômio', 'Deuteronomio', 'Josué', 'Josue', 'Juízes', 'Juizes', 'Rute',
  '1\\s*Samuel', '2\\s*Samuel', '1\\s*Reis', '2\\s*Reis',
  '1\\s*Crônicas', '1\\s*Cronicas', '2\\s*Crônicas', '2\\s*Cronicas',
  'Esdras', 'Neemias', 'Ester', 'Salmos', 'Provérbios', 'Proverbios',
  'Eclesiastes', 'Cantares', 'Isaías', 'Isaias', 'Jeremias', 'Lamentações', 'Lamentacoes',
  'Ezequiel', 'Daniel', 'Oséias', 'Oseias', 'Joel', 'Amós', 'Amos', 'Obadias', 'Jonas',
  'Miquéias', 'Miqueias', 'Naum', 'Habacuque', 'Sofonias', 'Ageu', 'Zacarias', 'Malaquias',
  'Mateus', 'Marcos', 'Lucas', 'João', 'Joao', 'Atos', 'Romanos',
  '1\\s*Coríntios', '1\\s*Corintios', '2\\s*Coríntios', '2\\s*Corintios',
  'Gálatas', 'Galatas', 'Efésios', 'Efesios', 'Filipenses', 'Colossenses',
  '1\\s*Tessalonicenses', '2\\s*Tessalonicenses',
  '1\\s*Timóteo', '1\\s*Timoteo', '2\\s*Timóteo', '2\\s*Timoteo',
  'Tito', 'Filemom', 'Hebreus', 'Tiago',
  '1\\s*Pedro', '2\\s*Pedro', '1\\s*João', '1\\s*Joao', '2\\s*João', '2\\s*Joao', '3\\s*João', '3\\s*Joao',
  'Judas', 'Apocalipse',
  'Jó', 'Jo'
].join('|');

function destacarReferenciasBiblicas(titulo) {
  const seguro = escaparHtml(titulo);
  const placeholders = [];

  const guardarDestaque = (conteudo, classeExtra = '') => {
    const token = `\u0000REF${placeholders.length}\u0000`;
    const classes = classeExtra ? `video-ref-destaque ${classeExtra}` : 'video-ref-destaque';
    placeholders.push(`<span class="${classes}">${conteudo}</span>`);
    return token;
  };

  // Livro + capítulo e versículo (aceita _, :, ., -, – e intervalos tipo 13_22-24 ou 13_22_24)
  const regexLivroRef = new RegExp(
    `(?<![A-Za-zÀ-ÿ0-9])(${LIVROS_BIBLICOS_REGEX})(?![A-Za-zÀ-ÿ0-9])(?:\\s+(\\d{1,3}(?:[:._]\\d{1,3}(?:[-–_:.,]\\d{1,3})*)?))?`,
    'gi'
  );

  let texto = seguro.replace(regexLivroRef, (_, livro, capVers) => {
    const livroHtml = `<span class="video-ref-livro">${livro}</span>`;
    const refHtml = capVers ? ` <span class="video-ref-capvers">${capVers}</span>` : '';
    return guardarDestaque(`${livroHtml}${refHtml}`, 'video-ref-livro-grupo');
  });

  // Referências numéricas soltas sem nome de livro (ex.: 13_22, 3:16, cap. 13, vers. 22)
  texto = texto.replace(
    /(?<![A-Za-zÀ-ÿ0-9\u0000])(\d{1,3}[:._]\d{1,3}(?:[-–_:.,]\d{1,3})?|\b(?:cap\.?|capítulo|capitulo|vers\.?|versículo|versiculo)\s*\d{1,3}(?:[-–_:.,]\d{1,3})?)(?![A-Za-zÀ-ÿ0-9\u0000])/gi,
    (trecho) => guardarDestaque(trecho, 'video-ref-num')
  );

  return texto.replace(/\u0000REF(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] || '');
}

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
  carregarYouTubeAPI().catch((error) => {
    console.error('Erro ao carregar a API do YouTube:', error);
  });
}

export function renderizarLista(videos) {
  const playlistEl = document.getElementById('playlist');
  if (!playlistEl) return;
  playlistEl.innerHTML = '';

  videos.forEach((video, index) => {
    const videoId = video.youtubeId || video.youtubeld;
    const card = document.createElement('div');
    card.className = 'video-card-item';
    card.setAttribute('tabindex', '0');
    card.setAttribute('data-index', index);

    const thumbUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    const tituloSeguro = escaparHtml(video.title);
    const tituloFormatado = destacarReferenciasBiblicas(video.title);

    card.innerHTML = `
      <div class="video-thumbnail-wrapper">
        <img src="${thumbUrl}" alt="${tituloSeguro}"
             onerror="this.src='https://img.youtube.com/vi/${videoId}/default.jpg'">
      </div>
      <div class="video-card-title">${tituloFormatado}</div>
    `;

    card.addEventListener('click', (e) => {
      e.preventDefault();
      state.kbPlaylistIndex = index;
      pararModoAleatorio();
      const indexOriginal = listaVideos.findIndex((v) => (v.youtubeId || v.youtubeld) === videoId);
      if (indexOriginal !== -1) {
        tocarVideo(indexOriginal);
      } else {
        tocarVideo(index);
      }
    });

    playlistEl.appendChild(card);
  });
}

export function carregarPlaylist() {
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
      focarCartaoVideo(0);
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
        X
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

  if (playerOverlay.requestFullscreen) {
    playerOverlay.requestFullscreen().catch((err) => console.log('Fullscreen recusado:', err));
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
        if (
          event.data === window.YT.PlayerState.BUFFERING ||
          event.data === window.YT.PlayerState.PLAYING
        ) {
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
  modoAleatorioContinuoAtivo = false;
  if (typeof state !== 'undefined') {
    state.modoAleatorioAtivo = false;
  }
  libertarBloqueioTela();

  const playerOverlay = document.getElementById('fullscreen-player-overlay');
  if (playerOverlay) {
    playerOverlay.style.display = 'none';
  }

  if (ytPlayerInstance && typeof ytPlayerInstance.stopVideo === 'function') {
    ytPlayerInstance.stopVideo();
  }

  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch((err) => console.log(err));
  }

  const playlistElement = document.getElementById('playlist');
  if (playlistElement) {
    playlistElement.focus();
    if (typeof state.kbPlaylistIndex === 'number') {
      focarCartaoVideo(state.kbPlaylistIndex);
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

export function filtrarVideos() {
  const searchInput = document.getElementById('search-input');
  if (!searchInput) return;

  const termoBruto = searchInput.value;
  const termos = termoBruto
    ? termoBruto
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .split(/\s+/)
    : [];

  const listaOrdenada = [...listaVideos].sort((a, b) => b.title.localeCompare(a.title));
  const listaFiltrada = listaOrdenada.filter((video) => {
    const tituloEl = video.title;
    if (!tituloEl) return false;

    const titulo = tituloEl
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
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

  renderizarLista(listaFiltrada);
}