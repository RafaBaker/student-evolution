# Guia de deploy — RAM Evolution

O projeto usa **Hardhat 3 + viem** para implantar os contratos localmente e na rede de testes **Sepolia**. Cada script pode ser executado separadamente.

- [`scripts/deploy-classrooms.ts`](scripts/deploy-classrooms.ts) implanta a `CFactory` e a registra no `RAMToken`. O construtor da Factory cria a implementação de `Classroom` e guarda seu endereço em `template()`. Cada sala do jogador é um clone criado ao chamar `CFactory.createClassroom()`.
- [`scripts/deploy-ram.ts`](scripts/deploy-ram.ts) implanta o `RAMToken` e o `RAMExchange`. O Exchange usa a interface Solidity `IRAMToken` para chamar o token.

---

## Pré-requisitos

Use uma versão do Node.js compatível com Hardhat 3. O deploy local foi validado com Node.js 26. Na raiz do projeto, instale as dependências e compile os contratos.

```bash
npm install
npm run build
```

---

## 1. Deploy Local

Existem duas formas de fazer o deploy localmente.

Informe `RAM_PRODUCTION_RATES` ao implantar a Factory. Cada valor indica quantos RAM um aluno produz por segundo, na ordem dos níveis a partir do nível 1. A lista deve conter de 2 a 255 taxas positivas. Os comandos abaixo usam `0.01,0.03` como exemplo para os níveis 1 e 2. Use os valores definidos pelo grupo no deploy compartilhado.

### Opção A — Rede simulada temporária (mais rápida)

Cada comando usa uma rede em memória que é encerrada ao final da execução.

```bash
RAM_PRODUCTION_RATES=0.01,0.03 npx hardhat run scripts/deploy-classrooms.ts --network hardhatMainnet
npm run deploy:ram
```

Quando `RAM_TOKEN_ADDRESS` é omitido, o script de salas cria um `RAMToken` com a Factory na mesma execução.

### Opção B — Nó local (`localhost`)

Use o mesmo nó para manter os contratos disponíveis ao frontend e a outros scripts. O RPC fica em `http://127.0.0.1:8545`, com chain ID `31337`.

1. Em um terminal, inicie o nó local do Hardhat.

   ```bash
   npx hardhat node --network hardhatMainnet --hostname 127.0.0.1 --port 8545
   ```

2. Em um **segundo terminal**, implante o `RAMToken` e o `RAMExchange`. Use o endereço de `RAMToken` impresso pelo primeiro comando como `RAM_TOKEN_ADDRESS` no segundo. Os scripts usam a mesma conta local para implantar o token e registrar a Factory.

   ```bash
   npm run deploy:ram:local
   RAM_TOKEN_ADDRESS=0xEnderecoDoRAMToken RAM_PRODUCTION_RATES=0.01,0.03 \
     npx hardhat run scripts/deploy-classrooms.ts --network localhost
   ```

Mantenha o primeiro terminal aberto enquanto usar os contratos. Para encerrar o nó, pressione `Ctrl+C` no terminal em que ele está rodando. Ao reiniciar o nó, repita o deploy, pois o estado da rede local é mantido em memória.

---

## 2. Deploy na Rede Sepolia

Para fazer o deploy na testnet **Sepolia**, separe os dados abaixo.

1. Uma **URL RPC da Sepolia** (ex.: Alchemy, Infura ou outro provedor RPC).
2. A **chave privada** de uma carteira de testes com saldo em **Sepolia ETH** para pagar o gás e, ao implantar o `RAMExchange`, a liquidez inicial configurada.

> **Atenção:** Nunca use a chave privada de uma carteira com fundos reais e nunca faça commit de chaves privadas no Git.

### Passo 1 — Configurar `SEPOLIA_RPC_URL` e `SEPOLIA_PRIVATE_KEY`

O arquivo `hardhat.config.ts` usa `configVariable` para ler essas duas credenciais. Você pode configurá-las de duas maneiras:

#### Forma 1: Hardhat Keystore (recomendado)

Armazena os valores criptografados localmente, sem expor a chave privada no histórico do terminal:

