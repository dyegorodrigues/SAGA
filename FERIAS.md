# SAGA nas férias

## Para jogar

1. Abra o SAGA no aparelho das crianças. Escolha **Começar sem Conta** e crie um perfil para cada criança. Use **Adicionar Perfil de Criança** na tela de escolha do perfil se já tiver criado o primeiro.
2. Para quem está começando a ligar quantidades e números, entre no perfil de **Pré-escola** e toque em **Aprender com o Tutor**. O Tutor começa pelos fundamentos. O botão de alto-falante repete a instrução.
3. No perfil de **1º ano**, experimente **Começar Sondagem**. É uma atividade curta de entrada. Ao terminar, o Tutor indica o próximo passo. O nível é calculado por habilidade, a partir das respostas independentes.
4. Terminada a missão, toque em **Ver Outros Jogos**. A gravação é automática. Volte à lista de perfis para trocar de criança.

A Jornada ensina os conceitos com objetos, representações e numerais. No **Tutor** e no **Dojo**, **Contar**, **Somar**, **Subtrair** e **Trocar grupos** abrem rodadas de quatro exercícios. Toque no cartão para continuar no automático ou use **Níveis** para escolher um nível fixo, inclusive o nível 1. A revisão fica naquele nível até o fim da rodada. O automático sobe com três acertos independentes seguidos e pode voltar um passo se as tentativas mostrarem dificuldade repetida. Uma rodada nova pode começar com uma questão do degrau anterior para retomar a ideia.

No **Jardim**, toque em uma atividade, como **Olhômetro Relâmpago**, para começar do nível 1. No **Dojo do Sensei**, os Templos de Adição e Subtração também levam ao treino com figuras desde o início. Alcançar o nível 3 da mesma habilidade pela prática ou pela Jornada libera o primeiro desafio de fluência correspondente.

Depois de liberar o desafio do **Jardim**, use **Degraus** para rever um degrau alcançado. Nos **Templos** do Sensei, o cartão continua o treino automático e **Níveis** abre as faixas que a criança já tem base para praticar.

Em **Jardim → O Passo Seguinte**, a criança toca num número ou arrasta o sapinho até ele. A pergunta fala o número de partida. No nível 3, a criança escolhe o numeral sem a reta. Em **Somar** e **Subtrair**, as figuras apoiam as primeiras rodadas e dão lugar à conta escrita nos níveis seguintes. No último nível, fica a conta com numerais.

No **Dojo do Sensei**, toque na alternativa para ouvir o número e confirme no ✓. Quando a questão fecha, o Dojo mostra a conta completa e diz o resultado antes de seguir.

Em **Trocar grupos**, a criança muda a posição dos mesmos objetos e resolve a conta. O botão **Contar do maior** parte do grupo maior e soma um objeto do grupo menor a cada toque. O exercício apresenta conjuntos pequenos nos primeiros níveis e inclui somas que passam de dez a partir do nível 3. [IES — contagem a partir de uma parcela na adição inicial](https://ies.ed.gov/ncee/wwc/Docs/PracticeGuide/WWC2021006-Math-PG.pdf#page=32)

Nos teclados da prática, toque num numeral para ouvir seu nome e no ✓ verde para responder. Você pode ouvir quantos numerais quiser antes de confirmar. Ao chegar ao nível 3 em contagem, experimente **Montar quantidades**. Nessa atividade, a criança ouve o pedido e monta o conjunto com objetos. Os primeiros níveis mostram as vagas. Os seguintes pedem que ela decida quando parar.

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
node scripts/sonda-dojo-iniciante.mjs
```

A sonda cria dois perfis pela interface, conta os objetos, erra, tenta de novo, encerra a sondagem e reabre a aba. Ela verifica os níveis salvos por habilidade, o isolamento dos dois perfis e a reprodução de arquivos de voz. As capturas e o resumo JSON ficam no diretório informado ao final do comando.

A sonda de prática abre o Dojo como visitante num celular de 320 × 480, alcança a última tecla da soma, refaz uma resposta, pratica subtração e reabre o perfil com os dois níveis salvos.

A sonda do Dojo inicia os treinos sem histórico, revisa um nível anterior, libera a fluência do Jardim e do Templo de Adição, inverte dois grupos e mede o apoio na contagem. Ela usa o caminho normal do visitante em um celular de 360 × 560.
