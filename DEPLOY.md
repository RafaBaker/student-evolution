# Guia de deploy — RAM Evolution

O módulo [RamEvolution.ts](ignition/modules/RamEvolution.ts) usa **Hardhat Ignition** para implantar um `RAMToken` compartilhado pela `CFactory` e pelo `RAMExchange`. O módulo registra a Factory no token, envia a liquidez inicial ao Exchange e registra o endereço da implementação de `Classroom` criada pelo construtor da Factory. Cada jogador cria o clone da sua sala ao chamar `CFactory.createClassroom()`.

## Pré-requisitos

Use uma versão do Node.js compatível com Hardhat 3. O deploy local foi validado com Node.js 26. Instale as dependências na raiz do projeto. O comando `ignition deploy` compila os contratos com o perfil `production`.

```bash
npm install
```

## Parâmetros do módulo

O arquivo [parameters.example.json](ignition/parameters.example.json) contém valores de exemplo para o módulo `RAMEvolution`. Passe o arquivo ao Ignition com `--parameters`. Escreva valores grandes como strings com sufixo `n` para conservar a precisão.

| Parâmetro | Unidade | Valor de exemplo |
| --- | --- | --- |
| `productionRates` | Unidades mínimas de RAM por aluno por segundo, na ordem dos níveis a partir do nível 1 | `0.01`, `0.03` e `0.08` RAM/s |
| `rateWeiPerToken` | Wei por RAM inteiro | `1000` wei/RAM |
| `initialLiquidityWei` | Wei enviados ao Exchange no deploy | `0.001` ETH |

O token tem 18 casas decimais. Por exemplo, `0.01` RAM/s corresponde a `"10000000000000000n"`. A Factory aceita de 2 a 255 taxas positivas. Use três para habilitar os três níveis do jogo. A taxa do Exchange deve ser positiva, e a liquidez inicial pode ser `"0n"`.

## 1. Deploy no nó local

Use o mesmo nó para manter os contratos disponíveis ao frontend e a outros scripts. O RPC fica em `http://127.0.0.1:8545`, com chain ID `31337`.

1. Se o nó estiver desligado, inicie-o em um terminal.

   ```bash
   npx hardhat node --network hardhatMainnet --hostname 127.0.0.1 --port 8545
   ```

2. Em outro terminal, implante os contratos com o Ignition.

   ```bash
   npx hardhat ignition deploy ignition/modules/RamEvolution.ts \
     --network localhost --parameters ignition/parameters.example.json
   ```

Mantenha o nó ligado enquanto usar os contratos. Para retomar o mesmo deploy no mesmo nó, repita o comando com o mesmo arquivo de parâmetros e o mesmo ID de deploy. Ao iniciar um nó novo, o estado da rede começa vazio. Use um novo ID de deploy, acrescentando, por exemplo, `--deployment-id local-02` ao comando. Nesse caso, os endereços serão gravados em `ignition/deployments/local-02/`.

Para testar o módulo em uma rede temporária, use o comando abaixo. Os contratos ficam disponíveis durante a execução do comando.

```bash
npx hardhat ignition deploy ignition/modules/RamEvolution.ts \
  --network hardhatMainnet --parameters ignition/parameters.example.json
```

## 2. Deploy em Sepolia

Use uma URL RPC da Sepolia e uma carteira de testes com saldo em **Sepolia ETH** para pagar o gás e a liquidez inicial. Configure `SEPOLIA_RPC_URL` e `SEPOLIA_PRIVATE_KEY` no keystore do Hardhat.

```bash
npx hardhat keystore set SEPOLIA_RPC_URL
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

Também é possível exportar as duas variáveis no terminal que executará o deploy. Mantenha as credenciais da carteira de testes fora do Git e das variáveis públicas `VITE_*`.

```bash
export SEPOLIA_RPC_URL="https://eth-sepolia.g.alchemy.com/v2/SUA_API_KEY"
export SEPOLIA_PRIVATE_KEY="0xSUA_CHAVE_PRIVADA"
```

Copie os parâmetros de exemplo e ajuste as taxas e a liquidez no arquivo de Sepolia antes de implantar.

```bash
cp ignition/parameters.example.json ignition/parameters.sepolia.json
```

```bash
npx hardhat ignition deploy ignition/modules/RamEvolution.ts \
  --network sepolia --parameters ignition/parameters.sepolia.json
```

## 3. Endereços para o frontend

O Ignition imprime os endereços e os grava em `ignition/deployments/<deployment-id>/deployed_addresses.json`. Com o ID padrão, a pasta é `chain-31337` no nó local e `chain-11155111` em Sepolia.

| Chave no arquivo de endereços | Uso |
| --- | --- |
| `RAMEvolution#CFactory` | Criar, listar e operar salas |
| `RAMEvolution#RAMToken` | Consultar saldo de RAM e aprovar gastos |
| `RAMEvolution#RAMExchange` | Cotar e executar a troca de RAM por ETH |
| `RAMEvolution#ClassroomImplementation` | Referência da implementação criada pela Factory |

Para ler uma sala específica, use o endereço do clone retornado por `getClassrooms()` ou emitido em `ClassroomCreated`. Configure o frontend com os endereços da mesma rede selecionada em `VITE_NETWORK`, que aceita `hardhat` para desenvolvimento local e `sepolia` para a rede de testes.

O frontend carrega a `CFactory` do registro padrão do Ignition para a rede selecionada. Com o nó local ligado e o deploy em `chain-31337`, inicie o jogo e abra `http://localhost:3000` no navegador com a MetaMask.

```bash
VITE_NETWORK=hardhat npm run game -- --host localhost
```

O frontend também carrega o `RAMExchange` do registro do Ignition da rede selecionada. Para um deploy com ID personalizado, configure `VITE_FACTORY_ADDRESS` e `VITE_EXCHANGE_ADDRESS` com os endereços registrados para a Factory e o Exchange. A variável opcional `VITE_RPC_URL` permite usar outro RPC público. Passe as mesmas variáveis a `npm run game:build` ao gerar o site para publicação.

## 4. Depositar mais liquidez no RAMExchange

Use a conta `admin` do Exchange e substitua `0xEnderecoDoRAMExchange` pelo endereço registrado pelo Ignition.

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
