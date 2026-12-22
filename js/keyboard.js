/* ==========================================
GESTOR DE NAVEGAÇÃO POR TECLADO E CONTROLE USB
========================================== */
import { state } from './state.js';
import { listaVideos } from '../data/videos.js';
import { tocarVideo, focarCartaoVideo, fecharPlayerFullscreen } from './player.js';
import { voltarParaMenu, voltarParaAdminMenu } from './menu.js';

const GAMEPAD_DEADZONE = 0.55;
const GAMEPAD_REPEAT_DELAY_MS = 190;
let gamepadLoopId = null;
let ultimoDisparoGamepad = {};

function estaVisivel(el) {
    return Boolean(el && window.getComputedStyle(el).display !== "none");
}

function obterIdVideo(video) {
    return video ? (video.youtubeld || video.youtubeId || video.youtube_id || "") : "";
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

function focarPrimeiroCartaoVisivel(listaExibida) {
    if (!listaExibida || listaExibida.length === 0) return;
    const cards = document.querySelectorAll('.video-card-item');
    const videoAlvo = listaExibida[0];
    const alvoId = obterIdVideo(videoAlvo);

    for (let i = 0; i < listaVideos.length; i++) {
        if (obterIdVideo(listaVideos[i]) === alvoId) {
            state.kbPlaylistIndex = i;
            focarCartaoVideo(i);
            if (cards[i]) cards[i].focus();
            break;
        }
    }
}

function obterContainerAtivoModulo() {
    const biblia = document.getElementById("biblia-container");
    if (estaVisivel(biblia)) {
        const ativa = biblia.querySelector(".biblia-tela.ativa") || biblia;
        return { modulo: "biblia", raiz: ativa };
    }
    const hinos = document.getElementById("hinos-container");
    if (estaVisivel(hinos)) {
        const ativa = hinos.querySelector(".hinos-tela.ativa") || hinos;
        return { modulo: "hinos", raiz: ativa };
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
        ".hino-card-btn",
        ".hino-frase-card",
        ".busca-ref-link"
    ].join(", ");

    return Array.from(raiz.querySelectorAll(seletor)).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).visibility !== "hidden";
    });
}

function moverFocoDirecional(raiz, direcao) {
    const itens = obterItensFocaveis(raiz);
    if (!itens.length) return false;

    const atual = document.activeElement;
    const idxAtual = itens.indexOf(atual);

    if (idxAtual === -1) {
        const alvo = itens.find((el) => el.tagName !== "INPUT") || itens[0];
        alvo.focus();
        alvo.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const dx = x - cx;
        const dy = y - cy;

        let valido = false;
        let distanciaPrimaria = 0;
        let desalinhamento = 0;

        if (direcao === "ArrowRight") {
            valido = dx > 6;
            distanciaPrimaria = dx;
            desalinhamento = Math.abs(dy);
        } else if (direcao === "ArrowLeft") {
            valido = dx < -6;
            distanciaPrimaria = -dx;
            desalinhamento = Math.abs(dy);
        } else if (direcao === "ArrowDown") {
            valido = dy > 6;
            distanciaPrimaria = dy;
            desalinhamento = Math.abs(dx);
        } else if (direcao === "ArrowUp") {
            valido = dy < -6;
            distanciaPrimaria = -dy;
            desalinhamento = Math.abs(dx);
        }

        if (!valido) continue;
        const pontuacao = distanciaPrimaria + desalinhamento * 2.2;
        if (pontuacao < melhorPontuacao) {
            melhorPontuacao = pontuacao;
            melhor = itens[i];
        }
    }

    if (melhor) {
        melhor.focus();
        melhor.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return true;
    }

    if (direcao === "ArrowRight" || direcao === "ArrowDown") {
        const prox = itens[(idxAtual + 1) % itens.length];
        prox.focus();
        prox.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return true;
    }
    if (direcao === "ArrowLeft" || direcao === "ArrowUp") {
        const ant = itens[(idxAtual - 1 + itens.length) % itens.length];
        ant.focus();
        ant.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return true;
    }
    return false;
}

function rolarAreaLeitura(deltaY) {
    const bibliaLeitura = document.getElementById("biblia-leitura");
    if (bibliaLeitura && estaVisivel(document.getElementById("tela-leitura"))) {
        bibliaLeitura.scrollBy({ top: deltaY, behavior: "smooth" });
        return true;
    }
    const hinosLeitura = document.getElementById("hinos-area-leitura");
    if (hinosLeitura && estaVisivel(document.getElementById("hinos-tela-leitura"))) {
        hinosLeitura.scrollBy({ top: deltaY, behavior: "smooth" });
        return true;
    }
    return false;
}

