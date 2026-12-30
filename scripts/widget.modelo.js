// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: moon;

// CÉU NO BOLSO: widget para o app Scriptable (tamanhos pequeno e médio).
// Mostra os planetas visíveis agora. Tocar no widget abre a página.

// Endereço da página. Vazio = o toque não abre a página.
const PAGINA = "__PAGINA__";
// Lugar fixo, se não quiser usar o GPS. Ex.: const LUGAR = { lat: -23.55, lon: -46.63 };
const LUGAR = null;

const CORES = { fundo1: "#0b1226", fundo2: "#1b1a2b", texto: "#eef1f8", suave: "#a7b2ca", ambar: "#ffb84d" };
const DIRECOES = ["norte", "nordeste", "leste", "sudeste", "sul", "sudoeste", "oeste", "noroeste"];
const direcao = (az) => DIRECOES[Math.round(az / 45) % 8];

// A última posição fica guardada só no aparelho, para quando o GPS não responder.
async function lugarAtual() {
  if (LUGAR) return LUGAR;
  const chave = "ceu-no-bolso-lugar";
  try {
    Location.setAccuracyToThreeKilometers();
    const p = await Location.current();
    const l = { lat: p.latitude, lon: p.longitude };
    Keychain.set(chave, JSON.stringify(l));
    return l;
  } catch (e) {
    return Keychain.contains(chave) ? JSON.parse(Keychain.get(chave)) : null;
  }
}

function planetasAgora(lugar, data) {
  const sol = Ceu.posicao("Sun", data, lugar), lua = Ceu.posicao("Moon", data, lugar);
  const c = { ceu: "cidade", solAlt: sol.alt, limite: Ceu.limiteAgora("cidade", sol.alt, lua.alt, lua.iluminado) };
  const todos = Ceu.SISTEMA.filter((s) => s.id !== "Sun" && s.id !== "Moon").map((s) => {
    const p = Ceu.posicao(s.id, data, lugar);
    return { ...s, ...p, ver: Ceu.visibilidade({ ...p, optico: s.optico }, c) };
  });
  return { dia: sol.alt > -4, todos, visiveis: todos.filter((p) => p.ver.cod === "olho").sort((a, b) => a.mag - b.mag) };
}

// Quando nada está visível: qual planeta a olho nu aparece primeiro nas próximas 24 horas?
function proximo(lugar, data) {
  for (let m = 20; m <= 1440; m += 20) {
    const d = new Date(data.getTime() + m * 60000), v = planetasAgora(lugar, d).visiveis[0];
    if (v) return { ...v, quando: d };
  }
  return null;
}
const hora = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

function escrever(onde, texto, fonte, cor, linhas = 1) {
  const t = onde.addText(texto);
  t.font = fonte; t.textColor = new Color(cor); t.lineLimit = linhas; t.minimumScaleFactor = 0.7;
  return t;
}

async function criarWidget(familia) {
  const w = new ListWidget(), g = new LinearGradient(), medio = familia !== "small", agora = new Date();
  g.colors = [new Color(CORES.fundo1), new Color(CORES.fundo2)]; g.locations = [0, 1];
  w.backgroundGradient = g; w.setPadding(14, 14, 12, 14);
  if (PAGINA) w.url = PAGINA;
  w.refreshAfterDate = new Date(agora.getTime() + 15 * 60000);

  const lugar = await lugarAtual();
  if (!lugar) {
    escrever(w, "Sem localização", Font.boldSystemFont(16), CORES.ambar);
    w.addSpacer(4);
    escrever(w, "Abra este script no Scriptable e permita a localização.", Font.systemFont(13), CORES.texto, 4);
    return w;
  }
  const { visiveis, dia } = planetasAgora(lugar, agora);
  escrever(w, medio ? "Planetas visíveis agora" : "Planetas agora", Font.semiboldSystemFont(13), CORES.ambar);
  w.addSpacer(medio ? 8 : 6);

  if (!visiveis.length) {
    const p = proximo(lugar, agora);
    escrever(w, dia ? "De dia não dá para ver" : "Nenhum no céu", Font.boldSystemFont(medio ? 20 : 16), CORES.texto, 2);
    if (p) { w.addSpacer(4); escrever(w, `${p.nome} a partir das ${hora(p.quando)}, ${direcao(p.az)}`, Font.systemFont(medio ? 16 : 14), CORES.suave, 3); }
  }
  for (const p of visiveis.slice(0, medio ? 4 : 3)) {
    if (medio) {
      const l = w.addStack(); l.layoutHorizontally(); l.centerAlignContent();
      escrever(l, p.nome, Font.boldSystemFont(18), p.cor);
      l.addSpacer();
      escrever(l, `${direcao(p.az)}, ${Math.round(p.alt)}° de altura`, Font.systemFont(16), CORES.texto);
      w.addSpacer(3);
    } else {
      escrever(w, p.nome, Font.boldSystemFont(16), p.cor);
      escrever(w, `${direcao(p.az)}, ${Math.round(p.alt)}° alt.`, Font.systemFont(13), CORES.texto);
      w.addSpacer(3);
    }
  }
  w.addSpacer();
  escrever(w, `Calculado às ${hora(agora)}`, Font.systemFont(11), CORES.suave);
  return w;
}

// ---- Cálculo dos astros: Astronomy Engine 2.1.19, (c) 2019-2023 Don Cross, licença MIT (texto abaixo).
__MOTOR__
// ---- Fim do cálculo dos astros

const widget = await criarWidget(config.widgetFamily || "medium");
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
