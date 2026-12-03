# Student Evolution

Student Evolution é um jogo em que você conecta sua carteira e cria uma sala de aula. Cada sala começa com dois estudantes que produzem tokens RAM ao longo do tempo. Na arena, você pode fundir dois estudantes do mesmo nível para criar um de nível superior e aumentar a produção.

O RAM coletado vai para a sua carteira. Você pode usá-lo para comprar mais estudantes ou trocá-lo por ETH, conforme a liquidez disponível. Os contratos inteligentes registram as salas, o progresso dos estudantes e os saldos de RAM.

## Jogar pelo GitHub Pages

O frontend está publicado no [GitHub Pages](https://rafabaker.github.io/student-evolution/) e usa os contratos na rede de testes **Sepolia**. Para jogar, conecte a MetaMask nessa rede e use uma conta com Sepolia ETH para pagar as taxas das transações.

O [workflow de publicação](.github/workflows/pages.yml) gera e publica o frontend a cada push na branch `main`.

## Deploy local

Você vai iniciar um nó local do Hardhat, implantar os contratos com o Ignition e abrir o frontend pelo Vite. Use o **Node.js 26**, o npm e um navegador com a extensão **MetaMask**. Execute os comandos na raiz do repositório.

### 1. Instale as dependências e inicie o nó

No primeiro terminal, execute os comandos abaixo e mantenha o nó ligado enquanto estiver jogando.

```bash
npm ci
npx hardhat node --network hardhatMainnet --hostname 127.0.0.1 --port 8545
```

### 2. Implante os contratos

Em outro terminal, execute o deploy na rede `localhost` com os parâmetros de exemplo.

```bash
npx hardhat ignition deploy ignition/modules/RamEvolution.ts \
  --network localhost \
  --deployment-id local-dev \
  --parameters ignition/parameters.example.json
```

O Ignition grava os endereços e os artefatos em `ignition/deployments/local-dev/`. Ao iniciar um novo nó, os contratos e o progresso da sessão anterior são perdidos. Escolha um novo ID de deploy, como `local-dev-2`, e use o mesmo ID ao iniciar o frontend.

### 3. Inicie o frontend

No terminal em que você fez o deploy, execute o comando abaixo. O Vite lê o registro do Ignition correspondente a `VITE_DEPLOYMENT_ID`.

```bash
VITE_NETWORK=hardhat VITE_DEPLOYMENT_ID=local-dev npm run game -- --host localhost
```

Abra [http://localhost:3000](http://localhost:3000) no navegador.

### 4. Conecte a carteira ao nó local

Adicione ou selecione uma rede na MetaMask com estes dados.

| Campo | Valor |
| --- | --- |
| Nome da rede | Hardhat Local |
| URL do RPC | `http://127.0.0.1:8545` |
| ID da rede (chain ID) | `31337` |
| Símbolo da moeda | `ETH` |

Importe na MetaMask uma das contas de teste exibidas pelo nó Hardhat. Essas contas já têm ETH local para pagar as taxas. Use as chaves exibidas pelo nó apenas para testes locais. No jogo, clique em **Conectar Carteira**, crie uma sala e abra a arena para testar a fusão de estudantes e a coleta de RAM.

### Gerar e servir o build localmente

Para testar o build de produção com os contratos locais, mantenha o nó ligado, use o ID do seu deploy e abra o endereço indicado pelo Vite.

```bash
VITE_NETWORK=hardhat VITE_DEPLOYMENT_ID=local-dev npm run game:build
npm run game:preview -- --host localhost
```

Os arquivos do frontend são gerados em `dist/game/`.

## Estrutura do projeto

| Caminho | Conteúdo |
| --- | --- |
| `contracts/` | Contratos Solidity para salas, estudantes, token RAM e troca por ETH. |
| `game/` | Frontend em React e arena em Phaser. |
| `ignition/modules/` | Módulos de deploy do Hardhat Ignition. |
| `ignition/deployments/` | Registros de deploy usados pelo frontend para carregar endereços e ABIs. |
| `scripts/` | Scripts auxiliares para deploy e depósito de liquidez. |
| `test/` | Testes dos contratos em Solidity e TypeScript. |
| `.github/workflows/pages.yml` | Publicação do frontend no GitHub Pages. |

Execute `npx hardhat test` para rodar os testes. Para configurar os parâmetros dos contratos, fazer deploy na Sepolia ou depositar liquidez, consulte o [guia de deploy](DEPLOY.md).