function dispararTeclaSintetica(key) {
    const ativo = document.activeElement;

    if (key === "Escape" && ativo && (ativo.tagName === "INPUT" || ativo.tagName === "TEXTAREA")) {
        ativo.blur();
        return;
    }

    const moduloInfo = obterContainerAtivoModulo();
    if (moduloInfo && (key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight")) {
        const emLeituraBiblia = moduloInfo.modulo === "biblia" && moduloInfo.raiz.id === "tela-leitura";
        const emLeituraHinos = moduloInfo.modulo === "hinos" && moduloInfo.raiz.id === "hinos-tela-leitura";

        if ((emLeituraBiblia || emLeituraHinos) && (key === "ArrowUp" || key === "ArrowDown")) {
            rolarAreaLeitura(key === "ArrowDown" ? 180 : -180);
            return;
        }
        if (emLeituraBiblia && key === "ArrowLeft") {
            document.getElementById("btn-cap-anterior")?.click();
            return;
        }
        if (emLeituraBiblia && key === "ArrowRight") {
            document.getElementById("btn-cap-proximo")?.click();
            return;
        }
        if (emLeituraHinos && key === "ArrowLeft") {
            document.getElementById("btn-hino-anterior")?.click();
            return;
        }
        if (emLeituraHinos && key === "ArrowRight") {
            document.getElementById("btn-hino-proximo")?.click();
            return;
        }
        moverFocoDirecional(moduloInfo.raiz, key);
        return;
    }

    const evento = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true
    });
    document.dispatchEvent(evento);
}

