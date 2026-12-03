import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const url = new URL(process.argv[2] ?? "http://127.0.0.1:3000/SAGA/");
assert.equal(url.search, "", "Use a entrada pública do build, sem parâmetros.");
const executablePath = [process.env.SONDA_CHROME, "/usr/bin/chromium", chromium.executablePath()]
  .find(candidate => candidate && existsSync(candidate));
assert.ok(executablePath, "Defina SONDA_CHROME com o caminho do Chrome ou Chromium.");
const output = process.env.SAGA_EVIDENCIAS ?? await mkdtemp(join(tmpdir(), "saga-ferias-"));
await mkdir(output, { recursive: true });
const viewport = process.env.SAGA_VIEWPORT === "tablet" ? { width: 768, height: 1024 } : { width: 390, height: 844 };

const browser = await chromium.launch({ executablePath });
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const keyboard = page => page.getByRole("group", { name: "Teclado", exact: true });
const uncounted = page => button(page, /ainda não contei/);
const counted = page => button(page, /já contei:/);
const answer = (page, number) => button(keyboard(page), String(number));
async function advance(page) {
  const next = button(page, /^(Avançar|Ver Resultado)$/);
  await next.waitFor();
  try {
    await next.tap({ timeout: 1200 });
  } catch (error) {
    // Enquanto um alvo fora da área visível rola, a ficha pode avançar sozinha.
    // A questão seguinte (ou o resultado) continua sendo verificada por quem chamou.
    if (error.name !== "TimeoutError") throw error;
    await next.waitFor({ state: "hidden", timeout: 5000 });
  }
}
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem("mk-state-v1")));

async function countObjects(page) {
  await uncounted(page).first().waitFor();
  assert.equal(await counted(page).count(), 0);
  assert.equal(await keyboard(page).isVisible(), false);
  const total = await uncounted(page).count();
  for (let pending = total; pending > 0; pending -= 1) {
    await uncounted(page).last().tap();
    assert.equal(await counted(page).count(), total - pending + 1);
  }
  await keyboard(page).waitFor();
  return total;
}

async function distribuaComNovaTentativa(page) {
  const recipients = button(page, "Este ainda está sem");
  const tray = button(page, /^Dar para quem espera:/);
  await recipients.first().waitFor();
  await tray.first().waitFor();
  const balance = await tray.count() - await recipients.count();
  const right = balance > 0 ? /sobrou/i : balance < 0 ? /faltou/i : /deu certinho/i;
  while (await recipients.count() && await tray.count()) await recipients.first().tap();
  const alternatives = page.getByRole("group", { name: "Alternativas" });
  const wrong = await alternatives.getByRole("button").filter({ hasNotText: right }).first().innerText();
  await button(alternatives, wrong.trim()).tap();
  await button(page, /confirmar/i).tap();
  await page.getByText("Olha de novo!", { exact: true }).waitFor();
  await button(alternatives, right).tap();
  await button(page, /confirmar/i).tap();
  await advance(page);
}

async function respondaAoRelance(page) {
  const objects = page.getByRole("group", { name: "a área do relance" }).locator("[data-marked]");
  await objects.first().waitFor();
  const seen = await objects.count();
  const alternatives = page.getByRole("group", { name: "Alternativas" });
  const wrong = alternatives.getByRole("button").filter({ hasNotText: new RegExp(`^\s*${seen}\s*$`) }).first();
  await wrong.tap();
  await button(page, /^confirmar:/i).tap();
  await page.getByText("Olha de novo!", { exact: true }).waitFor();
  await button(alternatives, String(seen)).tap();
  await button(page, /^confirmar:/i).tap();
  await advance(page);
}

