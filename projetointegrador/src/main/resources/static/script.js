const API_URL = "";
const BUCKET_URL = "https://integrador-s3-242065761170-us-east-1-an.s3.us-east-1.amazonaws.com";
const LAMBDA_URL = "https://i40knsq4gk.execute-api.us-east-1.amazonaws.com/default/salvarRegistros";

const TIPOS = {
  agua:    { rota: "/gastos-agua",    unidade: "L"   },
  energia: { rota: "/gastos-energia", unidade: "kWh" }
};

const estado = { agua: [], energia: [] };
const editando = { agua: null, energia: null };

function formatarNumero(n) {
  return Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

function formatarData(iso) {
  const [ano, mes, dia] = String(iso).split("-");
  return `${dia}/${mes}/${ano}`;
}

const elTbody = (tipo) => document.querySelector(`#${tipo} tbody`);
const elTotal = (tipo) => document.querySelector(`#${tipo} .totais p`);
const elForm  = (tipo) => document.querySelector(`.cartao.${tipo} form`);

// Chamada à API. POST, PUT e DELETE devolvem a lista atualizada.
async function requisicao(tipo, metodo = "GET", corpo = null, id = "") {
  const opcoes = { method: metodo, headers: {} };
  if (corpo) {
    opcoes.headers["Content-Type"] = "application/json";
    opcoes.body = JSON.stringify(corpo);
  }
  const sufixo = id !== "" ? `/${id}` : "";
  const resp = await fetch(`${API_URL}${TIPOS[tipo].rota}${sufixo}`, opcoes);
  if (!resp.ok) throw new Error(`Erro ${resp.status}`);
  return resp.json();
}

function linhaNormal(item, unidade) {
  return `
    <tr data-id="${item.id}">
      <td>${formatarData(item.data)}</td>
      <td>${formatarNumero(item.consumo)} ${unidade}</td>
      <td class="acoes">
        <a href="#" data-acao="atualizar">Atualizar</a>
        <a href="#" data-acao="apagar" class="apagar">Apagar</a>
      </td>
    </tr>`;
}

function linhaEdicao(item) {
  return `
    <tr data-id="${item.id}">
      <td><input type="date" value="${item.data}" required></td>
      <td><input type="number" min="0" step="0.01" value="${Number(item.consumo)}" required></td>
      <td class="acoes">
        <a href="#" data-acao="salvar">Salvar</a>
        <a href="#" data-acao="cancelar">Cancelar</a>
      </td>
    </tr>`;
}

function renderizar(tipo) {
  const { unidade } = TIPOS[tipo];
  const lista = estado[tipo];

  const total = lista.reduce((soma, item) => soma + Number(item.consumo), 0);
  elTotal(tipo).innerHTML = `<strong>${formatarNumero(total)} ${unidade}</strong> consumo total`;

  if (lista.length === 0) {
    elTbody(tipo).innerHTML = `<tr><td colspan="3">Nenhum registro cadastrado.</td></tr>`;
    return;
  }

  elTbody(tipo).innerHTML = lista
    .map((item) => (item.id === editando[tipo] ? linhaEdicao(item) : linhaNormal(item, unidade)))
    .join("");
}

async function carregar(tipo) {
  try {
    estado[tipo] = await requisicao(tipo);
    renderizar(tipo);
    return true;
  } catch (erro) {
    elTbody(tipo).innerHTML =
      `<tr><td colspan="3">Não foi possível carregar os dados. O servidor está ligado?</td></tr>`;
    return false;
  }
}

for (const tipo of Object.keys(TIPOS)) {

  const form = elForm(tipo);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const botao = form.querySelector("button");
    const textoOriginal = botao.textContent;
    botao.disabled = true;

    try {
      estado[tipo] = await requisicao(tipo, "POST", {
        data: form.elements.namedItem("data").value,
        consumo: Number(form.elements.namedItem("consumo").value)
      });
      editando[tipo] = null;
      renderizar(tipo);
      aposAlterar(tipo, "criar");
      form.reset();
      botao.textContent = "Cadastrado!";
    } catch (erro) {
      alert("Não foi possível cadastrar. Verifique se o servidor está ligado.");
    }

    setTimeout(() => {
      botao.textContent = textoOriginal;
      botao.disabled = false;
    }, 1200);
  });

  elTbody(tipo).addEventListener("click", async (e) => {
    const link = e.target.closest("a[data-acao]");
    if (!link) return;
    e.preventDefault();

    const tr = link.closest("tr");
    const id = Number(tr.dataset.id);

    try {
      switch (link.dataset.acao) {
        case "atualizar":
          editando[tipo] = id;
          renderizar(tipo);
          break;

        case "cancelar":
          editando[tipo] = null;
          renderizar(tipo);
          break;

        case "salvar": {
          const campoData = tr.querySelector('input[type="date"]');
          const campoConsumo = tr.querySelector('input[type="number"]');
          if (!campoData.reportValidity() || !campoConsumo.reportValidity()) return;

          estado[tipo] = await requisicao(tipo, "PUT", {
            id: id,
            data: campoData.value,
            consumo: Number(campoConsumo.value)
          });
          editando[tipo] = null;
          renderizar(tipo);
          aposAlterar(tipo, "atualizar");
          break;
        }

        case "apagar":
          if (!confirm("Apagar este registro?")) return;
          estado[tipo] = await requisicao(tipo, "DELETE", null, id);
          if (editando[tipo] === id) editando[tipo] = null;
          renderizar(tipo);
          aposAlterar(tipo, "apagar");
          break;
      }
    } catch (erro) {
      alert("Não foi possível concluir a ação. Verifique se o servidor está ligado.");
    }
  });
}

