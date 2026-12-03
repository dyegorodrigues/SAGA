import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chaveDaFala, textoFalado } from "../src/audio/chaveDaFala";
import corpus from "../src/audio/corpus-da-voz.json";
import { N1_01 } from "../src/curriculum/fichas/jornada/N1.01";
import { N1_02 } from "../src/curriculum/fichas/jornada/N1.02";
import { N1_04 } from "../src/curriculum/fichas/jornada/N1.04";
import { N1_08 } from "../src/curriculum/fichas/jornada/N1.08";
import { N1_10 } from "../src/curriculum/fichas/jornada/N1.10";
import { N1_11 } from "../src/curriculum/fichas/jornada/N1.11";
import { N1_13 } from "../src/curriculum/fichas/jornada/N1.13";
import { N3_01 } from "../src/curriculum/fichas/jornada/N3.01";
import { N3_02 } from "../src/curriculum/fichas/jornada/N3.02";
import { porExtenso } from "../src/curriculum/procedimentos/audioChoiceProcedure";
import { FALAS } from "../src/curriculum/procedimentos/tenFrameProcedure";
import { TEMAS_DA_PRODUCAO } from "../src/curriculum/procedimentos/producaoContract";
import { FALAS as PRODUCAO } from "../src/curriculum/procedimentos/producaoProcedure";
import { perguntaDoVizinho } from "../src/curriculum/procedimentos/vizinhoProcedure";

const modelo = process.argv[2];
if (!modelo) throw new Error("Informe o caminho do modelo Piper pt_BR-cadu-medium.onnx.");
const raiz = fileURLToPath(new URL("..", import.meta.url));
const destino = resolve(raiz, "public/vozes");
const fichas = [N1_01, N1_02, N1_04, N1_08, N1_10, N1_11, N1_13, N3_01, N3_02];
const falas = new Set<string>([
  "Ops, não é esse. Olha de novo!",
  "Esse já contamos!",
  "Quantos você viu?",
  "Junte os dois grupos. Quantos ficam?",
  "Toque num número para ouvir. Depois, confirme.",
  "Troque os grupos. Quantos ficam?",
  "Os grupos trocaram de lugar. Quantos ficam?",
  "Comece pelo maior.",
  "Comece pelo número maior. Conte os objetos do outro grupo.",
  "Deu certinho!", "Sobrou!", "Faltou!",
  "Sobrou algum?", "Quantos faltam pra encher?", "Quantos ficaram escondidos?",
  ...corpus.filter(texto => /^(Conte (?:o|a|os|as) (?:dinossaur|peixinh|maçã|estrel|lagart|girass)|Dê (?:um|uma) .* para cada)/i.test(texto)),
]);

for (const ficha of fichas) {
  if (ficha.howto) falas.add(ficha.howto);
  if (ficha.explain) falas.add(ficha.explain);
  for (const { params } of ficha.micros) {
    for (const campo of ["audio_prompt", "howto", "explain"] as const) {
      if (typeof params[campo] === "string") falas.add(params[campo]);
    }
    for (const passo of (params.tutorial ?? []) as { fala?: string; say?: string }[]) {
      const texto = passo.fala ?? passo.say;
      if (texto) falas.add(texto);
    }
  }
}

for (let n = 0; n <= 20; n += 1) {
  const numero = porExtenso(n);
  falas.add(String(n));
  falas.add(numero);
  falas.add(numero[0].toUpperCase() + numero.slice(1));
  if (n > 1) falas.add(perguntaDoVizinho(n, -1));
  if (n > 0 && n < 20) falas.add(perguntaDoVizinho(n, 1));
  if (n >= 1 && n <= 10) {
    for (const tema of TEMAS_DA_PRODUCAO) {
      falas.add(PRODUCAO.pedido(n, tema.singular, tema.plural, tema.onde));
      falas.add(PRODUCAO.fecho(n, tema.genero, tema.plural, tema.singular));
    }
    for (const genero of ["f", "m"] as const) {
      falas.add(PRODUCAO.aoEncaixar(n, genero).replace(/\.\.\.$/, ""));
      falas.add(PRODUCAO.excesso(n, genero));
    }
    const contagem = Array.from({ length: n }, (_, i) => porExtenso(i + 1)).join(", ");
    falas.add(`${contagem}. ${numero[0].toUpperCase() + numero.slice(1)}!`);
    falas.add(`Risque ${n}. Quantos sobraram?`);
    if (n <= 3) falas.add(`Já risquei um. Risque mais ${n}. Quantos sobraram?`);
    falas.add(FALAS.contar.acerto(n));
    falas.add(FALAS.escondidos.acerto(n));
    falas.add(FALAS.escondidos.erroSuave(n));
    falas.add(FALAS.faltam.erroSuave(n));
  }
}
// Resultados e alternativas do Sensei, inclusive a multiplicação por dezenas do último nível.
for (let n = 21; n <= 110; n += 1) falas.add(String(n));
for (let dezena = 20; dezena <= 90; dezena += 10) {
  for (let fator = 2; fator <= 5; fator += 1) {
    const produto = dezena * fator;
    for (const valor of [produto - 10, produto, produto + 5, produto + 10]) falas.add(String(valor));
  }
}
for (let a = 1; a <= 10; a += 1) {
  falas.add(FALAS.faltam.acerto(a, 10 - a));
  for (let b = 1; b <= 10; b += 1) {
    if (a + b <= 10) falas.add(`Quanto é ${a} mais ${b}?`);
    if (a > b) falas.add(`${a} menos ${b}. Quantos sobraram?`);
  }
}

const clipes = Object.fromEntries([...falas]
  .map(textoFalado).filter(Boolean)
  .map(texto => [chaveDaFala(texto), texto]));
mkdirSync(destino, { recursive: true });
execFileSync("python3", ["-c", `
import json, subprocess, sys, wave
from pathlib import Path
from tempfile import TemporaryDirectory
from piper import PiperVoice

voz = PiperVoice.load(sys.argv[1])
destino = Path(sys.argv[2])
with TemporaryDirectory() as temporario:
    wav = Path(temporario) / "fala.wav"
    for chave, texto in json.load(sys.stdin).items():
        mp3 = destino / f"cadu-{chave}.mp3"
        if mp3.is_file():
            continue
        with wave.open(str(wav), "wb") as arquivo:
            voz.synthesize_wav(texto, arquivo)
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i",
                        str(wav), "-ac", "1", "-b:a", "48k", str(mp3)], check=True)
`, resolve(modelo), destino], { input: JSON.stringify(clipes), timeout: 900_000 });

writeFileSync(resolve(raiz, "src/audio/vozes-iniciais.json"), JSON.stringify(Object.keys(clipes).sort(), null, 2) + "\n");
console.log(`${Object.keys(clipes).length} falas da voz Cadu prontas.`);
