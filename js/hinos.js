const CAMINHO_HINOS = "./data/hinos.json";
const CHAVE_ESCALA_HINOS = "hinos_ccb_escala_fonte_v1";
const ESCALA_MIN = 0.75;
const ESCALA_MAX = 1.8;
const ESCALA_PASSO = 0.1;

let todosItens = [];
let listaHinos = [];
let listaCoros = [];
let grupoLeituraAtual = "hino"; // "hino" | "coro"
let indiceLeituraAtual = -1;
let escalaFonte = 1.0;

const containerHinos = document.getElementById("hinos-container");
const telaLista = document.getElementById("hinos-tela-lista");
const telaLeitura = document.getElementById("hinos-tela-leitura");
const areaLista = document.getElementById("hinos-area-lista");
const areaLeitura = document.getElementById("hinos-area-leitura");

const inputBuscaHino = document.getElementById("hinos-busca-hino");
const inputBuscaCoro = document.getElementById("hinos-busca-coro");
const inputBuscaFrase = document.getElementById("hinos-busca-frase");

const tituloTopo = document.getElementById("hinos-titulo-topo");
const indicadorNum = document.getElementById("hinos-indicador-num");
const btnVoltarMenu = document.getElementById("btn-hinos-back");
const btnVoltarLista = document.getElementById("btn-hinos-voltar-lista");
const btnAnterior = document.getElementById("btn-hino-anterior");
const btnProximo = document.getElementById("btn-hino-proximo");
const btnFonteMenos = document.getElementById("btn-hino-fonte-diminuir");
const btnFonteMais = document.getElementById("btn-hino-fonte-aumentar");
const badgeFonte = document.getElementById("hinos-fonte-badge");