try {
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const errors = [];
  const destination = [];
  const audio = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    const resource = new URL(response.url());
    if (resource.origin === url.origin && response.status() >= 400) errors.push(`${response.status()} ${resource.pathname}`);
    if (resource.origin === url.origin && /\/vozes\/.*\.mp3$/.test(resource.pathname) && response.ok()) audio.push(resource.pathname);
  });
  page.on("request", request => { if (/firestore|identitytoolkit/.test(request.url())) destination.push(new URL(request.url()).hostname); });
  const media = await context.newCDPSession(page);
  const mediaEvents = [];
  await media.send("Media.enable");
  media.on("Media.playerEventsAdded", ({ events }) => mediaEvents.push(...events));

  await page.goto(url.href);
  await button(page, "Começar sem Conta").tap();
  await button(page, /Criar Primeiro Perfil/).tap();
  await page.getByPlaceholder(/Ex: Pedro/).fill("Lia Teste");
  await button(page, /1º Ano EF/).tap();
  await button(page, /Começar Aventura/).tap();
  await page.getByText("Neste aparelho", { exact: true }).waitFor();
  await button(page, /Adicionar Perfil de Criança/).tap();
  await page.getByPlaceholder(/Ex: Sofia/).fill("Ivo Teste");
  await button(page, /Confirmar Perfil/).tap();
  await button(page, /Lia Teste/).tap();
  await button(page, /Começar Sondagem/).tap();

  await button(page, "Ouvir de novo").tap();
  await page.waitForFunction(() => performance.getEntriesByType("resource").some(r => r.name.endsWith(".mp3")));
  const first = await countObjects(page);
  await page.waitForFunction(() => performance.getEntriesByType("resource").some(r => r.name.includes("58cf5d6d97d5122f")));
  await answer(page, first).tap();
  await advance(page);

  const second = await countObjects(page);
  const wrong = [1, 2, 3, 4, 5].filter(number => number !== second);
  await answer(page, wrong[0]).tap();
  await page.getByText("Olha de novo!", { exact: true }).waitFor();
  assert.equal(await answer(page, wrong[0]).isDisabled(), true);
  await answer(page, wrong[1]).tap();
  await page.getByText(/^Dica:/).waitFor();
  assert.equal(await counted(page).count(), second, "A nova tentativa conserva os objetos já contados.");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: join(output, "01-contagem-com-dica.png") });
  await answer(page, second).tap();
  await advance(page);
  console.log(`Contagem concluída em duas cenas de ${first} e ${second} objetos.`);

  for (let pair = 0; pair < 2; pair += 1) await distribuaComNovaTentativa(page);
  await respondaAoRelance(page);
  await respondaAoRelance(page);
  await page.getByText("Aventura Concluída!", { exact: true }).waitFor();
  await page.getByText(/com ajuda ou nova tentativa/).waitFor();
  await page.screenshot({ path: join(output, "02-resultado.png") });

  const before = await saved(page);
  const lia = before.kids.find(kid => kid.name === "Lia Teste");
  const ivo = before.kids.find(kid => kid.name === "Ivo Teste");
  assert.equal(lia.grade, "ano1");
  assert.equal(ivo.grade, "pre");
  assert.equal(before.progress[lia.id]["N1.04"].lvl, 3);
  assert.equal(before.progress[lia.id]["N1.04"].maxLvl, 2);
  assert.equal(before.progress[lia.id]["N1.01"].lvl, 1);
  assert.equal(before.progress[lia.id]["N1.04"].dom, false);
  assert.equal(before.log[lia.id].at(-1).m, 1);
  assert.deepEqual(before.progress[ivo.id], {});
  assert.deepEqual(destination, [], "O visitante local não deve enviar gravações à nuvem.");

  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(url.href);
  await button(reopened, /Ivo Teste/).tap();
  await button(reopened, /Começar Sondagem/).waitFor();
  assert.deepEqual(await saved(reopened), before);
  await button(reopened, /Começar Sondagem/).tap();
  const ivoFirst = await countObjects(reopened);
  await answer(reopened, ivoFirst).tap();
  await advance(reopened);
  await button(reopened, "Sair da missão").tap();
  await button(reopened, /Começar Sondagem/).waitFor();
  const after = await saved(reopened);
  assert.deepEqual(after.progress[lia.id], before.progress[lia.id]);
  assert.deepEqual(after.progress[ivo.id], {});
  assert.equal(after.log[ivo.id].at(-1).tot, 1);
  await button(reopened, "Aprender com o Tutor").tap();
  await button(reopened, "Sair da missão").waitFor();
  await button(reopened, "Este ainda está sem").first().waitFor();
  await reopened.screenshot({ path: join(output, "03-tutor-iniciante.png") });
  assert.ok(audio.length > 0, "O build precisa servir narração gravada.");
  assert.ok(mediaEvents.some(event => event.value.includes("kPlay")), "Uma narração precisa tocar no navegador.");
  assert.deepEqual(errors, []);
  await writeFile(join(output, "resultado.json"), JSON.stringify({
    viewport, first, second, sessoes: before.log[lia.id].at(-1).m,
    niveis: { contagem: before.progress[lia.id]["N1.04"].lvl, pareamento: before.progress[lia.id]["N1.01"].lvl },
    audios: [...new Set(audio)], arquivosAtivos: mediaEvents.filter(event => event.value.includes("kPlay")).length,
    erros: errors, gravacoesFirebase: destination, reabertura: true,
  }, null, 2));
  console.log(`Sondagem, ajuda e reabertura verificadas. Evidências em ${output}`);
} finally {
  await browser.close();
}
