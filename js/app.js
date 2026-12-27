import { autenticar, verificarSenhaAdmin } from "./auth.js";
import { navegarPara, voltarParaMenu, voltarParaAdminMenu } from "./menu.js";
import {
  abrirGerenciadorVideos,
  abrirModalSenhas,
  salvarOuAtualizarVideo,
  cancelarEdicao,
  carregarSelecaoParaEdicao,
  excluirVideoSelecionado,
  atualizarSenhas
} from "./admin.js";
import { filtrarVideos, initPlayer, iniciarVideosAleatoriosContinuos } from "./player.js";
import { inicializarTeclado, focarMenuPrincipal } from "./keyboard.js";

document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      autenticar(e);
    });
  }

  const btnPalavras = document.getElementById("btn-menu-palavras");
  if (btnPalavras) {
    btnPalavras.addEventListener("click", () => {
      navegarPara("palavras");
      window.history.pushState({ page: "app" }, "", "");
    });
  }

  const btnBiblia = document.getElementById("btn-menu-biblia");
  if (btnBiblia) {
    btnBiblia.addEventListener("click", () => {
      navegarPara("biblia");
      window.history.pushState({ page: "app" }, "", "");
    });
  }

  const btnHinos = document.getElementById("btn-menu-hinos");
  if (btnHinos) {
    btnHinos.addEventListener("click", () => {
      navegarPara("hinos");
      window.history.pushState({ page: "app" }, "", "");
    });
  }

  const btnConfig = document.getElementById("btn-menu-configuracao");
  if (btnConfig) {
    btnConfig.addEventListener("click", () => navegarPara("configuracao"));
  }

  const adminAuthForm = document.getElementById("admin-auth-form");
  if (adminAuthForm) {
    adminAuthForm.addEventListener("submit", (e) => {
      e.preventDefault();
      verificarSenhaAdmin(e);
    });
  }

  const btnCloseAdminAuth = document.getElementById("btn-close-admin-auth");
  if (btnCloseAdminAuth) btnCloseAdminAuth.addEventListener("click", voltarParaMenu);

  const btnGerenciarVideos = document.getElementById("btn-gerenciar-videos");
  if (btnGerenciarVideos) btnGerenciarVideos.addEventListener("click", abrirGerenciadorVideos);

  const btnAlterarSenhas = document.getElementById("btn-alterar-senhas");
  if (btnAlterarSenhas) btnAlterarSenhas.addEventListener("click", abrirModalSenhas);

  const btnAdminVoltar = document.getElementById("btn-admin-voltar");
  if (btnAdminVoltar) btnAdminVoltar.addEventListener("click", voltarParaMenu);

  const btnCloseAdminMenu = document.getElementById("btn-close-admin-menu");
  if (btnCloseAdminMenu) btnCloseAdminMenu.addEventListener("click", voltarParaMenu);

  // Botões de Gerenciamento de Vídeos (Salvar, Cancelar Edição, Editar Selecionado, Excluir Selecionado)
  const btnSaveGh = document.getElementById("btn-save-gh");
  if (btnSaveGh) btnSaveGh.addEventListener("click", salvarOuAtualizarVideo);

  const btnCancelEdit = document.getElementById("btn-cancel-edit");
  if (btnCancelEdit) btnCancelEdit.addEventListener("click", cancelarEdicao);

  const btnGlobalEdit = document.getElementById("btn-global-edit");
  if (btnGlobalEdit) btnGlobalEdit.addEventListener("click", carregarSelecaoParaEdicao);

  const btnGlobalDelete = document.getElementById("btn-global-delete");
  if (btnGlobalDelete) btnGlobalDelete.addEventListener("click", excluirVideoSelecionado);

  const btnVideoManagerBack = document.getElementById("btn-video-manager-back");
  if (btnVideoManagerBack) btnVideoManagerBack.addEventListener("click", voltarParaAdminMenu);

  const btnCloseVideoManager = document.getElementById("btn-close-video-manager");
  if (btnCloseVideoManager) btnCloseVideoManager.addEventListener("click", voltarParaAdminMenu);

  const btnSavePass = document.getElementById("btn-save-pass");
  if (btnSavePass) btnSavePass.addEventListener("click", atualizarSenhas);

  const btnPasswordBack = document.getElementById("btn-password-back");
  if (btnPasswordBack) btnPasswordBack.addEventListener("click", voltarParaAdminMenu);

  const btnClosePasswords = document.getElementById("btn-close-passwords");
  if (btnClosePasswords) btnClosePasswords.addEventListener("click", voltarParaAdminMenu);

  const btnPlaceholderBack = document.getElementById("btn-placeholder-back");
  if (btnPlaceholderBack) btnPlaceholderBack.addEventListener("click", voltarParaMenu);

  const btnClosePlaceholder = document.getElementById("btn-close-placeholder");
  if (btnClosePlaceholder) btnClosePlaceholder.addEventListener("click", voltarParaMenu);

  const btnAppBack = document.getElementById("btn-app-back");
  if (btnAppBack) {
    btnAppBack.addEventListener("click", () => {
      voltarParaMenu();
      window.history.replaceState({ page: "main" }, "", "");
    });
  }

  window.addEventListener("biblia:voltar-menu", () => {
    voltarParaMenu();
    window.history.replaceState({ page: "main" }, "", "");
  });

  window.addEventListener("hinos:voltar-menu", () => {
    voltarParaMenu();
    window.history.replaceState({ page: "main" }, "", "");
  });

  const searchInput = document.getElementById("search-input");
  if (searchInput) {
    searchInput.addEventListener("input", filtrarVideos);
  }

  initPlayer();

  const btnRandomVideos = document.getElementById("btn-random-videos");
  if (btnRandomVideos) {
    btnRandomVideos.addEventListener("click", iniciarVideosAleatoriosContinuos);
  }

  // Lógica global para o botão de alternar visibilidade da senha (olhinho)
  document.querySelectorAll(".btn-toggle-password").forEach((button) => {
    button.addEventListener("click", () => {
      const targetId = button.getAttribute("data-target");
      const input = document.getElementById(targetId);
      if (input) {
        if (input.type === "password") {
          input.type = "text";
          button.innerHTML = "&#128064;"; // Olho aberto
        } else {
          input.type = "password";
          button.innerHTML = "&#128065;"; // Olho fechado
        }
      }
    });
  });

  inicializarTeclado();
  focarMenuPrincipal();

  // Controle do botão voltar do telemóvel / browser
  window.history.replaceState({ page: "main" }, "", "");
  window.addEventListener("popstate", () => {
    const loginOverlay = document.getElementById("login-overlay");
    const appContainer = document.getElementById("app-container");
    const bibliaContainer = document.getElementById("biblia-container");
    const hinosContainer = document.getElementById("hinos-container");

    const loginVisivel =
      loginOverlay && window.getComputedStyle(loginOverlay).display !== "none";
    const appVisivel =
      appContainer && window.getComputedStyle(appContainer).display !== "none";
    const bibliaVisivel =
      bibliaContainer && window.getComputedStyle(bibliaContainer).display !== "none";
    const hinosVisivel =
      hinosContainer && window.getComputedStyle(hinosContainer).display !== "none";

    if (loginVisivel) {
      window.history.pushState({ page: "login" }, "", "");
      return;
    }

    if (appVisivel || bibliaVisivel || hinosVisivel) {
      voltarParaMenu();
      window.history.replaceState({ page: "main" }, "", "");
      window.history.pushState({ page: "main" }, "", "");
    }
  });
});