function normalizar(txt) {
  return String(txt || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function escaparHtml(txt) {
  return String(txt || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function limparBarrasBusca() {
  if (inputBuscaHino) inputBuscaHino.value = "";
  if (inputBuscaCoro) inputBuscaCoro.value = "";
  if (inputBuscaFrase) inputBuscaFrase.value = "";
}

function normalizarPosicao(valor, fallback = 1) {
  if (
    valor === "fim" ||
    valor === "final" ||
    valor === "fim_do_hino"
  ) {
    return "fim";
  }

  const num = Number(valor);

  if (Number.isInteger(num) && num >= 1) {
    return num;
  }

  return fallback;
}

function normalizarItemDados(item) {
  const tipo = item.tipo || item.categoria || "hino";
  let estrofes = [];
  let coros = [];

  if (Array.isArray(item.blocos)) {
    item.blocos.forEach((b) => {
      const texto = (b.versos || []).join("\n");
      if (b.tipo === "refrao") {
        coros.push({
          texto,
          aposEstrofe: estrofes.length > 0 ? estrofes.length : 1
        });
      } else {
        estrofes.push(texto);
      }
    });
  } else {
    estrofes =
      Array.isArray(item.estrofes) && item.estrofes.length > 0
        ? item.estrofes
        : String(item.letra || "")
            .split(/\n\s*\n/)
            .map((s) => s.trim())
            .filter(Boolean);

    const posicao = item.posicaoCoro || item.posicao_coro;

    let posPadrao = 1;

    switch (posicao) {
      case "fim":
      case "final":
      case "fim_do_hino":
        posPadrao = "fim";
        break;

      case "apos_primeira_estrofe":
        posPadrao = 1;
        break;

      case "apos_segunda_estrofe":
        posPadrao = 2;
        break;

      case "apos_terceira_estrofe":
        posPadrao = 3;
        break;
    }

    if (Array.isArray(item.coros) && item.coros.length > 0) {
      coros = item.coros
        .map((c) => {
          if (typeof c === "string") {
            return { texto: c, aposEstrofe: posPadrao };
          }
          return {
            texto: c && c.texto ? String(c.texto) : "",
            aposEstrofe: normalizarPosicao(
              c && c.aposEstrofe !== undefined ? c.aposEstrofe : posPadrao,
              posPadrao
            )
          };
        })
        .filter((c) => c.texto.trim().length > 0);
    } else if (item.coro && String(item.coro).trim()) {
      coros = [
        {
          texto: String(item.coro),
          aposEstrofe: posPadrao
        }
      ];
    }
  }

  return {
    ...item,
    tipo,
    estrofes,
    coros
  };
}

function destacarPalavras(texto, termoBruto, converterQuebras = true) {
  const formatar = (str) =>
    converterQuebras ? escaparHtml(str).replace(/\n/g, "<br>") : escaparHtml(str);

  const palavrasNorm = normalizar(termoBruto)
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!palavrasNorm.length) {
    return formatar(texto);
  }

  const mapaChars = [];
  const mapaIndices = [];
  for (let i = 0; i < texto.length; i++) {
    const normChar = normalizar(texto[i]);
    for (let j = 0; j < normChar.length; j++) {
      mapaChars.push(normChar[j]);
      mapaIndices.push(i);
    }
  }

  const textoNorm = mapaChars.join("");
  const intervalos = [];

  for (const palavra of palavrasNorm) {
    let pos = 0;
    while (pos <= textoNorm.length - palavra.length) {
      const achou = textoNorm.indexOf(palavra, pos);
      if (achou === -1) break;
      const ini = mapaIndices[achou];
      const fim = mapaIndices[achou + palavra.length - 1] + 1;
      intervalos.push([ini, fim]);
      pos = achou + palavra.length;
    }
  }

  if (!intervalos.length) return formatar(texto);

  intervalos.sort((a, b) => a[0] - b[0]);
  const mesclados = [intervalos[0]];
  for (let i = 1; i < intervalos.length; i++) {
    const ultimo = mesclados[mesclados.length - 1];
    const atual = intervalos[i];
    if (atual[0] <= ultimo[1]) {
      ultimo[1] = Math.max(ultimo[1], atual[1]);
    } else {
      mesclados.push(atual);
    }
  }

  let out = "";
  let cursor = 0;
  for (const [ini, fim] of mesclados) {
    if (ini < cursor) continue;
    out += formatar(texto.slice(cursor, ini));
    out += `<mark class="hino-destaque">${formatar(texto.slice(ini, fim))}</mark>`;
    cursor = fim;
  }
  out += formatar(texto.slice(cursor));
  return out;
}

function mostrarTela(tela) {
  telaLista.classList.toggle("ativa", tela === "lista");
  telaLeitura.classList.toggle("ativa", tela === "leitura");
}

export function fecharHinos() {
  limparBarrasBusca();
  mostrarTela("lista");
}

export async function iniciarHinos() {
  mostrarTela("lista");

  if (todosItens.length > 0) {
    renderizarResultados();
    return;
  }

  areaLista.innerHTML = `<div class="hinos-status">Carregando hinário...</div>`;
  try {
    const resp = await fetch(CAMINHO_HINOS);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const dados = await resp.json();
    todosItens = Array.isArray(dados) ? dados.map(normalizarItemDados) : [];

    listaHinos = todosItens
      .filter((item) => item.tipo === "hino")
      .sort((a, b) => Number(a.numero) - Number(b.numero));

    listaCoros = todosItens
      .filter((item) => item.tipo === "coro")
      .sort((a, b) => Number(a.numero) - Number(b.numero));

    renderizarResultados();
  } catch (err) {
    console.error("Erro ao carregar hinário:", err);
    areaLista.innerHTML = `
      <div class="hinos-status">
        <strong>Não foi possível carregar o hinário.</strong><br><br>
        Verifique se o arquivo <code>data/hinos.json</code> está na pasta <code>data/</code>.
      </div>
    `;
  }
}

function obterEstrofesItem(item) {
  if (Array.isArray(item.estrofes) && item.estrofes.length > 0) {
    return item.estrofes;
  }
  return String(item.letra || "")
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function obterCorosItem(item) {
  if (Array.isArray(item.coros)) return item.coros;
  if (item.coro && String(item.coro).trim()) {
    return [{ texto: String(item.coro), aposEstrofe: 1 }];
  }
  return [];
}

function filtrarPorHino(termoBruto) {
  const termoNorm = normalizar(termoBruto);
  const ehNumero = /^\d+$/.test(termoBruto);

  return listaHinos
    .map((hino, idx) => ({ item: hino, index: idx, tipo: "hino" }))
    .filter(({ item }) => {
      if (!termoNorm) return true;
      const numStr = String(item.numero || "");
      if (ehNumero) {
        return numStr === termoBruto || numStr.startsWith(termoBruto);
      }
      return normalizar(`${item.numero} ${item.titulo || ""}`).includes(termoNorm);
    });
}

function filtrarPorCoro(termoBruto) {
  const termoNorm = normalizar(termoBruto);
  const ehNumero = /^\d+$/.test(termoBruto);

  return listaCoros
    .map((coro, idx) => ({ item: coro, index: idx, tipo: "coro" }))
    .filter(({ item }) => {
      if (!termoNorm) return true;
      const numStr = String(item.numero || "");
      if (ehNumero) {
        return numStr === termoBruto || numStr.startsWith(termoBruto);
      }
      return normalizar(`${item.numero} ${item.titulo || ""}`).includes(termoNorm);
    });
}

function buscarFrasesNosItens(termoBruto) {
  const termoNorm = normalizar(termoBruto).trim();
  const palavras = termoNorm.split(/\s+/).filter(Boolean);
  if (!palavras.length) return [];

  const resultados = [];

  const processarColecao = (colecao, tipo) => {
    colecao.forEach((item, index) => {
      const estrofes = obterEstrofesItem(item);

      estrofes.forEach((estrofe, idxEstrofe) => {
        estrofe.split("\n").forEach((verso) => {
          const linha = verso.trim();
          if (!linha) return;
          const linhaNorm = normalizar(linha);
          const bateu =
            linhaNorm.includes(termoNorm) ||
            palavras.every((p) => linhaNorm.includes(p));

          if (bateu) {
            resultados.push({
              tipo,
              index,
              item,
              frase: linha,
              local: `Estrofe ${idxEstrofe + 1}`
            });
          }
        });
      });

      const coros = obterCorosItem(item);
      coros.forEach((coroObj, idxCoro) => {
        coroObj.texto.split("\n").forEach((verso) => {
          const linha = verso.trim();
          if (!linha) return;
          const linhaNorm = normalizar(linha);
          const bateu =
            linhaNorm.includes(termoNorm) ||
            palavras.every((p) => linhaNorm.includes(p));

          if (bateu) {
            resultados.push({
              tipo,
              index,
              item,
              frase: linha,
              local: coros.length > 1 ? `Coro ${idxCoro + 1}` : "Coro"
            });
          }
        });
      });
    });
  };

  processarColecao(listaHinos, "hino");
  processarColecao(listaCoros, "coro");

  return resultados;
}

function montarCartao(entrada) {
  const { item, index, tipo } = entrada;
  const prefixo = tipo === "coro" ? "Coro" : "Hino";
  return `
    <button type="button" class="hino-card-btn" data-tipo="${tipo}" data-index="${index}">
      <span class="hino-card-num">${prefixo} ${escaparHtml(item.numero)}</span>
      <span class="hino-card-titulo">${escaparHtml(item.titulo)}</span>
    </button>
  `;
}

function montarSecao(titulo, entradas) {
  if (!entradas.length) return "";
  return `
    <h2 class="hinos-grupo-titulo">${escaparHtml(titulo)} (${entradas.length})</h2>
    <div class="hinos-grid">
      ${entradas.map(montarCartao).join("")}
    </div>
  `;
}

function renderizarResultados() {
  mostrarTela("lista");

  const termoHino = (inputBuscaHino ? inputBuscaHino.value : "").trim();
  const termoCoro = (inputBuscaCoro ? inputBuscaCoro.value : "").trim();
  const termoFrase = (inputBuscaFrase ? inputBuscaFrase.value : "").trim();

  let html = "";

  if (termoFrase) {
    const ocorrencias = buscarFrasesNosItens(termoFrase);

    if (!ocorrencias.length) {
      areaLista.innerHTML = `<div class="hinos-status">Nenhuma frase encontrada para "${escaparHtml(termoFrase)}".</div>`;
      return;
    }

    const totalHinosUnicos = new Set(
      ocorrencias.map((o) => `${o.tipo}-${o.item.numero}`)
    ).size;

    html += `
      <h2 class="hinos-grupo-titulo">
        Frases encontradas (${ocorrencias.length} em ${totalHinosUnicos} ${totalHinosUnicos === 1 ? "hino/coro" : "hinos/coros"})
      </h2>
      <div class="hinos-frases-lista">
        ${ocorrencias
          .map((oc) => {
            const prefixo = oc.tipo === "coro" ? "Coro" : "Hino";
            return `
              <button type="button" class="hino-frase-card" data-tipo="${oc.tipo}" data-index="${oc.index}">
                <span class="hino-frase-verso">“${destacarPalavras(oc.frase, termoFrase, false)}”</span>
                <span class="hino-frase-ref">${prefixo} ${escaparHtml(oc.item.numero)} — ${escaparHtml(oc.item.titulo)} (${oc.local})</span>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  } else if (termoHino) {
    const encontradosHinos = filtrarPorHino(termoHino);
    html += montarSecao("Hinos", encontradosHinos);

    if (!html.trim()) {
      areaLista.innerHTML = `<div class="hinos-status">Nenhum hino encontrado para "${escaparHtml(termoHino)}".</div>`;
      return;
    }
  } else if (termoCoro) {
    const encontradosCoros = filtrarPorCoro(termoCoro);
    html += montarSecao("Coros", encontradosCoros);

    if (!html.trim()) {
      areaLista.innerHTML = `<div class="hinos-status">Nenhum coro encontrado para "${escaparHtml(termoCoro)}".</div>`;
      return;
    }
  } else {
    html += montarSecao("Hinos", filtrarPorHino(""));
    html += montarSecao("Coros", filtrarPorCoro(""));
  }

  if (!html.trim()) {
    areaLista.innerHTML = `<div class="hinos-status">Nenhum resultado encontrado.</div>`;
    return;
  }

  areaLista.innerHTML = html;
  areaLista.scrollTop = 0;

  areaLista.querySelectorAll(".hino-card-btn, .hino-frase-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tipo = btn.getAttribute("data-tipo");
      const idx = Number(btn.getAttribute("data-index"));
      abrirItem(tipo, idx);
    });
  });
}

function renderizarBlocoCoro(texto, termoFrase) {
  return `
    <div class="hino-coro">
      <p class="hino-estrofe-texto">${destacarPalavras(texto, termoFrase, true)}</p>
    </div>
  `;
}

export function abrirItem(tipo, index) {
  const colecao = tipo === "coro" ? listaCoros : listaHinos;
  if (index < 0 || index >= colecao.length) return;

  grupoLeituraAtual = tipo;
  indiceLeituraAtual = index;
  const item = colecao[index];
  const rotuloTipo = tipo === "coro" ? "Coro" : "Hino";
  const termoFraseAtual = null;

  limparBarrasBusca();
  renderizarResultados();

  mostrarTela("leitura");
  tituloTopo.textContent = `${rotuloTipo} ${item.numero} — ${item.titulo}`;
  indicadorNum.textContent = `${rotuloTipo} ${item.numero}`;
  btnAnterior.disabled = index <= 0;
  btnProximo.disabled = index >= colecao.length - 1;

  const estrofes = obterEstrofesItem(item);
  const coros = obterCorosItem(item);

  const corosPorEstrofe = new Map();
  const corosNoFim = [];

  coros.forEach((c) => {
    if (c.aposEstrofe === "fim") {
      corosNoFim.push(c.texto);
    } else {
      const alvo = Math.min(Math.max(1, Number(c.aposEstrofe) || 1), Math.max(1, estrofes.length));
      if (!corosPorEstrofe.has(alvo)) corosPorEstrofe.set(alvo, []);
      corosPorEstrofe.get(alvo).push(c.texto);
    }
  });

  const corpoEstrofesHtml = estrofes
    .map((estrofe, i) => {
      const numEstrofe = i + 1;
      const blocoEstrofe = `
        <div class="hino-estrofe">
          <span class="hino-estrofe-num">${numEstrofe}</span>
          <p class="hino-estrofe-texto">${destacarPalavras(estrofe, termoFraseAtual, true)}</p>
        </div>
      `;

      const corosApos = (corosPorEstrofe.get(numEstrofe) || [])
        .map((txt) => renderizarBlocoCoro(txt, termoFraseAtual))
        .join("");

      return blocoEstrofe + corosApos;
    })
    .join("");

  const corosFinaisHtml = corosNoFim
    .map((txt) => renderizarBlocoCoro(txt, termoFraseAtual))
    .join("");

  areaLeitura.innerHTML = `
    <article class="hino-leitura-card">
      <div class="hino-cabecalho-leitura">
        <span class="hino-numero-destaque">${rotuloTipo} ${escaparHtml(item.numero)}</span>
        <h2>${escaparHtml(item.titulo)}</h2>
      </div>
      <div class="hino-corpo-letra">
        ${corpoEstrofesHtml}
        ${corosFinaisHtml}
      </div>
    </article>
  `;
  areaLeitura.scrollTop = 0;
}

function irAnterior() {
  if (indiceLeituraAtual > 0) {
    abrirItem(grupoLeituraAtual, indiceLeituraAtual - 1);
  }
}

function irProximo() {
  const colecao = grupoLeituraAtual === "coro" ? listaCoros : listaHinos;
  if (indiceLeituraAtual >= 0 && indiceLeituraAtual < colecao.length - 1) {
    abrirItem(grupoLeituraAtual, indiceLeituraAtual + 1);
  }
}

function aplicarEscala() {
  escalaFonte = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, Number(escalaFonte.toFixed(2))));
  if (containerHinos) {
    containerHinos.style.setProperty("--escala-hino", String(escalaFonte));
  }
  if (badgeFonte) badgeFonte.textContent = `${Math.round(escalaFonte * 100)}%`;
  if (btnFonteMenos) btnFonteMenos.disabled = escalaFonte <= ESCALA_MIN + 0.001;
  if (btnFonteMais) btnFonteMais.disabled = escalaFonte >= ESCALA_MAX - 0.001;
  try {
    localStorage.setItem(CHAVE_ESCALA_HINOS, String(escalaFonte));
  } catch (_) {}
}

