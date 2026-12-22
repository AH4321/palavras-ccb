/* ==========================================
   GESTOR DE NAVEGAÇÃO POR TECLADO E CONTROLE USB
   ========================================== */
import { state } from "./state.js";
import { listaVideos } from "../data/videos.js";
import { tocarVideo, focarCartaoVideo, fecharPlayerFullscreen } from "./player.js";
import { voltarParaMenu, voltarParaAdminMenu } from "./menu.js";

const GAMEPAD_DEADZONE = 0.55;
const GAMEPAD_REPEAT_DELAY_MS = 180;

let gamepadLoopId = null;
let ultimoDisparoGamepad = {};
let ultimoModuloChave = "";

function estaVisivel(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function obterIdVideo(video) {
  return video ? (video.youtubeId || video.youtubeld || "") : "";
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
  if (!listaExibida || listaExibida.length === 0) return;
  const cards = document.querySelectorAll(".video-card-item");
  const videoAlvo = listaExibida[0];
  const alvoId = obterIdVideo(videoAlvo);

  for (let i = 0; i < listaVideos.length; i++) {
    if (obterIdVideo(listaVideos[i]) === alvoId) {
      state.kbPlaylistIndex = i;
      focarCartaoVideo(i);
      if (cards[i]) aplicarFocoComDestaque(cards[i], { scrollIntoView: true });
      break;
    }
  }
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
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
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

  const emLeitura =
    (moduloInfo.modulo === "biblia" && moduloInfo.raiz.id === "tela-leitura") ||
    (moduloInfo.modulo === "hinos" && moduloInfo.raiz.id === "hinos-tela-leitura");
  if (emLeitura) return;

  const ativo = document.activeElement;
  if (ativo && moduloInfo.raiz.contains(ativo) && ativo !== document.body) {
    ativo.classList.add("kb-focus");
    return;
  }

  const itens = obterItensFocaveis(moduloInfo.raiz);
  const alvo = itens.find((el) => el.tagName !== "INPUT") || itens[0];
  if (alvo) aplicarFocoComDestaque(alvo, { preventScroll: true });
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

  const proxIdx =
    direcao === "ArrowRight" || direcao === "ArrowDown"
      ? (idxAtual + 1) % itens.length
      : (idxAtual - 1 + itens.length) % itens.length;
  aplicarFocoComDestaque(itens[proxIdx], { scrollIntoView: true });
  return true;
}

function rolarAreaLeitura(deltaY) {
  const telaBibliaLeitura = document.getElementById("tela-leitura");
  const bibliaArea = document.getElementById("biblia-leitura");
  if (bibliaArea && telaBibliaLeitura?.classList.contains("ativa")) {
    bibliaArea.scrollBy({ top: deltaY, behavior: "smooth" });
    return true;
  }

  const telaHinosLeitura = document.getElementById("hinos-tela-leitura");
  const hinosArea = document.getElementById("hinos-area-leitura");
  if (hinosArea && telaHinosLeitura?.classList.contains("ativa")) {
    hinosArea.scrollBy({ top: deltaY, behavior: "smooth" });
    return true;
  }

  return false;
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
    const telaLeitura = document.getElementById("tela-leitura");
    const telaCapitulos = document.getElementById("tela-capitulos");
    const telaBusca = document.getElementById("tela-resultados-busca");

    if (telaLeitura?.classList.contains("ativa")) {
      e?.preventDefault();
      e?.stopImmediatePropagation();
      document.getElementById("btn-voltar-capitulos")?.click();
      return true;
    }
    if (telaCapitulos?.classList.contains("ativa") || telaBusca?.classList.contains("ativa")) {
      e?.preventDefault();
      e?.stopImmediatePropagation();
      document.getElementById("btn-voltar-livros")?.click();
      return true;
    }
    e?.preventDefault();
    e?.stopImmediatePropagation();
    voltarParaMenu();
    window.history.replaceState({ page: "main" }, "", "");
    return true;
  }

  const hinosContainer = document.getElementById("hinos-container");
  if (estaVisivel(hinosContainer)) {
    const telaLeitura = document.getElementById("hinos-tela-leitura");
    if (telaLeitura?.classList.contains("ativa")) {
      e?.preventDefault();
      e?.stopImmediatePropagation();
      document.getElementById("btn-hinos-voltar-lista")?.click();
      return true;
    }
    e?.preventDefault();
    e?.stopImmediatePropagation();
    voltarParaMenu();
    window.history.replaceState({ page: "main" }, "", "");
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
    right: axisVal >= -0.8 && axisVal <= -0.4,
    down: axisVal >= -0.2 && axisVal <= 0.2,
    left: axisVal >= 0.4 && axisVal <= 0.8
  };
}

