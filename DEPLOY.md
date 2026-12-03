# Guia de deploy do Student Evolution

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

Mantenha o nó ligado enquanto usar os contratos. Para retomar o mesmo deploy no mesmo nó, repita o comando com o mesmo arquivo de parâmetros e o mesmo ID de deploy. Ao iniciar um nó novo, o estado da rede começa vazio. Use um novo ID de deploy, acrescentando, por exemplo, `--deployment-id local-02` ao comando. Nesse caso, o registro fica em `ignition/deployments/local-02/`. Use `VITE_DEPLOYMENT_ID=local-02` ao iniciar o jogo para selecionar esse registro.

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

## 3. Endereços e ABIs para o frontend

O Ignition imprime os endereços e os grava em `ignition/deployments/<deployment-id>/deployed_addresses.json`. Com o ID padrão, a pasta é `chain-31337` no nó local e `chain-11155111` em Sepolia.

| Chave no arquivo de endereços | Uso |
| --- | --- |
| `RAMEvolution#CFactory` | Criar, listar e operar salas |
| `RAMEvolution#RAMToken` | Consultar saldo de RAM e aprovar gastos |
| `RAMEvolution#RAMExchange` | Cotar e executar a troca de RAM por ETH |
| `RAMEvolution#ClassroomImplementation` | Referência da implementação criada pela Factory |

Para ler uma sala específica, use o endereço do clone retornado por `getClassrooms()` ou emitido em `ClassroomCreated`. Configure o frontend com os endereços da mesma rede selecionada em `VITE_NETWORK`, que aceita `hardhat` para desenvolvimento local e `sepolia` para a rede de testes.

`npm run game` e `npm run game:build` geram as ABIs e os endereços do jogo a partir de `deployed_addresses.json`, `journal.jsonl` e `artifacts/` no registro do Ignition. Versione esses arquivos para que o GitHub Actions possa gerar o mesmo build. A pasta `game/generated/` é criada automaticamente.

Use `VITE_DEPLOYMENT_ID` para selecionar um registro com ID personalizado. Se configurar `VITE_FACTORY_ADDRESS` junto com o ID, o endereço precisa corresponder à Factory desse registro. `VITE_EXCHANGE_ADDRESS` também pode apontar para um Exchange implantado separadamente, desde que esteja registrado pelo Ignition na mesma rede e use o token da Factory. O build falha se faltar o registro ou o artefato correspondente. A variável opcional `VITE_RPC_URL` permite usar outro RPC público. Configure essas variáveis no ambiente `github-pages` se precisar delas no build do site.

### Rodar o jogo no nó local

Com o nó local ligado e o deploy em `chain-31337`, inicie o jogo e abra `http://localhost:3000` no navegador com a MetaMask.

```bash
VITE_NETWORK=hardhat npm run game -- --host localhost
```

### Testar o jogo na Sepolia

1. Após o deploy com o ID padrão, confira `ignition/deployments/chain-11155111/deployed_addresses.json` e inicie o frontend. Só o site roda em `localhost`. As leituras e transações usam a Sepolia, então o nó local do Hardhat pode ficar desligado.

   ```bash
   VITE_NETWORK=sepolia npm run game -- --host localhost
   ```

   Se usou um ID personalizado, passe `VITE_DEPLOYMENT_ID=<deployment-id>` junto com `VITE_NETWORK=sepolia`.

