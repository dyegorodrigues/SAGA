import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { chaveDaFala } from "../src/audio/chaveDaFala.ts";

const url = new URL(process.argv[2] ?? "http://127.0.0.1:3000/SAGA/");
assert.equal(url.search, "");
const executablePath = [process.env.SONDA_CHROME, "/usr/bin/chromium", chromium.executablePath()]
  .find(path => path && existsSync(path));
assert.ok(executablePath, "Defina SONDA_CHROME com o caminho do Chrome ou Chromium.");
const output = await mkdtemp(join(tmpdir(), "saga-dojo-"));
const browser = await chromium.launch({ executablePath });
const viewport = { width: 360, height: 560 };

try {
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    window.falasEncerradas = [];
    const AudioNativo = window.Audio;
    window.Audio = class extends AudioNativo {
      constructor(url) {
        super(url);
        this.addEventListener("ended", () => window.falasEncerradas.push(this.src));
      }
    };
  });
  const page = await context.newPage();
  const toque = await context.newCDPSession(page);
  page.setDefaultTimeout(20000);
  const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const stage = page.getByTestId("visual-addition-f13");
  const grupos = () => stage.locator("[data-visual-addition-group]").evaluateAll(
    nodes => nodes.map(group => group.querySelectorAll("span[aria-hidden]").length),
  );
  const errors = [];
  const audios = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    const resource = new URL(response.url());
    if (resource.origin === url.origin && response.status() >= 400) errors.push(`${response.status()} ${resource.pathname}`);
    if (resource.origin === url.origin && response.ok() && /cadu-.*\.mp3$/.test(resource.pathname)) audios.push(resource.pathname);
  });

  const contarFinaisDeAudio = () => page.evaluate(() => window.falasEncerradas.length);
  async function esperarFala(texto, desde = 0) {
    await page.waitForFunction(({ arquivo, inicio }) =>
      window.falasEncerradas.slice(inicio).some(url => url.endsWith(arquivo)),
    { arquivo: `cadu-${chaveDaFala(texto)}.mp3`, inicio: desde });
  }

  async function verificarEncaixe(valor) {
    await page.waitForFunction(numero => {
      const sapo = document.querySelector("[data-reta-personagem]").getBoundingClientRect();
      const marca = document.querySelector(`[data-reta-tick="${numero}"]`).getBoundingClientRect();
      return Math.abs((sapo.left + sapo.right) / 2 - (marca.left + marca.right) / 2) < 1;
    }, valor, { timeout: 1500 });
  }

  async function avancar(ultima) {
    const next = button(ultima ? "Ver Resultado" : "Avançar");
    await next.waitFor();
    try {
      await next.tap({ timeout: 1400 });
    } catch (error) {
      if (error.name !== "TimeoutError") throw error;
      await next.waitFor({ state: "hidden", timeout: 6500 });
    }
  }

  async function responderSomas(numeroDeQuestoes) {
    for (let i = 0; i < numeroDeQuestoes; i += 1) {
      await stage.locator("[data-visual-addition-group]").first().waitFor();
      const groups = await grupos();
      assert.equal(groups.length, 2);
      await button(`Responder ${groups[0] + groups[1]}`).tap();
      await button(`Confirmar: ${groups[0] + groups[1]}`).tap();
      await avancar(i === 3);
    }
  }

  async function jogarOlhometro(pularAula = false, total = 4, resumo) {
    if (pularAula) await button("Agora eu tento").tap();
    const relance = page.getByRole("group", { name: "a área do relance" }).locator("[data-marked]");
    const alternativas = page.getByRole("group", { name: "Alternativas" });
    for (let i = 0; i < total; i += 1) {
      await relance.first().waitFor();
      const n = await relance.count();
      assert.ok(n > 0);
      await alternativas.getByRole("button", { name: String(n), exact: true }).tap();
      await button(/^confirmar:/i).tap();
      await avancar(i === total - 1);
    }
    if (resumo) await page.getByText(resumo, { exact: true }).waitFor();
    await button(/Ver Outros Jogos/i).tap();
    await button("Dojo").tap();
  }

  async function jogarPasso(nivel) {
    await button(`O Passo Seguinte, nível ${nivel} de 5`).tap();
    const reta = page.locator("[data-reta-surface]");
    const sapo = reta.locator("[data-reta-personagem]");
    let antecessor;
    for (let i = 0; i < 4; i += 1) {
      if (nivel === 2 && i === 3) {
        const pergunta = page.getByText(/^Qual número vem antes de (\d+)\?$/);
        const origem = Number((await pergunta.innerText()).match(/\d+/)[0]);
        antecessor = origem - 1;
        assert.equal(await reta.count(), 0);
        await esperarFala(`Qual número vem antes de ${origem}?`);
        await button(String(antecessor)).tap();
        await button(`Confirmar: ${antecessor}`).tap();
        await avancar(true);
        break;
      }
      await sapo.waitFor();
      const partida = Number(await sapo.getAttribute("data-posicao"));
      const resposta = partida + 1;
      await page.getByText(`Qual número vem depois de ${partida}?`, { exact: true }).waitFor();
      assert.equal(await button(/^\d+$/).count(), 0, "A reta tem uma só porta de resposta");
      const marca = reta.locator(`[data-reta-tick="${resposta}"]`);
      if (nivel === 1 && i === 0) {
        await esperarFala(`Qual número vem depois de ${partida}?`);
        await reta.scrollIntoViewIfNeeded();
        await verificarEncaixe(partida);
        const origem = await reta.locator(`[data-reta-tick="${partida}"]`).boundingBox();
        const destino = await marca.boundingBox();
        const centro = origem.x + origem.width / 2;
        const passo = destino.x + destino.width / 2 - centro;
        const y = origem.y + origem.height / 2;
        const quantidadeDeFalas = await contarFinaisDeAudio();
        await toque.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: centro + passo * 0.1, y }] });
        await toque.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: centro + passo * 0.7, y }] });
        await verificarEncaixe(resposta);
        assert.equal(Number(await sapo.getAttribute("data-posicao")), partida, "Arrastar prepara a escolha");
        await toque.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await esperarFala(String(resposta), quantidadeDeFalas);
        await verificarEncaixe(resposta);
        assert.equal(Number(await sapo.getAttribute("data-posicao")), resposta);
        await page.screenshot({ path: join(output, "05-sapinho-encaixado.png") });
        const antesDeConfirmar = await contarFinaisDeAudio();
        // O toque de confirmação tem duração física na mesma sessão do arrasto.
        const confirmar = button(new RegExp(`^confirmar: ${resposta}$`, "i"));
        await confirmar.scrollIntoViewIfNeeded();
        const caixa = await confirmar.boundingBox();
        const ponto = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
        await toque.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [ponto] });
        await page.waitForTimeout(90);
        await toque.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await page.getByText(`Resultado: ${resposta}`, { exact: true }).waitFor();
        await esperarFala(String(resposta), antesDeConfirmar);
      } else {
        // Os botões de marca atendem teclado. O toque físico vem pela superfície.
        await reta.scrollIntoViewIfNeeded();
        const box = await marca.boundingBox();
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await button(new RegExp(`^confirmar: ${resposta}$`, "i")).tap();
      }
      await avancar(i === 3);
    }
    await button(/Ver Outros Jogos/i).tap();
    await button("Dojo").tap();
    return antecessor;
  }

  await page.goto(url.href);
  await button("Começar sem Conta").tap();
  await button(/Criar Primeiro Perfil/).tap();
  await page.getByPlaceholder(/Ex: Pedro/).fill("Iara Teste");
  await button(/Começar Aventura/).tap();
  await button(/Iara Teste/).tap();
  await button("Dojo").tap();
  await button("Jardim").tap();
  const niveisSomar = page.getByLabel("Escolher nível de Somar");
  await niveisSomar.tap();
  assert.ok(await button("Somar, nível 1").isVisible());
  assert.equal(await button("Somar, nível 2").count(), 0);
  assert.ok(await button("Continuar no automático em Somar").isVisible());
  await page.screenshot({ path: join(output, "07-niveis-desde-o-inicio.png") });
  await niveisSomar.tap();
  await jogarPasso(1);
  const antecessor = await jogarPasso(2);
  assert.ok(antecessor >= 1);
  await button("O Passo Seguinte, degrau 1 de 5").waitFor();
  await button("Olhômetro Relâmpago, nível 1 de 5").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(output, "01-jardim-iniciante.png") });
  await button("Olhômetro Relâmpago, nível 1 de 5").tap();
  await jogarOlhometro(true);
  await button("Olhômetro Relâmpago, nível 2 de 5").tap();
  await jogarOlhometro();
  await page.getByLabel("Escolher degrau de Olhômetro Relâmpago").tap();
  await button("Olhômetro Relâmpago, degrau 1").tap();
  await jogarOlhometro(false, 8, "Revisão do degrau 1");
  const jardim = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("mk-state-v1"));
    return saved.dojoTracks[saved.kids[0].id].JD1;
  });
  assert.equal(jardim.currentStep, 1);
  assert.equal(jardim.goodRounds, 0);

  await button("Dojo do Sensei").tap();
  await button(/Templo da Adição.*Jogar com figuras/).tap();
  await button("Agora eu tento").tap();
  assert.equal(await stage.getAttribute("data-nivel"), "1");
  await responderSomas(4);
  await page.getByText(/Somar · Nível 2 de 5/).waitFor();
  await button(/Ver Outros Jogos/i).tap();
  await button("Dojo").tap();
  await page.getByLabel("Escolher nível de Somar").tap();
  await button("Somar, nível 1").tap();
  assert.equal(await stage.getAttribute("data-nivel"), "1");
  await responderSomas(4);
  await page.getByText("Revisão do nível 1").waitFor();
  await button(/Ver Outros Jogos/i).tap();
  await button("Dojo").tap();
  await button("Somar").tap();
  assert.equal(await stage.getAttribute("data-nivel"), "2");
  await responderSomas(4);
  await page.getByText(/Somar · Nível 3 de 5/).waitFor();
  await button(/Ver Outros Jogos/i).tap();
  await button("Dojo").tap();
  await button("Dojo do Sensei").tap();
  await button("Escolher nível de Templo da Adição").tap();
  await button(/Nível 1\b.*Até 5/).waitFor();
  assert.ok(await button(/Nível 1\b.*Até 5/).isEnabled());
  assert.ok(await button(/Nível 3\b.*Amigos do 10/).isDisabled());
  await page.screenshot({ path: join(output, "02-templo-liberado.png") });
  await button("Continuar no automático").tap();
  const dojoConta = page.locator("[data-dojo-conta]");
  const termos = (await dojoConta.innerText()).match(/\d+/g).map(Number);
  const totalDojo = termos[0] + termos[1];
  const alternativasDojo = page.getByRole("group", { name: "Alternativas" });
  const respostaDojo = alternativasDojo.getByRole("button", { name: String(totalDojo), exact: true });
  const antesDeEscolher = await contarFinaisDeAudio();
  await respostaDojo.tap();
  await esperarFala(String(totalDojo), antesDeEscolher);
  assert.match(await dojoConta.innerText(), /\?$/);
  assert.equal(await button("Avançar").count(), 0);
  await page.screenshot({ path: join(output, "06-dojo-confirma.png") });
  const antesDoResultado = await contarFinaisDeAudio();
  await button(`Confirmar: ${totalDojo}`).tap();
  await page.getByText(`Resultado: ${totalDojo}`, { exact: true }).waitFor();
  assert.match(await dojoConta.innerText(), new RegExp(`= ${totalDojo}$`));
  await esperarFala(String(totalDojo), antesDoResultado);
  assert.match(await dojoConta.innerText(), new RegExp(`= ${totalDojo}$`));
  await page.waitForFunction(() => document.querySelector("[data-dojo-conta]")?.textContent.endsWith("?"));

  async function terminarRodadaDojo(primeiro) {
    for (let i = primeiro; i < 10; i += 1) {
      const [a, b] = (await dojoConta.innerText()).match(/\d+/g).map(Number);
      const resposta = a + b;
      await alternativasDojo.getByRole("button", { name: String(resposta), exact: true }).tap();
      await button(`Confirmar: ${resposta}`).tap();
      await avancar(i === 9);
    }
  }
  await terminarRodadaDojo(1);
  await page.getByText("Treino automático · Nível 1", { exact: true }).waitFor();
  await button("Jogar de novo").tap();
  await terminarRodadaDojo(0);
  await page.getByText("Treino automático · Nível 2", { exact: true }).waitFor();
  await button(/Ver Outros Jogos/i).tap();
  await button("Dojo").tap();
  await button("Escolher nível de Templo da Adição").tap();
  await button(/Nível 1\b.*Até 5/).tap();
  const contaRevisao = (await dojoConta.innerText()).match(/\d+/g).map(Number);
  assert.ok(contaRevisao[0] + contaRevisao[1] <= 5);
  await button("Sair da missão").tap();
  await button("Dojo").tap();

  await button("Trocar grupos").tap();
  await button("Trocar os grupos").waitFor();
  const [a, b] = await grupos();
  assert.notEqual(a, b);
  assert.equal(await stage.getByRole("button", { name: /^Responder/ }).count(), 0);
  await button("Trocar os grupos").tap();
  assert.deepEqual(await grupos(), [b, a]);
  await button("Contar do maior").tap();
  const maior = Math.max(a, b);
  const contagem = page.getByLabel("Número contado");
  assert.equal(await contagem.innerText(), String(maior));
  for (let n = maior + 1; n <= a + b; n += 1) {
    await button("Contar mais um").tap();
    assert.equal(await contagem.innerText(), String(n));
  }
  await button(`Responder ${a + b}`).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(output, "03-trocar-grupos.png") });
  await button(`Responder ${a + b}`).tap();
  await button(`Confirmar: ${a + b}`).tap();
  await avancar(false);

  await page.reload();
  await button(/Iara Teste/).tap();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("mk-state-v1")));
  const prog = saved.progress[saved.kids[0].id];
  assert.equal(saved.dojoTracks[saved.kids[0].id].dojo_add.currentStep, 2);
  assert.equal(prog["pratica-olhometro"].maxLvl, 3);
  assert.equal(prog["pratica-somar"].maxLvl, 3);
  assert.equal(prog["pratica-trocar"].streak, 0);
  assert.equal(prog["N3.01"], undefined);
  assert.equal(prog["N1.03"], undefined);
  await button("Dojo").tap();
  assert.equal(await button("Montar quantidades").isVisible(), false);
  for (let rodada = 0; rodada < 2; rodada += 1) {
    await button("Contar").tap();
    if (rodada === 0) await button("Agora eu tento").tap();
    const alvos = button(/ainda não contei/);
    for (let i = 0; i < 4; i += 1) {
      await alvos.first().waitFor();
      const aindaNao = await alvos.count();
      const total = aindaNao + await button(/já contei:/).count();
      for (let restam = aindaNao; restam > 0; restam -= 1) await alvos.first().tap();
      await page.getByRole("group", { name: "Teclado", exact: true }).getByRole("button", { name: String(total), exact: true }).tap();
      await button(`Confirmar: ${total}`).tap();
      await avancar(i === 3);
    }
    await button(/Ver Outros Jogos/i).tap();
    await button("Dojo").tap();
  }
  await button("Montar quantidades").tap();
  await button("Agora eu tento").tap();
  await button("Ouvir o pedido de novo").tap();
  const vagas = button("Vaga vazia");
  const pedido = await vagas.count();
  assert.ok(pedido >= 1 && pedido <= 3);
  await page.screenshot({ path: join(output, "04-montar-quantidades.png") });
  for (let vazias = pedido; vazias > 0; vazias -= 1) await vagas.first().tap();
  await avancar(false);
  const comMontagem = await page.evaluate(() => JSON.parse(localStorage.getItem("mk-state-v1")));
  const salvo = comMontagem.progress[saved.kids[0].id];
  assert.equal(salvo["pratica-montar"].ok, 1);
  assert.equal(salvo["N1.13"], undefined);
  assert.ok(audios.length > 0);
  assert.deepEqual(errors, []);
  await writeFile(join(output, "resultado.json"), JSON.stringify({
    viewport, jardim: prog["pratica-olhometro"].maxLvl, templo: prog["pratica-somar"].maxLvl,
    revisao: true, troca: [a, b, a + b], montar: pedido, som: [...new Set(audios)], salvou: true,
    reta: { encaixeAntesDuranteEDepois: true, antecessor }, resultadoFalado: totalDojo,
  }, null, 2));
  console.log(`Jardim, Templo, troca e reabertura verificados em ${output}`);
} finally {
  await browser.close();
}
