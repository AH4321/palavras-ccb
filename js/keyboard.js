/* ==========================================
GESTOR DE NAVEGAÇÃO POR TECLADO
========================================== */
import { state } from './state.js';
import { listaVideos } from '../data/videos.js';
import { tocarVideo, focarCartaoVideo, fecharPlayerFullscreen } from './player.js';
import { voltarParaMenu, voltarParaAdminMenu } from './menu.js';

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
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            if (tratarEscape(e)) return;
        }

        const sairModal = document.getElementById("sair-modal");
        const sairVisivel = estaVisivel(sairModal);

        if (sairVisivel) {
            const btnSim = document.getElementById("btn-sair-sim");
            const btnNao = document.getElementById("btn-sair-nao");
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                if (document.activeElement === btnSim) {
                    if (btnNao) btnNao.focus();
                } else {
                    if (btnSim) btnSim.focus();
                }
                return;
            }
            if (e.key === "Enter") {
                e.preventDefault();
                const elementoFocado = document.activeElement;
                if (elementoFocado) elementoFocado.click();
                return;
            }
            return;
        }

        const loginOverlay = document.getElementById("login-overlay");
        const menuOverlay = document.getElementById("menu-overlay");
        const appContainer = document.getElementById("app-container");

        const loginVisivel = estaVisivel(loginOverlay);
        const appVisivel = estaVisivel(appContainer);

        if (loginVisivel) return;

        const elAtivo = document.activeElement;
        const emCampoTexto =
            elAtivo &&
            (elAtivo.tagName === "INPUT" || elAtivo.tagName === "TEXTAREA") &&
            elAtivo.id !== "search-input";

        if (
            emCampoTexto &&
            (e.key === "ArrowLeft" ||
                e.key === "ArrowRight" ||
                e.key === "Home" ||
                e.key === "End")
        ) {
            return;
        }

        // 2. TELA "PALAVRAS" (YOUTUBE TV) - GRELHA DE VÍDEOS
        if (appVisivel) {
            const searchBox = document.getElementById("search-input");
            const listaExibida = obterListaExibidaVideos();
            const gridContainer = document.getElementById("playlist");

            let colunas = 4;
            if (gridContainer) {
                const computedStyle = window.getComputedStyle(gridContainer);
                const colTemplate = computedStyle.getPropertyValue("grid-template-columns");
                colunas = colTemplate ? colTemplate.split(" ").filter(Boolean).length : 4;
            }

            const linhasPorPagina = 3;
            const itensPorPagina = colunas * linhasPorPagina;

            if (e.key === "Home") {
                e.preventDefault();
                if (listaExibida.length > 0) {
                    state.kbPlaylistIndex = 0;
                    focarCartaoVideo(state.kbPlaylistIndex);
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
                    let novoIndex = state.kbPlaylistIndex + itensPorPagina;
                    if (novoIndex >= listaExibida.length) novoIndex = listaExibida.length - 1;
                    state.kbPlaylistIndex = novoIndex;
                    focarCartaoVideo(state.kbPlaylistIndex);
                }
                return;
            }
            if (e.key === "PageUp") {
                e.preventDefault();
                if (listaExibida.length > 0) {
                    let novoIndex = state.kbPlaylistIndex - itensPorPagina;
                    if (novoIndex < 0) novoIndex = 0;
                    state.kbPlaylistIndex = novoIndex;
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
                    const btnMenu = document.getElementById("btn-app-back") || document.querySelector("header button");
                    if (btnMenu) btnMenu.focus();
                } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    const btnRandom = document.getElementById("btn-random-videos");
                    if (btnRandom) btnRandom.focus();
                } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    const btnMenu = document.getElementById("btn-app-back");
                    if (btnMenu) btnMenu.focus();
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
                    if (searchBox) searchBox.focus();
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
                    if (searchBox) searchBox.focus();
                } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    if (btnRandom) {
                        btnRandom.focus();
                    } else {
                        focarPrimeiroCartaoVisivel(listaExibida);
                    }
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
                    let novoIndex = state.kbPlaylistIndex + colunas;
                    if (novoIndex >= listaExibida.length) novoIndex = listaExibida.length - 1;
                    state.kbPlaylistIndex = novoIndex;
                    focarCartaoVideo(state.kbPlaylistIndex);
                }
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                const novoIndex = state.kbPlaylistIndex - colunas;
                if (novoIndex < 0) {
                    if (btnRandom) btnRandom.focus();
                    else if (searchBox) searchBox.focus();
                } else {
                    state.kbPlaylistIndex = novoIndex;
                    focarCartaoVideo(state.kbPlaylistIndex);
                }
            } else if (e.key === "Enter") {
                e.preventDefault();
                const elementoFocado = document.activeElement;
                if (elementoFocado === btnMenu && btnMenu) {
                    btnMenu.click();
                    return;
                }
                if (elementoFocado === btnRandom && btnRandom) {
                    btnRandom.click();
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

        // 3. MENU PRINCIPAL OU MODAIS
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
                if (btnSair) btnSair.focus();
                return;
            } else if (document.activeElement === btnSair && e.key === "ArrowRight") {
                e.preventDefault();
                if (btnConfig) btnConfig.focus();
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
                const elementoFocado = document.activeElement;
                if (elementoFocado) elementoFocado.click();
            }
        }
    });
}

export const initKeyboard = inicializarTeclado;

export function focarMenuPrincipal() {
    const menuOverlay = document.getElementById("menu-overlay");
    if (menuOverlay) {
        const primeiroBotao = menuOverlay.querySelector("button");
        if (primeiroBotao) primeiroBotao.focus();
    }
}

export function focarAdminMenu() {
    const adminMenuOverlay = document.getElementById("admin-menu-overlay");
    if (adminMenuOverlay) {
        const primeiroBotao = adminMenuOverlay.querySelector("button");
        if (primeiroBotao) primeiroBotao.focus();
    }
}