function lerGamepad() {
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(gamepads).find((pad) => pad && pad.connected);

    if (gp) {
        const agora = performance.now();
        const comandos = [
            { id: "up", ativo: Boolean(gp.buttons[12]?.pressed) || (gp.axes[1] ?? 0) < -GAMEPAD_DEADZONE, key: "ArrowUp" },
            { id: "down", ativo: Boolean(gp.buttons[13]?.pressed) || (gp.axes[1] ?? 0) > GAMEPAD_DEADZONE, key: "ArrowDown" },
            { id: "left", ativo: Boolean(gp.buttons[14]?.pressed) || (gp.axes[0] ?? 0) < -GAMEPAD_DEADZONE, key: "ArrowLeft" },
            { id: "right", ativo: Boolean(gp.buttons[15]?.pressed) || (gp.axes[0] ?? 0) > GAMEPAD_DEADZONE, key: "ArrowRight" },
            { id: "ok", ativo: Boolean(gp.buttons[0]?.pressed) || Boolean(gp.buttons[9]?.pressed), key: "Enter" },
            { id: "back", ativo: Boolean(gp.buttons[1]?.pressed) || Boolean(gp.buttons[8]?.pressed), key: "Escape" },
            { id: "prev", ativo: Boolean(gp.buttons[4]?.pressed), key: "PageUp" },
            { id: "next", ativo: Boolean(gp.buttons[5]?.pressed), key: "PageDown" }
        ];

        for (const cmd of comandos) {
            if (!cmd.ativo) {
                ultimoDisparoGamepad[cmd.id] = 0;
                continue;
            }
            const anterior = ultimoDisparoGamepad[cmd.id] || 0;
            if (agora - anterior >= GAMEPAD_REPEAT_DELAY_MS) {
                ultimoDisparoGamepad[cmd.id] = agora;
                dispararTeclaSintetica(cmd.key);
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

function tratarEscape(e) {
    const playerOverlay = document.getElementById("fullscreen-player-overlay");
    if (estaVisivel(playerOverlay)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        fecharPlayerFullscreen();
        return true;
    }

    const formVideos = document.getElementById("admin-form-overlay");
    const formSenhas = document.getElementById("admin-passwords-overlay");
    if (estaVisivel(formVideos) || estaVisivel(formSenhas)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        voltarParaAdminMenu();
        return true;
    }

    const adminMenu = document.getElementById("admin-menu-overlay");
    const adminAuth = document.getElementById("admin-auth-overlay");
    const placeholder = document.getElementById("placeholder-overlay");
    if (estaVisivel(adminMenu) || estaVisivel(adminAuth) || estaVisivel(placeholder)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        voltarParaMenu();
        window.history.replaceState({ page: "main" }, "", "");
        return true;
    }

    const appContainer = document.getElementById("app-container");
    if (estaVisivel(appContainer)) {
        const searchBox = document.getElementById("search-input");
        if (document.activeElement === searchBox && searchBox && searchBox.value.trim() !== "") {
            e.preventDefault();
            e.stopImmediatePropagation();
            searchBox.value = "";
            searchBox.dispatchEvent(new Event("input", { bubbles: true }));
            return true;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        voltarParaMenu();
        window.history.replaceState({ page: "main" }, "", "");
        return true;
    }

    const bibliaContainer = document.getElementById("biblia-container");
    if (estaVisivel(bibliaContainer)) {
        const telaLeitura = document.getElementById("tela-leitura");
        const telaCapitulos = document.getElementById("tela-capitulos");
        const telaBusca = document.getElementById("tela-resultados-busca");

        if (telaLeitura && telaLeitura.classList.contains("ativa")) {
            e.preventDefault();
            e.stopImmediatePropagation();
            document.getElementById("btn-voltar-capitulos")?.click();
            return true;
        }
        if (
            (telaCapitulos && telaCapitulos.classList.contains("ativa")) ||
            (telaBusca && telaBusca.classList.contains("ativa"))
        ) {
            e.preventDefault();
            e.stopImmediatePropagation();
            document.getElementById("btn-voltar-livros")?.click();
            return true;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        voltarParaMenu();
        window.history.replaceState({ page: "main" }, "", "");
        return true;
    }

    const hinosContainer = document.getElementById("hinos-container");
    if (estaVisivel(hinosContainer)) {
        const leituraHino = document.getElementById("hinos-tela-leitura");
        if (leituraHino && leituraHino.classList.contains("ativa")) {
            e.preventDefault();
            e.stopImmediatePropagation();
            document.getElementById("btn-hinos-voltar-lista")?.click();
            return true;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        voltarParaMenu();
        window.history.replaceState({ page: "main" }, "", "");
        return true;
    }

    return false;
}

export function inicializarTeclado() {
    iniciarControleUSB();

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            if (tratarEscape(e)) return;
        }

        const sairModal = document.getElementById("sair-modal");
        if (estaVisivel(sairModal)) {
            const btnSim = document.getElementById("btn-sair-sim");
            const btnNao = document.getElementById("btn-sair-nao");
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                if (document.activeElement === btnSim) btnNao?.focus();
                else btnSim?.focus();
                return;
            }
            if (e.key === "Enter") {
                e.preventDefault();
                document.activeElement?.click();
                return;
            }
            return;
        }

        if (estaVisivel(document.getElementById("login-overlay"))) return;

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

            if (document.activeElement === searchBox) {
                if (e.key === "ArrowDown") {
                    e.preventDefault();
                    focarPrimeiroCartaoVisivel(listaExibida);
                } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    (document.getElementById("btn-app-back") || document.querySelector("header button"))?.focus();
                } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    document.getElementById("btn-random-videos")?.focus();
                } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    document.getElementById("btn-app-back")?.focus();
                }
                return;
            }

            const btnRandom = document.getElementById("btn-random-videos");
            if (document.activeElement === btnRandom) {
                if (e.key === "ArrowDown") {
                    e.preventDefault();
                    focarPrimeiroCartaoVisivel(listaExibida);
                } else if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
                    e.preventDefault();
                    searchBox?.focus();
                } else if (e.key === "Enter") {
                    e.preventDefault();
                    btnRandom.click();
                }
                return;
            }

            const btnMenu = document.getElementById("btn-app-back") || document.getElementById("btn-back") || document.getElementById("btn-voltar");
            if (document.activeElement === btnMenu) {
                if (e.key === "ArrowRight") {
                    e.preventDefault();
                    searchBox?.focus();
                } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    if (btnRandom) btnRandom.focus();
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
                    if (btnRandom) btnRandom.focus();
                    else searchBox?.focus();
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
            document.querySelectorAll('#menu-overlay button:not([style*="display: none"]), .btn-config-flutuante, .btn-sair-flutuante')
        ).filter((btn) => {
            const rect = btn.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        });

        if (botoesAtivos.length > 0) {
            let currentIndex = botoesAtivos.indexOf(document.activeElement);
            if (currentIndex === -1) currentIndex = 0;

            const btnConfig = document.getElementById("btn-menu-configuracao");
            const btnSair = document.getElementById("btn-sair-app");

            if (document.activeElement === btnConfig && e.key === "ArrowLeft") {
                e.preventDefault();
                btnSair?.focus();
                return;
            }
            if (document.activeElement === btnSair && e.key === "ArrowRight") {
                e.preventDefault();
                btnConfig?.focus();
                return;
            }
            if ((document.activeElement === btnConfig || document.activeElement === btnSair) && e.key === "ArrowUp") {
                e.preventDefault();
                const botoesCentrais = document.querySelectorAll('#menu-overlay .menu-grid button:not([style*="display: none"])');
                if (botoesCentrais.length > 0) botoesCentrais[botoesCentrais.length - 1].focus();
                return;
            }
            if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                e.preventDefault();
                currentIndex = (currentIndex + 1) % botoesAtivos.length;
                botoesAtivos[currentIndex].focus();
            } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                e.preventDefault();
                currentIndex = (currentIndex - 1 + botoesAtivos.length) % botoesAtivos.length;
                botoesAtivos[currentIndex].focus();
            } else if (e.key === "Enter") {
                e.preventDefault();
                document.activeElement?.click();
            }
        }
    });
}

export const initKeyboard = inicializarTeclado;

export function focarMenuPrincipal() {
    const primeiroBotao = document.getElementById("menu-overlay")?.querySelector("button");
    primeiroBotao?.focus();
}

export function focarAdminMenu() {
    const primeiroBotao = document.getElementById("admin-menu-overlay")?.querySelector("button");
    primeiroBotao?.focus();
}