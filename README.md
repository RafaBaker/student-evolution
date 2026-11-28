# Sample Hardhat 3 Project (`node:test` and `viem`)

This project showcases a Hardhat 3 project using the native Node.js test runner (`node:test`) and the `viem` library for Ethereum interactions.

To learn more about Hardhat 3, please visit the [Getting Started guide](https://hardhat.org/docs/getting-started#getting-started-with-hardhat-3). To share your feedback, join our [Hardhat 3](https://hardhat.org/hardhat3-telegram-group) Telegram group or [open an issue](https://github.com/NomicFoundation/hardhat/issues/new) in our GitHub issue tracker.

## Project Overview

This example project includes:

- A simple Hardhat configuration file.
- Foundry-compatible Solidity unit tests.
- TypeScript integration tests using [`node:test`](https://nodejs.org/api/test.html), the new Node.js native test runner, and [`viem`](https://viem.sh/).
- Examples demonstrating how to connect to different types of networks, including locally simulating OP mainnet.

## Usage

### Demo do RAM Evolution

```sh
npm run game
npm run game:build
npm run game:preview
```

`npm run game` inicia o Vite em `http://localhost:3000`. Defina `PORT` para usar outra porta,
por exemplo `PORT=3100 npm run game`. A carteira, as salas e a economia da arena são simuladas.

`npm run game:build` verifica os tipos do frontend e gera `dist/game`. `npm run game:preview`
serve esse build localmente. `npm run build` compila os contratos com o Hardhat.

Na hospedagem, use `dist/game` como raiz. Sirva os arquivos de `/assets/` diretamente e
encaminhe as rotas da SPA a `index.html`, incluindo `/salas`, `/arena` e os links
antigos `/index.html`, `/rooms.html` e `/arena.html`. Preserve a URL solicitada no
fallback para que o roteador consiga ler a query.
[React Router — hospedagem de SPA](https://reactrouter.com/how-to/spa#4-direct-all-urls-to-indexhtml).

### Running Tests

To run all the tests in the project, execute the following command:

```shell
npx hardhat test
```

You can also selectively run the Solidity or `node:test` tests:

```shell
npx hardhat test solidity
npx hardhat test nodejs
```

### Make a deployment to Sepolia

This project includes an example Ignition module to deploy the contract. You can deploy this module to a locally simulated chain or to Sepolia.

To run the deployment to a local chain:

```shell
npx hardhat ignition deploy ignition/modules/Counter.ts
```

To run the deployment to Sepolia, you need an account with funds to send the transaction. The provided Hardhat configuration includes a Configuration Variable called `SEPOLIA_PRIVATE_KEY`, which you can use to set the private key of the account you want to use.

You can set the `SEPOLIA_PRIVATE_KEY` variable using the `hardhat-keystore` plugin or by setting it as an environment variable.

To set the `SEPOLIA_PRIVATE_KEY` config variable using `hardhat-keystore`:

```shell
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

After setting the variable, you can run the deployment with the Sepolia network:

```shell
npx hardhat ignition deploy --network sepolia ignition/modules/Counter.ts
```
