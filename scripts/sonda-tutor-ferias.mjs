import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const entrada = new URL(process.argv[2] ?? "http://127.0.0.1:3000/SAGA/");
assert.equal(entrada.search, "");
const chrome = [process.env.SONDA_CHROME, "/usr/bin/chromium", chromium.executablePath()]
  .find(caminho => caminho && existsSync(caminho));
assert.ok(chrome);
const saida = await mkdtemp(join(tmpdir(), "saga-tutor-"));
const navegador = await chromium.launch({ executablePath: chrome });
const viewport = process.env.SAGA_VIEWPORT === "tablet"
  ? { width: 768, height: 1024 } : { width: 390, height: 844 };

try {
  const context = await navegador.newContext({ viewport, isMobile: true, hasTouch: true, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const erros = [];
  const envios = [];
  const vozes = new Set();
  page.on("pageerror", error => erros.push(error.message));
  page.on("request", request => {
    if (/analyze-progress|firestore|identitytoolkit/.test(request.url())) envios.push(new URL(request.url()).hostname);
  });
  page.on("response", response => {
    if (response.ok() && /\/vozes\/cadu-.*\.mp3$/.test(response.url())) vozes.add(response.url());
  });
  const botao = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const salvo = () => page.evaluate(() => JSON.parse(localStorage.getItem("mk-state-v1")));
  const quemEspera = botao("Este ainda está sem");
  const bandeja = botao(/^Dar para quem espera:/);
  const escolhas = page.getByRole("group", { name: "Alternativas" });

  await page.goto(entrada.href);
  await botao("Começar sem Conta").tap();
  await botao(/Criar Primeiro Perfil/).tap();
  await page.getByPlaceholder(/Ex: Pedro/).fill("Bia Teste");
  await botao(/Começar Aventura/).tap();
  await botao(/Adicionar Perfil de Criança/).tap();
  await page.getByPlaceholder(/Ex: Sofia/).fill("Rui Teste");
  const grau = botao(/1º Ano EF/);
  if (await grau.count()) await grau.tap();
  await botao(/Confirmar Perfil/).tap();
  await botao(/Bia Teste/).tap();
  const primeira = page.getByRole("region", { name: "Primeira atividade" });
  assert.equal(await primeira.getByRole("button").first().getAttribute("aria-label"), "Aprender com o Tutor");
  assert.equal(await botao("Comparar quantidades").isDisabled(), true);
  assert.equal(await botao("Comparar tamanhos").isEnabled(), true);
  await page.screenshot({ path: join(saida, "01-tutor-entrada.png"), animations: "disabled" });

  await botao("Aprender com o Tutor").tap();
  await botao("Agora eu tento").waitFor();
  await page.waitForFunction(() => performance.getEntriesByType("resource").some(r => /\/vozes\/cadu-.*\.mp3$/.test(r.name)));
  await botao("Agora eu tento").tap();
  const balances = [];
  for (let i = 0; i < 8; i += 1) {
    await quemEspera.first().waitFor();
    await bandeja.first().waitFor();
    const sobra = await bandeja.count() - await quemEspera.count();
    balances.push(sobra);
    while (await quemEspera.count() && await bandeja.count()) await quemEspera.first().tap();
    const alvo = sobra > 0 ? /sobrou/i : sobra < 0 ? /faltou/i : /deu certinho/i;
    await escolhas.getByRole("button", { name: alvo }).tap();
    await botao(/^Confirmar:/i).tap();
    const seguir = botao(i === 7 ? "Ver Resultado" : "Avançar");
    await seguir.waitFor();
    try { await seguir.tap({ timeout: 1300 }); }
    catch (error) {
      if (error.name !== "TimeoutError") throw error;
      await seguir.waitFor({ state: "hidden", timeout: 7500 });
    }
  }
  await botao("Ver meu próximo passo").tap();
  await page.getByText("1 rodada concluída hoje", { exact: true }).waitFor();
  const antes = await salvo();
  const bia = antes.kids.find(kid => kid.name === "Bia Teste");
  const rui = antes.kids.find(kid => kid.name === "Rui Teste");
  assert.equal(bia.grade, "pre");
  assert.ok(balances.slice(0, 4).every(sobra => sobra === 0));
  assert.ok(balances.slice(4).some(sobra => sobra > 0), "A rodada já passou a gerar o segundo nível real.");
  assert.ok(antes.progress[bia.id]["N1.01"].maxLvl >= 2);
  assert.equal(antes.progress[bia.id].aula, undefined);
  assert.equal(Object.keys(antes.progress[rui.id] ?? {}).length, 0);
  await page.screenshot({ path: join(saida, "02-proximo-passo.png"), animations: "disabled" });

  await page.reload();
  await botao(/Área dos Pais/).tap();
  const texto = await page.getByText(/^\d+ × \d+ = \?$/).innerText();
  const [a, b] = texto.match(/\d+/g).map(Number);
  await page.getByPlaceholder("Sua resposta").fill(String(a * b));
  await botao(/^Entrar/).tap();
  const cartaoBia = page.getByRole("region", { name: "Bia Teste" });
  await cartaoBia.getByText(/XP acumulado/).waitFor();
  await page.getByRole("region", { name: "Rui Teste" }).getByText(/Nenhuma questão registrada/).waitFor();
  const download = page.waitForEvent("download");
  await botao("Baixar cópia dos perfis").tap();
  const arquivo = await download;
  const copia = JSON.parse(await readFile(await arquivo.path(), "utf8"));
  const state = copia.state ?? copia;
  assert.deepEqual(state.progress[bia.id], antes.progress[bia.id]);
  assert.deepEqual(state.coins, antes.coins);
  await page.screenshot({ path: join(saida, "03-painel-dos-pais.png"), animations: "disabled" });
  assert.ok(vozes.size > 0);
  assert.deepEqual(envios, []);
  assert.deepEqual(erros, []);
  await writeFile(join(saida, "resultado.json"), JSON.stringify({ viewport, balances, nivel: antes.progress[bia.id]["N1.01"].maxLvl, vozes: vozes.size, copia: true }, null, 2));
  console.log(`Tutor, progresso e painel verificados em ${saida}`);
} finally {
  await navegador.close();
}