// Destaque breve dos botoes no celular, sem interferir no controle USB.
// O clique e adiado por 160 ms para o realce ser visivel antes da navegacao.
const botoesComToquePendente = new WeakSet();
const botoesLiberados = new WeakSet();
const seletorToque = [
  '#menu-overlay button', '#app-container .btn-back-menu',
  '#app-container .btn-random-tv', '.admin-card button',
  '#biblia-container .btn-back-menu', '#biblia-container .btn-lupa',
  '#biblia-container .btn-livro-compacto', '#biblia-container .btn-capitulo-card',
  '#biblia-container .btn-capitulo', '#biblia-container .btn-rodape-cap',
  '#biblia-container .busca-ref-link',
  '#hinos-container .btn-back-menu', '#hinos-container .hino-card-btn',
  '#hinos-container .hino-frase-card'
].join(', ');
const ehCelularToque = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;
document.addEventListener('pointerdown', event => {
  if (!ehCelularToque() || event.pointerType !== 'touch') return;
  const botao = event.target.closest?.(seletorToque);
  if (!botao || botao.disabled) return;
  botoesComToquePendente.add(botao);
  botao.classList.add('toque-breve');
  setTimeout(() => botao.classList.remove('toque-breve'), 230);
}, true);
document.addEventListener('click', event => {
  const botao = event.target.closest?.(seletorToque);
  if (!botao || !botoesComToquePendente.has(botao)) return;
  botoesComToquePendente.delete(botao);
  if (botoesLiberados.has(botao)) { botoesLiberados.delete(botao); return; }
  event.preventDefault();
  event.stopImmediatePropagation();
  setTimeout(() => {
    botoesLiberados.add(botao);
    botao.click();
    botoesLiberados.delete(botao);
  }, 160);
}, true);