2. Na MetaMask, habilite a exibição das redes de teste e selecione **Sepolia** (chain ID `11155111`). Use uma conta de jogador com Sepolia ETH para pagar o gás de criar sala, fundir, coletar, aprovar e trocar. Essa conta pode ser diferente da carteira que fez o deploy. Abra `http://localhost:3000` e clique em **Conectar Carteira**. [Como exibir redes de teste na MetaMask](https://support.metamask.com/configure/networks/how-to-view-testnets-in-metamask/)

3. Em **Minhas Salas**, crie uma sala, recarregue a página e reabra a mesma sala para confirmar que ela foi registrada. Arraste um dos dois estudantes iniciais sobre o outro, confirme a fusão e confira que surgiu um estudante de nível 2. Aguarde a produção, clique em **Coletar RAM** e confirme que o saldo de RAM da carteira aumentou.

4. Clique em **Trocar RAM por ETH** e escolha uma quantidade dentro do saldo que renda pelo menos 1 wei na cotação exibida. Confirme a aprovação do token se for solicitada e, em seguida, a transação de troca. Confira o valor recebido e a redução do saldo de RAM. A troca depende da reserva de Sepolia ETH do Exchange. Se faltar liquidez, siga a [seção 4](#4-depositar-mais-liquidez-no-ramexchange).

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

## 5. Publicar uma nova versão sem perder acesso às salas existentes

Publique a V2 em paralelo com a V1. Cada sala é um clone que continua ligado à implementação de `Classroom` e à Factory que a criou. Assim, as salas antigas mantêm seus estudantes, seu multiplicador e suas recompensas na V1. A nova Factory cria salas com a lógica da V2.

### Definir o que precisa de um novo deploy

- **Mudança só no frontend.** Gere um novo build com os endereços atuais. A arena já usa os contratos existentes para fusão, coleta e troca.
- **Mudança só no `RAMExchange`.** Use um módulo Ignition que implante apenas o novo Exchange, passando o endereço do `RAMToken` atual ao construtor. Configure a liquidez do novo Exchange e altere apenas `VITE_EXCHANGE_ADDRESS`. O saldo de RAM continua no mesmo token. Cada jogador autoriza o novo Exchange na primeira troca, pois a autorização é por endereço. O Exchange atual oferece depósito e pagamento de trocas, sem função para sacar a reserva e transferi-la à nova versão.
- **Mudança em `Classroom` ou `CFactory`.** Implante uma nova Factory para criar a implementação de `Classroom` atualizada. O módulo `RamEvolution.ts` também implanta um novo `RAMToken` e um novo `RAMExchange` quando executado com um novo ID. Os dois tokens têm saldos distintos, mesmo que compartilhem o símbolo `RAM`. Para compartilhar a moeda da V1, resolva a emissão antes de publicar. O token atual aceita configurar `trustedFactory` uma única vez. A autorização manual via `setSalasAutorizadas` é por sala e dispensa a verificação de destinatário usada com a Factory confiável.

### Implantar uma V2 completa com o Ignition

1. Guarde no Git o código, os parâmetros e o diretório do deploy V1 em `ignition/deployments/`. Com o código novo, rode `npx hardhat test`. Faça o primeiro deploy da V2 no mesmo nó local da V1 e mantenha o nó ligado para preservar as salas do teste.

   ```bash
   npx hardhat ignition deploy ignition/modules/RamEvolution.ts \
     --network localhost \
     --deployment-id local-v2 \
     --parameters ignition/parameters.example.json
   ```

2. Valide as duas versões localmente. Abra uma sala V1 com progresso e confirme que ainda pode coletar RAM. Na V2, crie uma sala e teste fusão, coleta e troca. Use `VITE_NETWORK=hardhat` e os endereços de cada versão ao iniciar o respectivo frontend.

3. Em Sepolia, use as credenciais já descritas na [seção 2](#2-deploy-em-sepolia). Copie `ignition/parameters.example.json` para `ignition/parameters.sepolia-v2.json`, mantenha a chave `RAMEvolution` e ajuste as taxas e a liquidez antes de implantar.

   ```bash
   npx hardhat ignition deploy ignition/modules/RamEvolution.ts \
     --network sepolia \
     --deployment-id sepolia-v2 \
     --parameters ignition/parameters.sepolia-v2.json
   ```

   Os endereços ficam em `ignition/deployments/sepolia-v2/deployed_addresses.json`. Preserve também o diretório da V1. Para retomar um deploy interrompido, repita o comando com o mesmo ID e os mesmos parâmetros. [Documentação do Hardhat Ignition](https://hardhat.org/docs/guides/deployment/using-ignition)

### Manter as duas versões acessíveis no frontend

O frontend atual lista salas de uma Factory por build. Primeiro, publique a V2 em um endereço de teste e mantenha o link da V1 disponível para quem já tem salas. Selecione o novo registro pelo ID do deploy e valide o fluxo em Sepolia antes de divulgar a V2.

```bash
VITE_NETWORK=sepolia \
VITE_DEPLOYMENT_ID=sepolia-v2 \
npm run game:build
```

Para exibir as duas versões no mesmo jogo, faça o frontend consultar as duas Factories, usar a Factory de origem nas operações de cada sala e selecionar um Exchange compatível com o token da sala. Levar o progresso da V1 para uma sala V2 exige uma migração própria para estudantes, multiplicador e recompensas pendentes.