```bash
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

*(Você pode listar as chaves cadastradas com `npx hardhat keystore list`.)*

#### Forma 2: Variáveis de ambiente na sessão do terminal

```bash
export SEPOLIA_RPC_URL="https://eth-sepolia.g.alchemy.com/v2/SUA_API_KEY"
export SEPOLIA_PRIVATE_KEY="0xSUA_CHAVE_PRIVADA"
```

### Passo 2 — Executar o deploy na Sepolia

Implante o token e o Exchange primeiro. Depois use a mesma conta admin e o endereço de `RAMToken` impresso pelo primeiro comando para registrar a Factory nesse token. Cada token aceita uma configuração de Factory de confiança.

```bash
npm run deploy:ram:sepolia
RAM_TOKEN_ADDRESS=0xEnderecoDoRAMToken RAM_PRODUCTION_RATES=0.01,0.03 \
  npx hardhat run scripts/deploy-classrooms.ts --network sepolia
```

### Endereços após o deploy

Em qualquer rede, o script de salas imprime os endereços da `CFactory` e da implementação de `Classroom`. Use o endereço da `CFactory` para criar, listar e operar salas. O evento `ClassroomCreated` informa o endereço de cada clone criado. O script de RAM imprime os endereços do `RAMToken` e do `RAMExchange`, além dos parâmetros do Exchange. Guarde os endereços junto da rede em que foram implantados.

## 3. Depositar mais liquidez no RAMExchange (opcional)

Caso queira enviar mais ETH para o `RAMExchange` após o deploy (na Sepolia ou em `localhost`), use o script auxiliar `scripts/deposit-liquidity.ts` com a conta `admin`:

```bash
# Na Sepolia
RAM_EXCHANGE_ADDRESS=0xEnderecoDoRAMExchange \
LIQUIDITY_ETH=0.05 \
npx hardhat run scripts/deposit-liquidity.ts --network sepolia

# No nó local (localhost)
RAM_EXCHANGE_ADDRESS=0xEnderecoDoRAMExchange \
LIQUIDITY_ETH=0.05 \
npx hardhat run scripts/deposit-liquidity.ts --network localhost
```

---

## 4. Variáveis opcionais do deploy de RAM

O script `scripts/deploy-ram.ts` funciona mesmo sem nenhuma variável de ambiente extra, usando valores padrão fixos. Porém, você pode personalizar o deploy definindo qualquer combinação das variáveis opcionais abaixo:

| Variável | O que controla | Valor padrão | Formato / Exemplo |
| --- | --- | --- | --- |
| `RAM_RATE_WEI_PER_TOKEN` | Taxa de conversão em **wei** por **1 RAM inteiro** (`10^18` unidades base), passada ao `constructor` do `RAMExchange`. Deve ser `> 0`. | `1000` | Número inteiro em wei (ex.: `5000` ou `100000000000000`) |
| `RAM_INITIAL_LIQUIDITY_ETH` | Quantidade inicial de **ETH** enviada no `constructor` (`payable`) do `RAMExchange` como liquidez inicial. Pode ser `0`. | `0.001` | Valor decimal em ETH (ex.: `0`, `0.05`, `1`) |
| `RAM_AUTHORIZED_SALAS` | Endereços que serão autorizados logo após o deploy via `RAMToken.setSalasAutorizadas(sala, true)`. | *(nenhum)* | Endereços separados por vírgula (ex.: `0xabc...,0xdef...`) |

### Como passar essas variáveis

Você pode informar apenas as variáveis que quiser alterar (as omitidas continuam usando o valor padrão). O mesmo formato funciona para deploy local, `localhost` e `sepolia`.

#### Exemplo 1 — Definindo direto no comando (inline)

```bash
# Deploy local simulado com taxa, liquidez e salas customizadas
RAM_RATE_WEI_PER_TOKEN=5000 \
RAM_INITIAL_LIQUIDITY_ETH=0.05 \
RAM_AUTHORIZED_SALAS=0x70997970C51812dc3A010C7d01b50e0d17dc79C8,0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC \
npm run deploy:ram
```

```bash
# Deploy na Sepolia sem enviar liquidez inicial em ETH
RAM_RATE_WEI_PER_TOKEN=10000 \
RAM_INITIAL_LIQUIDITY_ETH=0 \
npm run deploy:ram:sepolia
```

#### Exemplo 2 — Exportando antes de rodar o comando

```bash
export RAM_RATE_WEI_PER_TOKEN=5000
export RAM_INITIAL_LIQUIDITY_ETH=0.02
export RAM_AUTHORIZED_SALAS="0x70997970C51812dc3A010C7d01b50e0d17dc79C8"

npm run deploy:ram:local
```

> **Dica:** Se você exportou variáveis na sessão e quiser voltar aos valores padrão depois, basta removê-las com:
> ```bash
> unset RAM_RATE_WEI_PER_TOKEN RAM_INITIAL_LIQUIDITY_ETH RAM_AUTHORIZED_SALAS
> ```