function carregarEscala() {
  try {
    const salvo = localStorage.getItem(CHAVE_ESCALA_HINOS);
    if (salvo !== null && !Number.isNaN(parseFloat(salvo))) {
      escalaFonte = parseFloat(salvo);
    }
  } catch (_) {}
  aplicarEscala();
}

if (inputBuscaHino) {
  inputBuscaHino.addEventListener("input", () => {
    if (inputBuscaCoro) inputBuscaCoro.value = "";
    if (inputBuscaFrase) inputBuscaFrase.value = "";
    renderizarResultados();
  });
}

if (inputBuscaCoro) {
  inputBuscaCoro.addEventListener("input", () => {
    if (inputBuscaHino) inputBuscaHino.value = "";
    if (inputBuscaFrase) inputBuscaFrase.value = "";
    renderizarResultados();
  });
}

if (inputBuscaFrase) {
  inputBuscaFrase.addEventListener("input", () => {
    if (inputBuscaHino) inputBuscaHino.value = "";
    if (inputBuscaCoro) inputBuscaCoro.value = "";
    renderizarResultados();
  });
}

if (btnVoltarLista) {
  btnVoltarLista.addEventListener("click", () => {
    limparBarrasBusca();
    renderizarResultados();
    mostrarTela("lista");
  });
}

