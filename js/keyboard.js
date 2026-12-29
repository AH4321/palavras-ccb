/*
 * GESTOR DE NAVEGAÇÃO POR TECLADO E CONTROLE USB
 */
import { state } from "./state.js";
import { listaVideos } from "../data/videos.js";
import { fecharPlayerFullscreen } from "./player.js";
import { voltarParaMenu, voltarParaAdminMenu } from "./menu.js";

const CONTROLE_ZONA_MORTA = 0.55;
const CONTROLE_INTERVALO_REPETICAO_MS = 190;

let controleLoopId = null;
let ultimoComandoControle = {};
let ultimoModuloChave = "";

function estaVisivel(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function obterIdVideo(video) {
  return video ? (video.youtubeId || video.youtube_id || "") : "";
}

function obterListaOrdenadaVideos() {
  return [...listaVideos].sort((a, b) => b.title.localeCompare(a.title));
}

function obterListaExibidaVideos() {
  const searchBox = document.getElementById("search-input");
  const termoBruto = searchBox ? searchBox.value : "";
  const termos = termoBruto
    ? termoBruto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .filter(Boolean)
    : [];
  const listaOrdenada = obterListaOrdenadaVideos();
  if (termos.length === 0) return listaOrdenada;
  return listaOrdenada.filter((video) => {
    const tit = (video.title || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return termos.every((t) => tit.includes(t));
  });
}

function limparDestaqueKb() {
  document.querySelectorAll(".kb-focus").forEach((el) => el.classList.remove("kb-focus"));
}

function aplicarFocoComDestaque(el, opcoes = {}) {
  if (!el) return;
  limparDestaqueKb();
  el.focus({ preventScroll: Boolean(opcoes.preventScroll) });
  el.classList.add("kb-focus");
  if (opcoes.scrollIntoView) {
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function focarPrimeiroCartaoVisivel(listaExibida) {
  const cards = document.querySelectorAll("#playlist .video-card-item");
  if (!cards.length) return;
  state.kbPlaylistIndex = 0;
  aplicarFocoComDestaque(cards[0], { scrollIntoView: true });
}

function obterModuloAtivo() {
  const biblia = document.getElementById("biblia-container");
  if (estaVisivel(biblia)) {
    const telaAtiva = biblia.querySelector(".biblia-tela.ativa") || biblia;
    return { modulo: "biblia", raiz: telaAtiva };
  }
  const hinos = document.getElementById("hinos-container");
  if (estaVisivel(hinos)) {
    const telaAtiva = hinos.querySelector(".hinos-tela.ativa") || hinos;
    return { modulo: "hinos", raiz: telaAtiva };
  }
  return null;
}

function obterItensFocaveis(raiz) {
  if (!raiz) return [];
  const seletor = [
    "button:not(:disabled)",
    "input:not(:disabled)",
    ".btn-livro-compacto",
    ".btn-capitulo-card",
    ".btn-capitulo",
    ".hino-card-btn",
    ".hino-frase-card",
    ".busca-ref-link"
  ].join(", ");

  return Array.from(raiz.querySelectorAll(seletor)).filter((el) => {
    if (el.closest('[style*="display: none"]')) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== "none" &&
      style.visibility !== "hidden"
    );
  });
}

function garantirFocoInicialModulo(moduloInfo) {
  if (!moduloInfo) {
    ultimoModuloChave = "";
    return;
  }
  const chave = `${moduloInfo.modulo}:${moduloInfo.raiz.id || ""}`;
  if (chave === ultimoModuloChave) return;
  ultimoModuloChave = chave;

  const emLeituraBiblia =
    moduloInfo.modulo === "biblia" && moduloInfo.raiz.id === "tela-leitura";
  const emLeituraHinos =
    moduloInfo.modulo === "hinos" && moduloInfo.raiz.id === "hinos-tela-leitura";
  if (emLeituraBiblia || emLeituraHinos) return;

  const ativo = document.activeElement;
  if (ativo && moduloInfo.raiz.contains(ativo) && ativo !== document.body) {
    ativo.classList.add("kb-focus");
    return;
  }
  const itens = obterItensFocaveis(moduloInfo.raiz);
  const alvo = itens.find((el) => el.tagName !== "INPUT") || itens[0];
  if (alvo) {
    aplicarFocoComDestaque(alvo, { preventScroll: true });
  }
}

// Nas listas da Biblia e do Hinario, as setas laterais percorrem os cartoes
// em ordem, inclusive quando o foco comeca no botao Menu do cabecalho.
// Navegacao lateral no cabecalho: Menu <-> busca/controles.
function moverHorizontalCabecalho(moduloInfo, direcao) {
  const raiz = moduloInfo?.raiz;
  const ativo = document.activeElement;
  const cabecalho = raiz?.querySelector("header");
  if (!cabecalho || !cabecalho.contains(ativo)) return false;
  const itens = obterItensFocaveis(cabecalho);
  if (itens.length < 2) return false;
  const indice = itens.indexOf(ativo);
  if (indice < 0) return false;
  const passo = direcao === "ArrowRight" ? 1 : -1;
  const proximo = (indice + passo + itens.length) % itens.length;
  aplicarFocoComDestaque(itens[proximo], { scrollIntoView: true });
  return true;
}
function moverHorizontalNaLista(moduloInfo, direcao) {
  const raiz = moduloInfo?.raiz;
  if (!raiz) return false;
  const leitura = raiz.id === "tela-leitura" || raiz.id === "hinos-tela-leitura";
  if (leitura) return false;
  const area = raiz.querySelector("main");
  if (!area) return false;
  const cartoes = Array.from(area.querySelectorAll(
    ".btn-livro-compacto, .btn-capitulo-card, .hino-card-btn, .hino-frase-card, .busca-ref-link"
  )).filter(estaVisivel);
  if (!cartoes.length) return false;
  const atual = document.activeElement;
  const indice = cartoes.indexOf(atual);
  let proximo;
  if (indice < 0) proximo = direcao === "ArrowLeft" ? cartoes.length - 1 : 0;
  else proximo = (indice + (direcao === "ArrowRight" ? 1 : -1) + cartoes.length) % cartoes.length;
  aplicarFocoComDestaque(cartoes[proximo], { scrollIntoView: true });
  return true;
}
function moverFocoDirecional(raiz, direcao) {
  const itens = obterItensFocaveis(raiz);
  if (!itens.length) return false;

  const atual = document.activeElement;
  const idxAtual = itens.indexOf(atual);
  if (idxAtual === -1) {
    const alvo = itens.find((el) => el.tagName !== "INPUT") || itens[0];
    aplicarFocoComDestaque(alvo, { scrollIntoView: true });
    return true;
  }

  const rectAtual = atual.getBoundingClientRect();
  const cx = rectAtual.left + rectAtual.width / 2;
  const cy = rectAtual.top + rectAtual.height / 2;

  let melhor = null;
  let melhorPontuacao = Infinity;

  for (let i = 0; i < itens.length; i++) {
    if (i === idxAtual) continue;
    const r = itens[i].getBoundingClientRect();
    const dx = r.left + r.width / 2 - cx;
    const dy = r.top + r.height / 2 - cy;

    let valido = false;
    let dist = 0;
    let desalinho = 0;

    if (direcao === "ArrowRight") {
      valido = dx > 6;
      dist = dx;
      desalinho = Math.abs(dy);
    } else if (direcao === "ArrowLeft") {
      valido = dx < -6;
      dist = -dx;
      desalinho = Math.abs(dy);
    } else if (direcao === "ArrowDown") {
      valido = dy > 6;
      dist = dy;
      desalinho = Math.abs(dx);
    } else if (direcao === "ArrowUp") {
      valido = dy < -6;
      dist = -dy;
      desalinho = Math.abs(dx);
    }

    if (!valido) continue;
    const pontuacao = dist + desalinho * 2.2;
    if (pontuacao < melhorPontuacao) {
      melhorPontuacao = pontuacao;
      melhor = itens[i];
    }
  }

  if (melhor) {
    aplicarFocoComDestaque(melhor, { scrollIntoView: true });
    return true;
  }
  return false;
}

function obterAreaLeituraAtiva() {
  const telaBibliaLeitura = document.getElementById("tela-leitura");
  const bibliaArea = document.getElementById("biblia-leitura");
  if (bibliaArea && telaBibliaLeitura?.classList.contains("ativa")) {
    return { modulo: "biblia", area: bibliaArea };
  }
  const telaHinosLeitura = document.getElementById("hinos-tela-leitura");
  const hinosArea = document.getElementById("hinos-area-leitura");
  if (hinosArea && telaHinosLeitura?.classList.contains("ativa")) {
    return { modulo: "hinos", area: hinosArea };
  }
  return null;
}

function rolarAreaLeitura(deltaY) {
  const leitura = obterAreaLeituraAtiva();
  if (!leitura?.area) return false;
  leitura.area.scrollBy({ top: deltaY, behavior: "smooth" });
  return true;
}

function tratarEscape(e) {
  const playerOverlay = document.getElementById("fullscreen-player-overlay");
  if (estaVisivel(playerOverlay)) {
    e?.preventDefault();
    e?.stopImmediatePropagation();
    fecharPlayerFullscreen();
    return true;
  }

  const formVideos = document.getElementById("admin-form-overlay");
  const formSenhas = document.getElementById("admin-passwords-overlay");
  if (estaVisivel(formVideos) || estaVisivel(formSenhas)) {
    e?.preventDefault();
    e?.stopImmediatePropagation();
    voltarParaAdminMenu();
    return true;
  }

  const adminMenu = document.getElementById("admin-menu-overlay");
  const adminAuth = document.getElementById("admin-auth-overlay");
  const placeholder = document.getElementById("placeholder-overlay");
  if (estaVisivel(adminMenu) || estaVisivel(adminAuth) || estaVisivel(placeholder)) {
    e?.preventDefault();
    e?.stopImmediatePropagation();
    voltarParaMenu();
    window.history.replaceState({ page: "main" }, "", "");
    return true;
  }

  const appContainer = document.getElementById("app-container");
  if (estaVisivel(appContainer)) {
    const searchBox = document.getElementById("search-input");
    if (document.activeElement === searchBox && searchBox && searchBox.value.trim() !== "") {
      e?.preventDefault();
      e?.stopImmediatePropagation();
      searchBox.value = "";
      searchBox.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    e?.preventDefault();
    e?.stopImmediatePropagation();
    voltarParaMenu();
    window.history.replaceState({ page: "main" }, "", "");
    return true;
  }

  const bibliaContainer = document.getElementById("biblia-container");
  if (estaVisivel(bibliaContainer)) {
    e?.preventDefault();
    e?.stopImmediatePropagation();
    const telaLeitura = document.getElementById("tela-leitura");
    const telaCapitulos = document.getElementById("tela-capitulos");
    const telaBusca = document.getElementById("tela-resultados-busca");
    if (telaLeitura?.classList.contains("ativa")) {
      document.getElementById("btn-voltar-capitulos")?.click();
    } else if (telaCapitulos?.classList.contains("ativa") || telaBusca?.classList.contains("ativa")) {
      document.getElementById("btn-voltar-livros")?.click();
    } else {
      voltarParaMenu();
      window.history.replaceState({ page: "main" }, "", "");
    }
    return true;
  }

  const hinosContainer = document.getElementById("hinos-container");
  if (estaVisivel(hinosContainer)) {
    e?.preventDefault();
    e?.stopImmediatePropagation();
    const telaLeitura = document.getElementById("hinos-tela-leitura");
    if (telaLeitura?.classList.contains("ativa")) {
      document.getElementById("btn-hinos-voltar-lista")?.click();
    } else {
      voltarParaMenu();
      window.history.replaceState({ page: "main" }, "", "");
    }
    return true;
  }

  return false;
}

function lerHatSwitch(axisVal) {
  if (typeof axisVal !== "number" || Number.isNaN(axisVal) || axisVal > 1.2) {
    return { up: false, down: false, left: false, right: false };
  }
  return {
    up: axisVal <= -0.7 || (axisVal > 0.7 && axisVal < 1.1),
    right: axisVal >= -0.6 && axisVal <= -0.2,
    down: axisVal >= 0.0 && axisVal <= 0.4,
    left: axisVal >= 0.6 && axisVal <= 1.0
  };
}

function executarComandoControle(acao) {
  const ativo = document.activeElement;
  const emInput = ativo && (ativo.tagName === "INPUT" || ativo.tagName === "TEXTAREA");
  if (acao === "back" && emInput) {
    ativo.blur();
    return;
  }

  const moduloInfo = obterModuloAtivo();
  if (moduloInfo) {
    garantirFocoInicialModulo(moduloInfo);
    const leitura = obterAreaLeituraAtiva();
    const focoAtual = document.activeElement;
    const focoNoHeader = focoAtual && moduloInfo.raiz.querySelector("header")?.contains(focoAtual);

    if (acao === "up") {
      if (leitura && !focoNoHeader && leitura.area.scrollTop > 12) {
        rolarAreaLeitura(-220);
        return;
      }
      moverFocoDirecional(moduloInfo.raiz, "ArrowUp");
      return;
    }
    if (acao === "down") {
      if (leitura && !focoNoHeader && !moverFocoDirecional(moduloInfo.raiz, "ArrowDown")) {
        rolarAreaLeitura(220);
      }
      return;
    }
    if (acao === "left" || acao === "right") {
      const direcao = acao === "left" ? "ArrowLeft" : "ArrowRight";
      if (!moverHorizontalCabecalho(moduloInfo, direcao) &&
          !moverHorizontalNaLista(moduloInfo, direcao)) {
        moverFocoDirecional(moduloInfo.raiz, direcao);
      }
      return;
    }
    if (acao === "ok") {
      if (ativo && moduloInfo.raiz.contains(ativo) && ativo !== document.body) {
        if (emInput) moverFocoDirecional(moduloInfo.raiz, "ArrowDown");
        else ativo.click();
      } else {
        const itens = obterItensFocaveis(moduloInfo.raiz);
        const alvo = itens.find((el) => el.tagName !== "INPUT") || itens[0];
        if (alvo) {
          aplicarFocoComDestaque(alvo);
          alvo.click();
        }
      }
      return;
    }
    if (acao === "back") {
      tratarEscape(null);
      return;
    }
  }

  const mapaTecla = {
    up: "ArrowUp",
    down: "ArrowDown",
    left: "ArrowLeft",
    right: "ArrowRight",
    ok: "Enter",
    back: "Escape",
    prev: "PageUp",
    next: "PageDown"
  };
  const key = mapaTecla[acao];
  if (key) {
    document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  }
}

function lerControleUSB() {
  const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = Array.from(gamepads).find((pad) => pad && pad.connected);

  if (gp) {
    const agora = performance.now();
    const hat = lerHatSwitch(gp.axes?.[9]);
    const comandos = [
      { id: "up", ativo: Boolean(gp.buttons?.[12]?.pressed) || (gp.axes?.[1] ?? 0) < -CONTROLE_ZONA_MORTA || hat.up },
      { id: "down", ativo: Boolean(gp.buttons?.[13]?.pressed) || (gp.axes?.[1] ?? 0) > CONTROLE_ZONA_MORTA || hat.down },
      { id: "left", ativo: Boolean(gp.buttons?.[14]?.pressed) || (gp.axes?.[0] ?? 0) < -CONTROLE_ZONA_MORTA || hat.left },
      { id: "right", ativo: Boolean(gp.buttons?.[15]?.pressed) || (gp.axes?.[0] ?? 0) > CONTROLE_ZONA_MORTA || hat.right },
      { id: "ok", ativo: Boolean(gp.buttons?.[0]?.pressed) || Boolean(gp.buttons?.[2]?.pressed) },
      { id: "back", ativo: Boolean(gp.buttons?.[1]?.pressed) || Boolean(gp.buttons?.[3]?.pressed) || Boolean(gp.buttons?.[8]?.pressed) },
      // Botoes laterais nao executam a troca de capitulos ou hinos.
    ];

    for (const cmd of comandos) {
      if (!cmd.ativo) {
        ultimoComandoControle[cmd.id] = 0;
        continue;
      }
      const anterior = ultimoComandoControle[cmd.id] || 0;
      // OK exige um novo pressionamento, nunca repete enquanto estiver segurado.
      if (cmd.id === "ok" && anterior !== 0) continue;
      if (cmd.id === "ok" || agora - anterior >= CONTROLE_INTERVALO_REPETICAO_MS) {
        ultimoComandoControle[cmd.id] = agora;
        executarComandoControle(cmd.id);
      }
    }
  }
  controleLoopId = window.requestAnimationFrame(lerControleUSB);
}

function iniciarControleUSB() {
  if (controleLoopId !== null || typeof navigator.getGamepads !== "function") return;
  window.addEventListener("gamepadconnected", () => {
    if (controleLoopId === null) {
      controleLoopId = window.requestAnimationFrame(lerControleUSB);
    }
  });
  controleLoopId = window.requestAnimationFrame(lerControleUSB);
}

// Navegação na tela Gerenciar Vídeos, incluindo resultados da busca.
function navegarGerenciadorVideos(tecla) {
  const painel = document.getElementById("admin-form-overlay");
  if (!estaVisivel(painel)) return false;
  const atual = document.activeElement;
  const campoTexto = atual && (atual.tagName === "INPUT" || atual.tagName === "TEXTAREA");
  // A seta direita do campo vai ao botão de limpar; esquerda retorna ao campo.
  const paresLimpeza = [
    ["gh-token-videos", "clear-gh-token-videos"],
    ["new-video-title", "clear-video-title"],
    ["new-video-url", "clear-video-url"],
    ["admin-video-search", "admin-search-clear"]
  ];
  if (tecla === "ArrowRight" && campoTexto) {
    const par = paresLimpeza.find(([campo]) => atual.id === campo);
    if (par) {
      const limpar = document.getElementById(par[1]);
      if (limpar && !limpar.disabled) { aplicarFocoComDestaque(limpar); return true; }
    }
  }
  if (tecla === "ArrowLeft") {
    const par = paresLimpeza.find(([, limpar]) => atual?.id === limpar);
    if (par) { aplicarFocoComDestaque(document.getElementById(par[0])); return true; }
  }
  if (campoTexto && (tecla === "ArrowLeft" || tecla === "ArrowRight")) return false;
  const itens = Array.from(painel.querySelectorAll('button, input:not([type="hidden"]), #admin-video-list .admin-video-item'))
    .filter(el => !el.disabled && estaVisivel(el) &&
      !(el.matches('.admin-video-item') && el.textContent.startsWith('Nenhum vídeo')));
  itens.filter(el => el.matches('.admin-video-item')).forEach(el => { el.tabIndex = 0; });
  if (tecla === "Enter") {
    if (atual && painel.contains(atual) && !campoTexto && itens.includes(atual)) {
      atual.click();
      return true;
    }
    return false;
  }
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(tecla)) return false;
  if (!itens.length) return false;
  const indice = itens.indexOf(atual);
  const passo = tecla === "ArrowUp" || tecla === "ArrowLeft" ? -1 : 1;
  const proximo = indice < 0 ? 0 : (indice + passo + itens.length) % itens.length;
  aplicarFocoComDestaque(itens[proximo], { scrollIntoView: true });
  return true;
}

// Navegação exclusiva do menu inicial do administrador.
function navegarMenuAdmin(tecla) {
  const painel = document.getElementById("admin-menu-overlay");
  if (!estaVisivel(painel)) return false;
  const botoes = ["btn-gerenciar-videos", "btn-alterar-senhas", "btn-admin-voltar"]
    .map(id => document.getElementById(id)).filter(btn => btn && !btn.disabled && estaVisivel(btn));
  if (!botoes.length) return false;
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"].includes(tecla)) return false;
  const atual = botoes.indexOf(document.activeElement);
  if (tecla === "Enter") {
    if (atual >= 0) botoes[atual].click();
    else aplicarFocoComDestaque(botoes[0]);
    return true;
  }
  const passo = (tecla === "ArrowUp" || tecla === "ArrowLeft") ? -1 : 1;
  const proximo = atual < 0 ? 0 : (atual + passo + botoes.length) % botoes.length;
  aplicarFocoComDestaque(botoes[proximo]);
  return true;
}

export function inicializarTeclado() {
  iniciarControleUSB();

  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.repeat) { e.preventDefault(); return; }
    if (e.key === "Escape" && tratarEscape(e)) return;
    // Prioriza o gerenciador aberto sobre o menu administrativo ao fundo.
    if (navegarGerenciadorVideos(e.key)) { e.preventDefault(); return; }
    if (!estaVisivel(document.getElementById("admin-form-overlay")) && navegarMenuAdmin(e.key)) {
      e.preventDefault(); return;
    }

    const loginOverlay = document.getElementById("login-overlay");
    if (estaVisivel(loginOverlay)) return;

    const elAtivo = document.activeElement;
    const emCampoTexto =
      elAtivo &&
      (elAtivo.tagName === "INPUT" || elAtivo.tagName === "TEXTAREA") &&
      elAtivo.id !== "search-input";

    // Em campos de busca da Biblia/Hinario, as setas laterais mudam o foco.
    // Home e End continuam editando o texto normalmente.
    if (emCampoTexto && (e.key === "Home" || e.key === "End")) return;

    const moduloInfo = obterModuloAtivo();
    if (moduloInfo) {
      garantirFocoInicialModulo(moduloInfo);
      const leitura = obterAreaLeituraAtiva();
      const focoNoHeader = elAtivo && moduloInfo.raiz.querySelector("header")?.contains(elAtivo);

      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        if (leitura && !focoNoHeader) {
          e.preventDefault();
          if (e.key === "ArrowUp" && leitura.area.scrollTop <= 12) {
            moverFocoDirecional(moduloInfo.raiz, "ArrowUp");
          } else {
            rolarAreaLeitura(e.key === "ArrowDown" ? 220 : -220);
          }
          return;
        }
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (leitura) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!moverHorizontalCabecalho(moduloInfo, e.key)) {
            moverFocoDirecional(moduloInfo.raiz, e.key);
          }
          return;
        }
      }
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const moveu = (e.key === "ArrowLeft" || e.key === "ArrowRight")
          ? moverHorizontalCabecalho(moduloInfo, e.key) || moverHorizontalNaLista(moduloInfo, e.key) || moverFocoDirecional(moduloInfo.raiz, e.key)
          : moverFocoDirecional(moduloInfo.raiz, e.key);
        // Se o foco estiver no Menu e nao houver item lateral, entrar na grade.
        if (!moveu && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          const area = moduloInfo.raiz.querySelector("main");
          const itens = obterItensFocaveis(area);
          const alvo = itens.find(el => el.tagName !== "INPUT");
          if (alvo) aplicarFocoComDestaque(alvo, { scrollIntoView: true });
        }
      }
      return;
    }

    ultimoModuloChave = "";

    const appContainer = document.getElementById("app-container");
    if (estaVisivel(appContainer)) {
      const searchBox = document.getElementById("search-input");
      const listaExibida = obterListaExibidaVideos();
      const gridContainer = document.getElementById("playlist");
      let colunas = 4;
      if (gridContainer) {
        const colTemplate = window.getComputedStyle(gridContainer).getPropertyValue("grid-template-columns");
        colunas = colTemplate ? colTemplate.split(" ").filter(Boolean).length : 4;
      }
      const itensPorPagina = colunas * 3;

      if (e.key === "Home" && listaExibida.length > 0) { e.preventDefault(); state.kbPlaylistIndex = 0; focarPrimeiroCartaoVisivel(listaExibida); return; }
      if (e.key === "End" && listaExibida.length > 0) { e.preventDefault(); state.kbPlaylistIndex = listaExibida.length - 1; aplicarFocoComDestaque(document.querySelectorAll("#playlist .video-card-item")[state.kbPlaylistIndex], { scrollIntoView: true }); return; }
      if (e.key === "PageDown" && listaExibida.length > 0) { e.preventDefault(); state.kbPlaylistIndex = Math.min(listaExibida.length - 1, state.kbPlaylistIndex + itensPorPagina); aplicarFocoComDestaque(document.querySelectorAll("#playlist .video-card-item")[state.kbPlaylistIndex], { scrollIntoView: true }); return; }
      if (e.key === "PageUp" && listaExibida.length > 0) { e.preventDefault(); state.kbPlaylistIndex = Math.max(0, state.kbPlaylistIndex - itensPorPagina); aplicarFocoComDestaque(document.querySelectorAll("#playlist .video-card-item")[state.kbPlaylistIndex], { scrollIntoView: true }); return; }

      const btnRandom = document.getElementById("btn-random-videos");
      const btnMenu = document.getElementById("btn-app-back");

      if (elAtivo === searchBox) {
        if (e.key === "ArrowDown") { e.preventDefault(); focarPrimeiroCartaoVisivel(listaExibida); }
        else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); aplicarFocoComDestaque(btnMenu); }
        else if (e.key === "ArrowRight") { e.preventDefault(); aplicarFocoComDestaque(btnRandom); }
        return;
      }
      if (elAtivo === btnRandom) {
        if (e.key === "ArrowDown") { e.preventDefault(); focarPrimeiroCartaoVisivel(listaExibida); }
        else if (["ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) { e.preventDefault(); aplicarFocoComDestaque(searchBox); }
        else if (e.key === "Enter") { e.preventDefault(); btnRandom?.click(); }
        return;
      }
      if (elAtivo === btnMenu) {
        if (e.key === "ArrowRight") { e.preventDefault(); aplicarFocoComDestaque(searchBox); }
        else if (e.key === "ArrowDown") { e.preventDefault(); focarPrimeiroCartaoVisivel(listaExibida); }
        else if (e.key === "Enter") { e.preventDefault(); btnMenu?.click(); }
        return;
      }

      const cards = Array.from(document.querySelectorAll("#playlist .video-card-item"));
      const indiceFocado = cards.indexOf(document.activeElement);
      if (indiceFocado >= 0) state.kbPlaylistIndex = indiceFocado;
      const focarIndice = (indice) => {
        if (!cards.length) return;
        const novo = Math.max(0, Math.min(cards.length - 1, indice));
        state.kbPlaylistIndex = novo;
        aplicarFocoComDestaque(cards[novo], { scrollIntoView: true });
      };
      if (e.key === "ArrowRight" && cards.length) {
        e.preventDefault(); focarIndice((state.kbPlaylistIndex + 1) % cards.length);
      } else if (e.key === "ArrowLeft" && cards.length) {
        e.preventDefault(); focarIndice((state.kbPlaylistIndex - 1 + cards.length) % cards.length);
      } else if (e.key === "ArrowDown" && cards.length) {
        e.preventDefault(); focarIndice(state.kbPlaylistIndex + colunas);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const novoIndex = state.kbPlaylistIndex - colunas;
        if (novoIndex < 0) aplicarFocoComDestaque(btnRandom || searchBox);
        else focarIndice(novoIndex);
      } else if (e.key === "Enter" && cards[state.kbPlaylistIndex]) {
        e.preventDefault(); cards[state.kbPlaylistIndex].click();
      }
      return;
    }

    const menuOverlay = document.getElementById("menu-overlay");
    if (!estaVisivel(menuOverlay)) return;

    const botoesAtivos = Array.from(
      document.querySelectorAll('#menu-overlay button:not([style*="display: none"]), .btn-config-flutuante')
    ).filter((btn) => {
      const rect = btn.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });

    if (botoesAtivos.length > 0) {
      let currentIndex = botoesAtivos.indexOf(elAtivo);
      if (currentIndex === -1) {
        const btnPalavras = document.getElementById("btn-menu-palavras");
        const idxPalavras = btnPalavras ? botoesAtivos.indexOf(btnPalavras) : -1;
        currentIndex = idxPalavras !== -1 ? idxPalavras : 0;
      }

      const btnConfig = document.getElementById("btn-menu-configuracao");
      if (elAtivo === btnConfig && e.key === "ArrowUp") {
        e.preventDefault();
        const botoesCentrais = document.querySelectorAll('#menu-overlay .menu-grid button:not([style*="display: none"])');
        if (botoesCentrais.length > 0) aplicarFocoComDestaque(botoesCentrais[botoesCentrais.length - 1]);
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        currentIndex = (currentIndex + 1) % botoesAtivos.length;
        aplicarFocoComDestaque(botoesAtivos[currentIndex]);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        currentIndex = (currentIndex - 1 + botoesAtivos.length) % botoesAtivos.length;
        aplicarFocoComDestaque(botoesAtivos[currentIndex]);
      } else if (e.key === "Enter") {
        e.preventDefault();
        document.activeElement?.click();
      }
    }
  });
}

export const initKeyboard = inicializarTeclado;

export function focarMenuPrincipal() {
  ultimoModuloChave = "";
  const menuOverlay = document.getElementById("menu-overlay");
  if (!menuOverlay) return;
  const btnPalavras = document.getElementById("btn-menu-palavras") || menuOverlay.querySelector("button");
  if (btnPalavras) {
    state.menuFocusIndex = 0;
    aplicarFocoComDestaque(btnPalavras, { preventScroll: true });
  }
}

export function focarAdminMenu() {
  const adminMenuOverlay = document.getElementById("admin-menu-overlay");
  const primeiroBotao = adminMenuOverlay?.querySelector("button");
  if (primeiroBotao) aplicarFocoComDestaque(primeiroBotao);
}

