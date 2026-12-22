import { state } from "./state.js";
import { focarMenuPrincipal } from "./keyboard.js";

export function autenticar(event) {
  if (event) {
    event.preventDefault();
  }

  const inputField = document.getElementById("password-input");
  const input = inputField ? inputField.value.trim() : "";
  const errorMsg = document.getElementById("login-error");

  if (input.toLowerCase() === String(state.SENHA_USUARIO || "").toLowerCase()) {
    const loginOverlay = document.getElementById("login-overlay");
    const menuOverlay = document.getElementById("menu-overlay");

    if (loginOverlay) loginOverlay.style.display = "none";
    if (menuOverlay) menuOverlay.style.display = "flex";
    if (errorMsg) errorMsg.style.display = "none";

    window.requestAnimationFrame(() => {
      focarMenuPrincipal();
      setTimeout(() => {
        focarMenuPrincipal();
      }, 30);
    });
  } else if (errorMsg) {
    errorMsg.innerText = "Senha incorreta!";
    errorMsg.style.display = "block";
  }
}

export function verificarSenhaAdmin(event) {
  if (event) {
    event.preventDefault();
  }

  const inputField = document.getElementById("admin-password-input");
  const input = inputField ? inputField.value.trim() : "";
  const errorMsg = document.getElementById("admin-auth-error");

  if (input.toLowerCase() === String(state.SENHA_ADMIN || "").toLowerCase()) {
    const authOverlay = document.getElementById("admin-auth-overlay");
    const adminMenu = document.getElementById("admin-menu-overlay");

    if (authOverlay) authOverlay.style.display = "none";
    if (adminMenu) adminMenu.style.display = "flex";
    if (errorMsg) errorMsg.style.display = "none";

    setTimeout(() => {
      const primeiroBtn = adminMenu?.querySelector("button");
      primeiroBtn?.focus();
    }, 30);
  } else if (errorMsg) {
    errorMsg.innerText = "Senha de administrador incorreta!";
    errorMsg.style.display = "block";
  }
}

export function abrirAuthAdmin() {
  const input = document.getElementById("admin-password-input");
  const errorMsg = document.getElementById("admin-auth-error");
  const overlay = document.getElementById("admin-auth-overlay");

  if (input) input.value = "";
  if (errorMsg) errorMsg.style.display = "none";
  if (overlay) overlay.style.display = "flex";

  setTimeout(() => {
    input?.focus();
  }, 50);
}