if (btnAnterior) btnAnterior.addEventListener("click", irAnterior);
if (btnProximo) btnProximo.addEventListener("click", irProximo);
if (btnFonteMenos) {
  btnFonteMenos.addEventListener("click", () => {
    escalaFonte -= ESCALA_PASSO;
    aplicarEscala();
  });
}
if (btnFonteMais) {
  btnFonteMais.addEventListener("click", () => {
    escalaFonte += ESCALA_PASSO;
    aplicarEscala();
  });
}
if (btnVoltarMenu) {
  btnVoltarMenu.addEventListener("click", () => {
    limparBarrasBusca();
    window.dispatchEvent(new CustomEvent("hinos:voltar-menu"));
  });
}

document.addEventListener("keydown", (e) => {
  const visivel = containerHinos && window.getComputedStyle(containerHinos).display !== "none";
  if (!visivel) return;

  if (
    document.activeElement === inputBuscaHino ||
    document.activeElement === inputBuscaCoro ||
    document.activeElement === inputBuscaFrase
  ) {
    return;
  }

  if (telaLeitura.classList.contains("ativa")) {
    if (e.key === "ArrowLeft") irAnterior();
    else if (e.key === "ArrowRight") irProximo();
    else if (e.key === "Escape") {
      e.preventDefault();
      limparBarrasBusca();
      renderizarResultados();
      mostrarTela("lista");
    }
  }
});

carregarEscala();