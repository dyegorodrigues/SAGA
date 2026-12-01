# SAGA nas férias

## Para jogar

1. Abra o SAGA no aparelho das crianças. Escolha **Começar sem Conta** e crie um perfil para cada criança. Use **Adicionar Perfil de Criança** na tela de escolha do perfil se já tiver criado o primeiro.
2. Para quem está começando a ligar quantidades e números, entre no perfil de **Pré-escola** e toque em **Aprender com o Tutor**. O Tutor começa pelos fundamentos. O botão de alto-falante repete a instrução.
3. No perfil de **1º ano**, experimente **Começar Sondagem**. É uma atividade curta de entrada. Ao terminar, o Tutor indica o próximo passo. O nível é calculado por habilidade, a partir das respostas independentes.
4. Terminada a missão, toque em **Ver Outros Jogos**. A gravação é automática. Volte à lista de perfis para trocar de criança.

A Jornada ensina os conceitos com objetos, representações e numerais. A adição começa juntando grupos, e a subtração, retirando objetos. O Dojo pratica habilidades já abertas e acompanha fluência separadamente.

**Neste aparelho** indica progresso guardado no navegador. Use o mesmo navegador, endereço e perfil ao voltar. A guia anônima e a limpeza dos dados do site podem apagar esse progresso. Entrar com uma conta é um fluxo separado. A sincronização entre aparelhos e o login Google ficam fora da validação desta entrega.

## Usar o pacote de produção

Extraia o ZIP. Na pasta que contém `SAGA/`, execute `python3 -m http.server 8000` e abra `http://localhost:8000/SAGA/` no navegador desse computador. Mantenha a mesma porta ao voltar. O pacote inclui as vozes gravadas. Algumas frases dinâmicas dependem da voz em português do aparelho.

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
```

A sonda cria dois perfis pela interface, conta os objetos, erra, tenta de novo, encerra a sondagem e reabre a aba. Ela verifica os níveis salvos por habilidade, o isolamento dos dois perfis e a reprodução de arquivos de voz. As capturas e o resumo JSON ficam no diretório informado ao final do comando.
