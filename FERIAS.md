# SAGA nas férias

## Para jogar

1. Abra o SAGA no aparelho das crianças. Escolha **Começar sem Conta** e crie um perfil para cada criança. Use **Adicionar Perfil de Criança** na tela de escolha do perfil se já tiver criado o primeiro.
2. Para quem está começando a ligar quantidades e números, entre no perfil de **Pré-escola** e toque em **Aprender com o Tutor**. O Tutor começa pelos fundamentos. O botão de alto-falante repete a instrução.
3. No perfil de **1º ano**, experimente **Começar Sondagem**. É uma atividade curta de entrada. Ao terminar, o Tutor indica o próximo passo. O nível é calculado por habilidade, a partir das respostas independentes.
4. Terminada a missão, toque em **Ver Outros Jogos**. A gravação é automática. Volte à lista de perfis para trocar de criança.

A Jornada ensina os conceitos com objetos, representações e numerais. A adição começa juntando grupos, e a subtração, retirando objetos. No **Tutor** e no **Dojo**, os botões **Contar**, **Somar** e **Subtrair** abrem quatro exercícios a partir do nível 1. Cada treino sobe de nível depois de três acertos independentes seguidos e guarda seu próprio progresso. As provas de fluência do Dojo são liberadas conforme a Jornada.

O Tutor prioriza as habilidades de quantidade, contagem e parte-todo que preparam as primeiras contas. Essa ordem segue a recomendação de desenvolver número e operações em etapas, começando por conjuntos pequenos. [Teaching Math to Young Children](https://ies.ed.gov/ncee/wwc/practiceguide/18)

**Neste aparelho** indica progresso guardado no navegador. Use o mesmo navegador, endereço e perfil ao voltar. A guia anônima e a limpeza dos dados do site podem apagar esse progresso. Entrar com uma conta é um fluxo separado. A sincronização entre aparelhos e o login Google ficam fora da validação desta entrega.

## Usar o pacote de produção

Extraia o ZIP. Na pasta que contém `SAGA/`, execute `python3 -m http.server 8000` e abra `http://localhost:8000/SAGA/` no navegador desse computador. Mantenha a mesma porta ao voltar. O pacote inclui as vozes gravadas. Algumas frases dinâmicas dependem da voz em português do aparelho.

As atividades iniciais dão prioridade a clipes MP3 gerados com [Cadu, do Piper](https://huggingface.co/rhasspy/piper-voices/blob/main/pt/pt_BR/cadu/medium/MODEL_CARD). O conjunto de dados da voz brasileira é CC0 conforme a ficha do modelo. Para regenerar os clipes, instale `piper-tts` e FFmpeg, baixe o ONNX de Cadu e o respectivo arquivo `.onnx.json` para a mesma pasta e rode `node --import tsx scripts/gerar-vozes-iniciais.ts /caminho/pt_BR-cadu-medium.onnx`. O navegador baixa os clipes quando precisa deles.

## Construir e verificar

Use Node 22 ou posterior.

```sh
npm ci
npm run lint
npm test
SAGA_BASE=/SAGA/ npm run build
SAGA_BASE=/SAGA/ npm exec -- vite preview --port 3000 --strictPort
```

Em outro terminal, com Chromium instalado, rode a sonda pela entrada pública do build.

```sh
node scripts/sonda-ferias.mjs
SAGA_VIEWPORT=tablet node scripts/sonda-ferias.mjs
node scripts/sonda-pratica-inicial.mjs
```

A sonda cria dois perfis pela interface, conta os objetos, erra, tenta de novo, encerra a sondagem e reabre a aba. Ela verifica os níveis salvos por habilidade, o isolamento dos dois perfis e a reprodução de arquivos de voz. As capturas e o resumo JSON ficam no diretório informado ao final do comando.

A sonda de prática abre o Dojo como visitante num celular de 320 × 480, alcança a última tecla da soma, refaz uma resposta, pratica subtração e reabre o perfil com os dois níveis salvos.