// ---------- calculadora ----------

document.getElementById("form-calc").addEventListener("submit", (e) => {
  e.preventDefault();

  const potencia = Number(document.getElementById("potencia").value); // W
  const horas    = Number(document.getElementById("horas").value);    // h/dia
  const dias     = Number(document.getElementById("dias").value);
  const tarifa   = Number(document.getElementById("tarifa").value);   // R$/kWh

  const kwh = (potencia / 1000) * horas * dias;
  const custo = kwh * tarifa;

  document.getElementById("res-kwh").value =
    kwh.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  document.getElementById("res-custo").value =
    custo.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  document.getElementById("resultado").hidden = false;
});

// ---------- calculadora de água ----------

document.getElementById("form-calc-agua").addEventListener("submit", (e) => {
  e.preventDefault();

  const vazao   = Number(document.getElementById("agua-vazao").value);   // L/min
  const minutos = Number(document.getElementById("agua-minutos").value); // min/dia
  const dias    = Number(document.getElementById("agua-dias").value);
  const tarifa  = Number(document.getElementById("agua-tarifa").value);  // R$/m³

  const litros = vazao * minutos * dias;
  const m3 = litros / 1000;
  const custo = m3 * tarifa;

  document.getElementById("res-litros").value =
    litros.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  document.getElementById("res-m3").value =
    m3.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  document.getElementById("res-custo-agua").value =
    custo.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  document.getElementById("resultado-agua").hidden = false;
});

// ---------- dashboard (Lambda + S3) ----------

const graficos = {};
const CORES = { agua: "#166a8f", energia: "#b56a10" };

// Envia a lista atual para a Lambda, que grava o JSON no S3.
async function sincronizarS3(tipo, acao) {
  try {
    const resp = await fetch(LAMBDA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, acao, registros: estado[tipo] })
    });
    return resp.ok;
  } catch (erro) {
    console.warn("Lambda indisponível:", erro);
    return false;
  }
}

// Lê o JSON gravado no S3 e desenha estatísticas, gráfico e tabela.
async function atualizarDashboard(tipo, lambdaOk = true) {
  const { unidade } = TIPOS[tipo];
  const elStats = document.getElementById(`stats-${tipo}`);
  const elUltimos = document.getElementById(`ultimos-${tipo}`);
  const elFonte = document.getElementById(`fonte-${tipo}`);
  const avisoLambda = lambdaOk ? "" : " A Lambda não respondeu (veja o Console, F12).";

  try {
    const resp = await fetch(`${BUCKET_URL}/dados/${tipo}.json?t=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const dados = await resp.json();
    const s = dados.estatisticas;
    const sinal = s.variacao_percentual > 0 ? "+" : "";

    elStats.innerHTML = `
      <li><span>Total</span><strong>${formatarNumero(s.total)} ${unidade}</strong></li>
      <li><span>Média</span><strong>${formatarNumero(s.media)} ${unidade}</strong></li>
      <li><span>Maior</span><strong>${formatarNumero(s.maximo)} ${unidade}</strong></li>
      <li><span>Menor</span><strong>${formatarNumero(s.minimo)} ${unidade}</strong></li>
      <li class="${s.alerta ? "alerta" : ""}"><span>Último vs média</span>
        <strong>${sinal}${s.variacao_percentual}%</strong></li>`;

    elUltimos.innerHTML = dados.registros.slice(-5).reverse()
      .map((r) => `<tr><td>${formatarData(r.data)}</td><td>${formatarNumero(r.consumo)} ${unidade}</td></tr>`)
      .join("") || `<tr><td colspan="2">Nenhum registro.</td></tr>`;

    elFonte.textContent =
      `Fonte: Amazon S3 · atualizado em ${new Date(dados.atualizado_em).toLocaleString("pt-BR")}.${avisoLambda}`;

    if (typeof Chart === "undefined") {
      elFonte.textContent += " Gráfico indisponível: o Chart.js não carregou.";
      return;
    }
    if (graficos[tipo]) graficos[tipo].destroy();
    graficos[tipo] = new Chart(document.getElementById(`grafico-${tipo}`), {
      type: tipo === "agua" ? "line" : "bar",
      data: {
        labels: dados.registros.map((r) => formatarData(r.data)),
        datasets: [{
          label: `Consumo (${unidade})`,
          data: dados.registros.map((r) => r.consumo),
          borderColor: CORES[tipo],
          backgroundColor: CORES[tipo] + "99",
          tension: 0.3
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  } catch (erro) {
    elStats.innerHTML = "";
    elUltimos.innerHTML = "";
    elFonte.textContent = `Não foi possível ler os dados do S3 (${erro.message}).${avisoLambda}`;
  }
}

async function aposAlterar(tipo, acao) {
  const ok = await sincronizarS3(tipo, acao);
  await atualizarDashboard(tipo, ok);
}

for (const tipo of Object.keys(TIPOS)) {
  carregar(tipo).then((ok) => {
    if (ok) aposAlterar(tipo, "carga_inicial");
    else atualizarDashboard(tipo, false);
  });
}
