import { listaVideos } from "../data/videos.js";
import { state } from "./state.js";
import { salvarListaNoGitHub } from "./github.js";

let itemSelecionadoIndex = -1;

export function abrirGerenciadorVideos() {
  fecharModaisAdmin();
  document.getElementById("admin-form-overlay").style.display = "flex";
  const busca = document.getElementById("admin-video-search");
  if (busca) busca.value = "";
  renderizarListaAdmin();
  setTimeout(() => {
    document.getElementById("gh-token-videos").focus();
  }, 50);
}

export function abrirModalSenhas() {
  fecharModaisAdmin();
  document.getElementById("admin-passwords-overlay").style.display = "flex";
  document.getElementById("new-user-pass").value = "";
  document.getElementById("new-admin-pass").value = "";
  document.getElementById("pass-msg").innerText = "";
  setTimeout(() => {
    document.getElementById("gh-token-pass").focus();
  }, 50);
}

function fecharModaisAdmin() {
  document.getElementById("admin-form-overlay").style.display = "none";
  document.getElementById("admin-passwords-overlay").style.display = "none";
}

export function renderizarListaAdmin() {
  const adminList = document.getElementById("admin-video-list");
  adminList.innerHTML = "";
  itemSelecionadoIndex = -1;
  atualizarBotoesGlobais();

  if (listaVideos.length === 0) {
    adminList.innerHTML = `<li class="admin-video-item">Nenhum vídeo cadastrado</li>`;
    return;
  }

  // Ordena os vídeos de forma decrescente para exibição, mantendo o índice original correto
  const listaOrdenada = listaVideos.map((vid, origIndex) => ({ vid, origIndex }))
                                   .sort((a, b) => b.vid.title.localeCompare(a.vid.title));

  const campoBusca = document.getElementById("admin-video-search");
  const normalizar = texto => String(texto || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const termos = normalizar(campoBusca?.value).trim().split(/\s+/).filter(Boolean);
  const resultados = listaOrdenada.filter(({ vid }) => {
    const titulo = normalizar(vid.title);
    // Os títulos começam por AAAA MM DD. Ano/mês/dia devem ser
    // comparados com a data inicial, não com números no restante do título.
    const data = titulo.match(/^(\d{4})\s+(\d{1,2})\s+(\d{1,2})(?=\s|$)/);
    if (data && /^\d{4}$/.test(termos[0] || "")) {
      if (data[1] !== termos[0]) return false;
      let pos = 1;
      if (/^\d{1,2}$/.test(termos[pos] || "")) {
        if (Number(data[2]) !== Number(termos[pos])) return false;
        pos++;
        if (/^\d{1,2}$/.test(termos[pos] || "")) {
          if (Number(data[3]) !== Number(termos[pos])) return false;
          pos++;
        }
      }
      return termos.slice(pos).every(termo => titulo.includes(termo));
    }
    return termos.every(termo => titulo.includes(termo));
  });
  if (resultados.length === 0) {
    const aviso = document.createElement("li");
    aviso.className = "admin-video-item";
    aviso.textContent = "Nenhum vídeo encontrado";
    adminList.appendChild(aviso);
    return;
  }
  resultados.forEach(({ vid: video, origIndex: index }) => {
    const li = document.createElement("li");
    li.className = "admin-video-item";
    li.style.cursor = "pointer";
    
    const titleSpan = document.createElement("span");
    titleSpan.innerText = video.title;
    titleSpan.title = video.title;

    li.appendChild(titleSpan);

    // Seleciona o item ao clicar na lista
    li.addEventListener("click", () => {
      document.querySelectorAll(".admin-video-item").forEach(el => el.classList.remove("selected"));
      li.classList.add("selected");
      itemSelecionadoIndex = index;
      atualizarBotoesGlobais();
    });

    adminList.appendChild(li);
  });
}

function atualizarBotoesGlobais() {
  const btnEdit = document.getElementById("btn-global-edit");
  const btnDelete = document.getElementById("btn-global-delete");
  
  const ativo = itemSelecionadoIndex !== -1;
  if (btnEdit) btnEdit.disabled = !ativo;
  if (btnDelete) btnDelete.disabled = !ativo;
}

export function carregarSelecaoParaEdicao() {
  if (itemSelecionadoIndex === -1) return;
  
  const video = listaVideos[itemSelecionadoIndex];
  if (!video) return;

  // Verifica todas as variações possíveis da chave do ID do YouTube
  const videoId = video.youtubeld || video.youtubeId || video.youtube_id || "";

  document.getElementById("edit-video-index").value = itemSelecionadoIndex;
  document.getElementById("new-video-title").value = video.title || "";
  
  // Define explicitamente o valor da URL no input correspondente
  const urlInput = document.getElementById("new-video-url");
  if (urlInput) {
    urlInput.value = videoId ? `https://www.youtube.com/watch?v=${videoId}` : "";
  }
  
  document.getElementById("form-video-title-heading").innerText = "Editar Vídeo Selecionado";
  document.getElementById("btn-save-gh").innerText = "Salvar Alterações";
  document.getElementById("btn-cancel-edit").style.display = "block";
}

export function cancelarEdicao() {
  document.getElementById("edit-video-index").value = "-1";
  document.getElementById("new-video-title").value = "";
  document.getElementById("new-video-url").value = "";
  document.getElementById("form-video-title-heading").innerText = "Adicionar / Editar Vídeo";
  document.getElementById("btn-save-gh").innerText = "Salvar Vídeo";
  document.getElementById("btn-cancel-edit").style.display = "none";
  
  document.querySelectorAll(".admin-video-item").forEach(el => el.classList.remove("selected"));
  itemSelecionadoIndex = -1;
  atualizarBotoesGlobais();
}

export function extrairYoutubeld(entrada) {
  const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const match = entrada.match(regex);
  return match ? match[1] : entrada.trim();
}

export async function salvarOuAtualizarVideo() {
    const token = document.getElementById("gh-token-videos").value.trim();
    const title = document.getElementById("new-video-title").value.trim();
    const rawUrl = document.getElementById("new-video-url").value.trim();
    const editIndex = parseInt(document.getElementById("edit-video-index").value, 10);
    const msg = document.getElementById("admin-msg");
    const btn = document.getElementById("btn-save-gh");

    if (!token) {
        msg.style.color = "red";
        msg.innerText = "Preencha o Token do GitHub!";
        return;
    }

    if (!title || !rawUrl) {
        msg.style.color = "red";
        msg.innerText = "Preencha o título e a URL/ID do vídeo!";
        return;
    }

    const youtubeld = extrairYoutubeld(rawUrl);

    // === 1. VERIFICAÇÃO DE VÍDEO DUPLICADO (POR ID DO YOUTUBE) ===
    const indiceDuplicadoId = listaVideos.findIndex(v => (v.youtubeld || v.youtubeId) === youtubeld);
    
    if (indiceDuplicadoId !== -1 && indiceDuplicadoId !== editIndex) {
        msg.style.color = "red";
        msg.innerText = "Erro: Este vídeo já está cadastrado na lista!";
        return;
    }
    // ============================================================

    // === 2. VERIFICAÇÃO DE TÍTULO DUPLICADO ===
    const titleLower = title.toLowerCase();
    const indiceDuplicadoTitulo = listaVideos.findIndex((video, index) => {
        if (editIndex >= 0 && index === editIndex) {
            return false; // Ignora o próprio item durante a edição
        }
        return video.title && video.title.trim().toLowerCase() === titleLower;
    });

    if (indiceDuplicadoTitulo !== -1) {
        msg.style.color = "red";
        msg.innerText = "Erro: Já existe um vídeo cadastrado com este título!";
        return;
    }
    // ==========================================

    btn.disabled = true;
    msg.style.color = "#0b2545";
    msg.innerText = "Enviando alterações...";

    try {
        let novaLista = [...listaVideos];
        if (editIndex >= 0) {
            novaLista[editIndex] = { title, youtubeld };
            await salvarListaNoGitHub(token, novaLista, `Atualizado vídeo: ${title}`);
            listaVideos[editIndex] = { title, youtubeld };
            msg.innerText = "Vídeo atualizado com sucesso!";
        } else {
            novaLista.push({ title, youtubeld });
            await salvarListaNoGitHub(token, novaLista, `Adicionado vídeo: ${title}`);
            listaVideos.push({ title, youtubeld });
            msg.innerText = "Vídeo salvo com sucesso!";
        }

        renderizarListaAdmin();
        cancelarEdicao();
        msg.style.color = "green";
    } catch (err) {
        msg.style.color = "red";
        msg.innerText = "Erro: " + err.message;
    } finally {
        btn.disabled = false;
    }
}

export async function excluirVideoSelecionado() {
  if (itemSelecionadoIndex === -1) return;

  const token = document.getElementById("gh-token-videos").value.trim();
  const msg = document.getElementById("admin-msg");

  if (!token) {
    msg.style.color = "red";
    msg.innerText = "Digite o Token do GitHub antes de excluir!";
    return;
  }

  const videoRemover = listaVideos[itemSelecionadoIndex];
  if (!videoRemover) return;

  if (!confirm(`Excluir o vídeo selecionado:\n"${videoRemover.title}"?`)) {
    return;
  }

  msg.style.color = "#0b2545";
  msg.innerText = "Removendo vídeo...";

  try {
    const novaLista = listaVideos.filter((_, i) => i !== itemSelecionadoIndex);
    await salvarListaNoGitHub(token, novaLista, `Removido vídeo: ${videoRemover.title}`);
    
    listaVideos.splice(itemSelecionadoIndex, 1);
    renderizarListaAdmin();
    cancelarEdicao();
    msg.style.color = "green";
    msg.innerText = "Vídeo removido com sucesso!";
  } catch (err) {
    msg.style.color = "red";
    msg.innerText = "Erro ao excluir: " + err.message;
  }
}

export async function atualizarSenhas() {
  const token = document.getElementById("gh-token-pass").value.trim();
  const newPassUser = document.getElementById("new-user-pass").value.trim();
  const newPassAdmin = document.getElementById("new-admin-pass").value.trim();
  const msg = document.getElementById("pass-msg");
  const btn = document.getElementById("btn-save-pass");

  if (!token) {
    msg.style.color = "red";
    msg.innerText = "Informe o Token do GitHub!";
    return;
  }
  if (!newPassUser && !newPassAdmin) {
    msg.style.color = "red";
    msg.innerText = "Preencha ao menos uma das senhas!";
    return;
  }

  btn.disabled = true;
  msg.style.color = "#0b2545";
  msg.innerText = "Salvando senhas no GitHub...";

  try {
    await salvarListaNoGitHub(
      token,
      listaVideos,
      "Atualização de Senhas de Acesso",
      newPassUser || null,
      newPassAdmin || null
    );

    if (newPassUser) state.SENHA_USUARIO = newPassUser;
    if (newPassAdmin) state.SENHA_ADMIN = newPassAdmin;

    msg.style.color = "green";
    msg.innerText = "Senhas atualizadas com sucesso!";
    document.getElementById("new-user-pass").value = "";
    document.getElementById("new-admin-pass").value = "";
  } catch (err) {
    msg.style.color = "red";
    msg.innerText = "Erro ao atualizar senhas: " + err.message;
  } finally {
    btn.disabled = false;
  }
}


// A pesquisa filtra apenas a lista administrativa, sem alterar os cadastros.
document.getElementById("admin-video-search")?.addEventListener("input", renderizarListaAdmin);

// Limpa a pesquisa sem modificar a lista de vídeos.
document.getElementById("admin-search-clear")?.addEventListener("click", () => {
  const busca = document.getElementById("admin-video-search");
  if (!busca) return;
  busca.value = "";
  renderizarListaAdmin();
  busca.focus();
});

// Limpeza independente dos campos de cadastro/edição.
for (const [botaoId, campoId] of [
  ["clear-video-title", "new-video-title"],
  ["clear-video-url", "new-video-url"]
]) {
  document.getElementById(botaoId)?.addEventListener("click", () => {
    const campo = document.getElementById(campoId);
    if (!campo) return;
    campo.value = "";
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    campo.focus();
  });
}

// Limpa somente o token do gerenciamento de vídeos.
document.getElementById("clear-gh-token-videos")?.addEventListener("click", () => {
  const campo = document.getElementById("gh-token-videos");
  if (!campo) return;
  campo.value = "";
  campo.dispatchEvent(new Event("input", { bubbles: true }));
  campo.focus();
});