function executarComandoGamepad(acao) {
  const ativo = document.activeElement;
  const emInput = ativo && (ativo.tagName === "INPUT" || ativo.tagName === "TEXTAREA");

  if (acao === "back" && emInput) {
    ativo.blur();
    return;
  }

  const moduloInfo = obterModuloAtivo();
  if (moduloInfo) {
    garantirFocoInicialModulo(moduloInfo);

    const emLeituraBiblia =
      moduloInfo.modulo === "biblia" && moduloInfo.raiz.id === "tela-leitura";
    const emLeituraHinos =
      moduloInfo.modulo === "hinos" && moduloInfo.raiz.id === "hinos-tela-leitura";

    if (acao === "up") {
      if ((emLeituraBiblia || emLeituraHinos) && rolarAreaLeitura(-200)) return;
      moverFocoDirecional(moduloInfo.raiz, "ArrowUp");
      return;
    }
    if (acao === "down") {
      if ((emLeituraBiblia || emLeituraHinos) && rolarAreaLeitura(200)) return;
      moverFocoDirecional(moduloInfo.raiz, "ArrowDown");
      return;
    }
    if (acao === "left") {
      if (emLeituraBiblia) {
        document.getElementById("btn-cap-anterior")?.click();
        return;
      }
      if (emLeituraHinos) {
        document.getElementById("btn-hino-anterior")?.click();
        return;
      }
      moverFocoDirecional(moduloInfo.raiz, "ArrowLeft");
      return;
    }
    if (acao === "right") {
      if (emLeituraBiblia) {
        document.getElementById("btn-cap-proximo")?.click();
        return;
      }
      if (emLeituraHinos) {
        document.getElementById("btn-hino-proximo")?.click();
        return;
      }
      moverFocoDirecional(moduloInfo.raiz, "ArrowRight");
      return;
    }
    if (acao === "prev") {
      if (emLeituraBiblia) document.getElementById("btn-cap-anterior")?.click();
      else if (emLeituraHinos) document.getElementById("btn-hino-anterior")?.click();
      else rolarAreaLeitura(-440);
      return;
    }
    if (acao === "next") {
      if (emLeituraBiblia) document.getElementById("btn-cap-proximo")?.click();
      else if (emLeituraHinos) document.getElementById("btn-hino-proximo")?.click();
      else rolarAreaLeitura(440);
      return;
    }
    if (acao === "ok") {
      if (ativo && moduloInfo.raiz.contains(ativo) && ativo !== document.body) {
        if (ativo.tagName === "INPUT") moverFocoDirecional(moduloInfo.raiz, "ArrowDown");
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

  if (acao === "ok") {
    const appContainer = document.getElementById("app-container");
    if (estaVisivel(appContainer)) {
      const elFocado = document.activeElement;
      if (elFocado && (elFocado.id === "btn-app-back" || elFocado.id === "btn-random-videos")) {
        elFocado.click();
        return;
      }
      const listaExibida = obterListaExibidaVideos();
      if (listaExibida[state.kbPlaylistIndex]) {
        const alvoId = obterIdVideo(listaExibida[state.kbPlaylistIndex]);
        const indexOriginal = listaVideos.findIndex((v) => obterIdVideo(v) === alvoId);
        if (indexOriginal !== -1) tocarVideo(indexOriginal);
      }
      return;
    }

    const menuOverlay = document.getElementById("menu-overlay");
    if (estaVisivel(menuOverlay) && document.activeElement && document.activeElement !== document.body) {
      document.activeElement.click();
      return;
    }
  }

  if (acao === "back") {
    if (tratarEscape(null)) return;
  }

  const mapaTecla = {
    up: "ArrowUp",
    down: "ArrowDown",
    left: "ArrowLeft",
    right: "ArrowRight",
    prev: "PageUp",
    next: "PageDown"
  };
  const key = mapaTecla[acao];
  if (!key) return;

  document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function lerGamepad() {
  const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = Array.from(gamepads).find((pad) => pad && pad.connected);

  if (gp) {
    const agora = performance.now();
    const hat = lerHatSwitch(gp.axes?.[9]);

    const comandos = [
      { id: "up", ativo: Boolean(gp.buttons?.[12]?.pressed) || (gp.axes?.[1] ?? 0) < -GAMEPAD_DEADZONE || hat.up },
      { id: "down", ativo: Boolean(gp.buttons?.[13]?.pressed) || (gp.axes?.[1] ?? 0) > GAMEPAD_DEADZONE || hat.down },
      { id: "left", ativo: Boolean(gp.buttons?.[14]?.pressed) || (gp.axes?.[0] ?? 0) < -GAMEPAD_DEADZONE || hat.left },
      { id: "right", ativo: Boolean(gp.buttons?.[15]?.pressed) || (gp.axes?.[0] ?? 0) > GAMEPAD_DEADZONE || hat.right },
      { id: "ok", ativo: Boolean(gp.buttons?.[0]?.pressed) || Boolean(gp.buttons?.[2]?.pressed) || Boolean(gp.buttons?.[9]?.pressed) },
      { id: "back", ativo: Boolean(gp.buttons?.[1]?.pressed) || Boolean(gp.buttons?.[3]?.pressed) || Boolean(gp.buttons?.[8]?.pressed) },
      { id: "prev", ativo: Boolean(gp.buttons?.[4]?.pressed) || Boolean(gp.buttons?.[6]?.pressed) },
      { id: "next", ativo: Boolean(gp.buttons?.[5]?.pressed) || Boolean(gp.buttons?.[7]?.pressed) }
    ];

    for (const cmd of comandos) {
      if (!cmd.ativo) {
        ultimoDisparoGamepad[cmd.id] = 0;
        continue;
      }
      const anterior = ultimoDisparoGamepad[cmd.id] || 0;
      if (agora - anterior >= GAMEPAD_REPEAT_DELAY_MS) {
        ultimoDisparoGamepad[cmd.id] = agora;
        executarComandoGamepad(cmd.id);
      }
    }
  }

  gamepadLoopId = window.requestAnimationFrame(lerGamepad);
}

function iniciarControleUSB() {
  if (gamepadLoopId !== null || typeof navigator.getGamepads !== "function") return;
  window.addEventListener("gamepadconnected", () => {
    if (gamepadLoopId === null) {
      gamepadLoopId = window.requestAnimationFrame(lerGamepad);
    }
  });
  gamepadLoopId = window.requestAnimationFrame(lerGamepad);
}

export function inicializarTeclado() {
  iniciarControleUSB();

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && tratarEscape(e)) return;

    const loginOverlay = document.getElementById("login-overlay");
    if (estaVisivel(loginOverlay)) return;

    const elAtivo = document.activeElement;
    const emCampoTexto =
      elAtivo &&
      (elAtivo.tagName === "INPUT" || elAtivo.tagName === "TEXTAREA") &&
      elAtivo.id !== "search-input";

    if (
      emCampoTexto &&
      (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End")
    ) {
      return;
    }

    const moduloInfo = obterModuloAtivo();
    if (moduloInfo) {
      garantirFocoInicialModulo(moduloInfo);
      if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const emLeitura =
          (moduloInfo.modulo === "biblia" && moduloInfo.raiz.id === "tela-leitura") ||
          (moduloInfo.modulo === "hinos" && moduloInfo.raiz.id === "hinos-tela-leitura");

        if (emLeitura && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          rolarAreaLeitura(e.key === "ArrowDown" ? 200 : -200);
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

      if (e.key === "Home") {
        e.preventDefault();
        if (listaExibida.length > 0) {
          state.kbPlaylistIndex = 0;
          focarCartaoVideo(0);
        }
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        if (listaExibida.length > 0) {
          state.kbPlaylistIndex = listaExibida.length - 1;
          focarCartaoVideo(state.kbPlaylistIndex);
        }
        return;
      }
      if (e.key === "PageDown") {
        e.preventDefault();
        if (listaExibida.length > 0) {
          state.kbPlaylistIndex = Math.min(listaExibida.length - 1, state.kbPlaylistIndex + itensPorPagina);
          focarCartaoVideo(state.kbPlaylistIndex);
        }
        return;
      }
      if (e.key === "PageUp") {
        e.preventDefault();
        if (listaExibida.length > 0) {
          state.kbPlaylistIndex = Math.max(0, state.kbPlaylistIndex - itensPorPagina);
          focarCartaoVideo(state.kbPlaylistIndex);
        }
        return;
      }

      const btnRandom = document.getElementById("btn-random-videos");
      const btnMenu = document.getElementById("btn-app-back");

      if (document.activeElement === searchBox) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          focarPrimeiroCartaoVisivel(listaExibida);
        } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
          e.preventDefault();
          aplicarFocoComDestaque(btnMenu);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          aplicarFocoComDestaque(btnRandom);
        }
        return;
      }

      if (document.activeElement === btnRandom) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          focarPrimeiroCartaoVisivel(listaExibida);
        } else if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          aplicarFocoComDestaque(searchBox);
        } else if (e.key === "Enter") {
          e.preventDefault();
          btnRandom.click();
        }
        return;
      }

      if (document.activeElement === btnMenu) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          aplicarFocoComDestaque(searchBox);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          if (btnRandom) aplicarFocoComDestaque(btnRandom);
          else focarPrimeiroCartaoVisivel(listaExibida);
        } else if (e.key === "Enter") {
          e.preventDefault();
          btnMenu.click();
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (listaExibida.length > 0) {
          state.kbPlaylistIndex = (state.kbPlaylistIndex + 1) % listaExibida.length;
          focarCartaoVideo(state.kbPlaylistIndex);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (listaExibida.length > 0) {
          state.kbPlaylistIndex = (state.kbPlaylistIndex - 1 + listaExibida.length) % listaExibida.length;
          focarCartaoVideo(state.kbPlaylistIndex);
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (listaExibida.length > 0) {
          state.kbPlaylistIndex = Math.min(listaExibida.length - 1, state.kbPlaylistIndex + colunas);
          focarCartaoVideo(state.kbPlaylistIndex);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const novoIndex = state.kbPlaylistIndex - colunas;
        if (novoIndex < 0) {
          if (btnRandom) aplicarFocoComDestaque(btnRandom);
          else aplicarFocoComDestaque(searchBox);
        } else {
          state.kbPlaylistIndex = novoIndex;
          focarCartaoVideo(state.kbPlaylistIndex);
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        const elFocado = document.activeElement;
        if (elFocado === btnMenu || elFocado === btnRandom) {
          elFocado.click();
          return;
        }
        if (listaExibida[state.kbPlaylistIndex]) {
          const alvoId = obterIdVideo(listaExibida[state.kbPlaylistIndex]);
          const indexOriginal = listaVideos.findIndex((v) => obterIdVideo(v) === alvoId);
          if (indexOriginal !== -1) tocarVideo(indexOriginal);
        }
      }
      return;
    }

    const menuOverlay = document.getElementById("menu-overlay");
    if (!estaVisivel(menuOverlay)) return;

    const botoesAtivos = Array.from(
      document.querySelectorAll(
        '#menu-overlay button:not([style*="display: none"]), .btn-config-flutuante'
      )
    ).filter((btn) => {
      const rect = btn.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });

    if (botoesAtivos.length > 0) {
      let currentIndex = botoesAtivos.indexOf(document.activeElement);
      if (currentIndex === -1) {
        const btnPalavras = document.getElementById("btn-menu-palavras");
        const idxPalavras = btnPalavras ? botoesAtivos.indexOf(btnPalavras) : -1;
        currentIndex = idxPalavras !== -1 ? idxPalavras : 0;
      }

      const btnConfig = document.getElementById("btn-menu-configuracao");
      if (document.activeElement === btnConfig && e.key === "ArrowUp") {
        e.preventDefault();
        const botoesCentrais = document.querySelectorAll(
          '#menu-overlay .menu-grid button:not([style*="display: none"])'
        );
        if (botoesCentrais.length > 0) {
          aplicarFocoComDestaque(botoesCentrais[botoesCentrais.length - 1]);
        }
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

  const btnPalavras =
    document.getElementById("btn-menu-palavras") || menuOverlay.querySelector("button");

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