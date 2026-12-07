import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const url = new URL(process.argv[2] ?? "http://127.0.0.1:3000/SAGA/");
assert.equal(url.search, "");
const executablePath = [process.env.SONDA_CHROME, "/usr/bin/chromium", chromium.executablePath()]
  .find(candidate => candidate && existsSync(candidate));
assert.ok(executablePath, "Defina SONDA_CHROME com o caminho do Chrome ou Chromium.");
const output = await mkdtemp(join(tmpdir(), "saga-praticas-"));
const viewport = { width: 320, height: 480 };
const browser = await chromium.launch({ executablePath });

try {
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
  const key = (value) => button(`Responder ${value}`);
  const add = page.getByTestId("visual-addition-f13");
  const sub = page.locator("[data-emojirow-riscar-stage]");
  const errors = [];
  const audios = [];
  const mediaEvents = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    const resource = new URL(response.url());
    if (resource.origin !== url.origin) return;
    if (response.status() >= 400) errors.push(`${response.status()} ${resource.pathname}`);
    if (response.ok() && /\/vozes\/cadu-.*\.mp3$/.test(resource.pathname)) audios.push(resource.pathname);
  });
  const media = await context.newCDPSession(page);
  await media.send("Media.enable");
  media.on("Media.playerEventsAdded", ({ events }) => mediaEvents.push(...events));

  await page.goto(url.href);
  await button("Começar sem Conta").tap();
  await button(/Criar Primeiro Perfil/).tap();
  await page.getByPlaceholder(/Ex: Pedro/).fill("Bia Teste");
  await button(/Começar Aventura/).tap();
  await button(/Bia Teste/).tap();
  await button("Dojo").tap();
  await button("Somar").tap();
  await button("Agora eu tento").tap();
  await button("Ouvir de novo").tap();

  assert.equal(await add.getAttribute("data-nivel"), "1");
  assert.equal(await add.getAttribute("data-representacao"), "objetos");
  assert.equal(await add.getByRole("button", { name: /^Responder/ }).count(), 11);
  await key(10).scrollIntoViewIfNeeded();
  const hit = await key(10).evaluate(el => {
    const { x, y, width, height, bottom } = el.getBoundingClientRect();
    return {
      width, height, bottom, viewport: innerHeight,
      reachable: document.elementFromPoint(x + width / 2, y + height / 2) === el,
      noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  assert.ok(hit.reachable && hit.noHorizontalOverflow && hit.width >= 44 && hit.height >= 44);
  await page.screenshot({ path: join(output, "01-teclado-soma.png") });
  await key(10).tap();
  assert.equal(await page.getByText("Olha de novo!", { exact: true }).isVisible(), false);
  await button("Ouvir de novo: 10").tap();
  await page.waitForFunction(() => performance.getEntriesByType("resource")
    .some(resource => resource.name.endsWith("/vozes/cadu-d9599e087f6076e7.mp3")));
  await page.screenshot({ path: join(output, "03-ouvir-e-confirmar.png") });
  await button("Escolher outra").tap();
  assert.equal(await button("Confirmar: 10").isVisible(), false);
  await key(10).tap();
  await button("Confirmar: 10").tap();
  await page.getByText("Olha de novo!", { exact: true }).waitFor();
  assert.equal(await key(10).isDisabled(), true);
  const sums = [];
  for (let i = 0; i < 4; i += 1) {
    const groups = await add.locator("[data-visual-addition-group]").evaluateAll(
      elements => elements.map(group => group.querySelectorAll("span[aria-hidden]").length),
    );
    assert.equal(groups.length, 2);
    assert.ok(groups.every(count => count > 0));
    const result = groups[0] + groups[1];
    sums.push(groups);
    await key(result).tap();
    await button(`Confirmar: ${result}`).tap();
    await button(i === 3 ? "Ver Resultado" : "Avançar").tap();
    if (i < 3) await add.locator("[data-visual-addition-group]").first().waitFor();
  }
  await page.getByText("4 de 4 acertos!").waitFor();
  await page.getByText(/3 de primeira · 1 com ajuda/).waitFor();
  await button(/Ver Outros Jogos/i).tap();

  await button("Dojo").tap();
  await button("Somar").tap();
  assert.equal(await add.getAttribute("data-nivel"), "2");
  for (let i = 0; i < 4; i += 1) {
    assert.equal(await add.getAttribute("data-nivel"), i < 3 ? "2" : "1");
    const groups = await add.locator("[data-visual-addition-group]").evaluateAll(
      elements => elements.map(group => group.querySelectorAll("span[aria-hidden]").length),
    );
    if (i < 3) {
      await key(10).tap();
      await button("Confirmar: 10").tap();
      await page.getByText("Olha de novo!", { exact: true }).waitFor();
    }
    const resposta = groups[0] + groups[1];
    await key(resposta).tap();
    await button(`Confirmar: ${resposta}`).tap();
    await button(i === 3 ? "Ver Resultado" : "Avançar").tap();
  }
  await page.getByText("Somar · Nível 1 de 5", { exact: true }).waitFor();
  await button(/Ver Outros Jogos/i).tap();
  await button("Dojo").tap();
  await button("Subtrair").tap();
  await button("Agora eu tento").tap();
  const requested = await page.getByText(/Risque mais \d+\. Quantos sobraram\?/).innerText();
  const additionalMarks = Number(requested.match(/\d+/)[0]);
  const untouched = sub.getByRole("button", { name: /^Riscar item/ });
  assert.equal(await sub.locator('[data-marked="true"]').count(), 1);
  const result = await untouched.count() - additionalMarks;
  for (let i = 0; i < additionalMarks; i += 1) await untouched.first().tap();
  await key(result).waitFor();
  await key(10).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(output, "02-teclado-subtracao.png") });
  await key(result).tap();
  await button(`Confirmar: ${result}`).tap();
  await button("Avançar").tap();
  await button("Sair da missão").tap();

  await page.reload();
  await button(/Bia Teste/).tap();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("mk-state-v1")));
  const [kid] = saved.kids;
  const progress = saved.progress[kid.id];
  assert.equal(progress["pratica-somar"].maxLvl, 2);
  assert.equal(progress["pratica-somar"].lvl, 1);
  assert.equal(progress["pratica-somar"].ok, 8);
  assert.equal(progress["pratica-subtrair"].maxLvl, 1);
  assert.equal(progress["pratica-subtrair"].ok, 1);
  assert.equal(progress["N3.01"], undefined);
  assert.equal(progress["N3.02"], undefined);
  assert.ok(audios.length > 0);
  assert.ok(mediaEvents.some(event => event.value.includes("kPlay")));
  assert.deepEqual(errors, []);
  await writeFile(join(output, "resultado.json"), JSON.stringify({
    viewport, teclado: hit, somas: sums, novaTentativa: true, nivelSoma: 1, maiorNivelSoma: 2, nivelSubtracao: 1,
    subtracao: { riscadosPelaCrianca: additionalMarks, restantes: result },
    audios: [...new Set(audios)], recarregou: true,
  }, null, 2));
  console.log(`Soma, subtração e progresso verificados em 320 × 480. Evidências em ${output}`);
} finally {
  await browser.close();
}
