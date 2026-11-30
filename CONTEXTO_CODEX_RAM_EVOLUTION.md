# Contexto do projeto para o Codex — RAM Evolution (DApp)

> **Propósito:** este arquivo é o contexto funcional e técnico para começar a implementar **os contratos inteligentes** do projeto. Leia antes de propor mudanças ou escrever código. Priorize uma implementação pequena, segura, testável e aderente à especificação da disciplina. **Não presuma que sugestões ainda não aprovadas já são decisões do grupo.**

## 1. Origem e requisitos obrigatórios da disciplina

Disciplina: **INF17402 — Blockchains e Smart Contracts**. Referência: arquivo **`2026-2-Especificação do Projeto Final.pdf`**, disponibilizado pelo grupo.

Requisitos expressos na especificação:

1. Criar uma DApp com interface que permita interagir com smart contracts; acessível via HTTP em máquina do Labgrad3 ou em nuvem pública.
2. Implantar contratos na **rede de teste Ethereum Sepolia**.
3. Publicar **todo o código no GitHub**.
4. Usar **modifiers** em contratos para controlar/validar execução de funções.
5. **Emitir Events** nos contratos; o frontend deverá **capturar esses eventos e reagir a eles**.
6. O **contrato principal deve ser uma Contract Factory** capaz de criar contratos novos **e chamar funções de ao menos um contrato que ele criou**.
7. Utilizar uma ferramenta de **testes unitários** (ex.: Hardhat/Mocha) e demonstrar os testes.

Entregas indicadas pelo documento: descrição geral (10/nov), contratos + acesso HTTP + Git (03/dez, 17h), apresentação (03 a 10/dez). Confirmar eventuais atualizações diretamente com a disciplina; não tratar essas datas como informação sobre o estado atual da entrega.

## 2. Conceito do jogo — decisão do grupo

Inspirado na mecânica de **Cow Evolution**, mas com temática de **Ciência da Computação**.

- A **fazenda** é substituída por uma **sala de aula**.
- As **vacas** são substituídas por **estudantes de Computação**.
- Estudantes de mesmo nível podem ser combinados para produzir um estudante de nível mais alto.
- Estudantes produzem, com o passar do tempo, recompensas denominadas **RAMToken (RAM)**.
- RAM serve para **comprar estudantes**, **melhorar salas de aula** e, por meio de outro contrato, **ser resgatado em Sepolia ETH**.
- Cada sala terá **seu próprio contrato** e estado independente.
- Existe **uma única moeda ERC-20 RAMToken compartilhada** por todas as salas. *Uma sala produzir RAM não significa implantar um ERC-20 separado por sala.*
- O resgate de RAM em ETH será administrado por um contrato próprio, semelhante a um balcão de swap com taxa definida, e não exige implementar uma DEX completa.
- **Sepolia ETH é ETH de teste, não ETH da mainnet e não representa uma premiação financeira real.**

Nome do jogo **“RAM Evolution”** é provisório e pode mudar.

## 3. Arquitetura acordada / recomendada

```text
Jogador (carteira MetaMask)
       |
       v
ClassroomFactory.sol  <---- contrato principal; cria e gerencia clones
       |     |
       |     +-- valida proprietário da sala e encaminha operações
       v
Classroom.sol (implementação, uma única implantação)
       |
       +-- clone Classroom #1 (estado independente)
       +-- clone Classroom #2 (estado independente)
       +-- clone Classroom #3 (estado independente)

RAMToken.sol (ERC-20 único, saldo por carteira)
       ^
       | emissão autorizada quando recompensas são reivindicadas
       |
ClassroomFactory / módulo de recompensas autorizado

RAMExchange.sol
       | recebe/queima RAM conforme regra definida
       +--> transfere Sepolia ETH de uma reserva pré-abastecida
```

### 3.1 `ClassroomFactory.sol` — obrigatório, contrato principal

- Registrar endereço da **implementação** de `Classroom` usada pelos clones.
- Criar novas salas com `Clones.clone(implementation)` da OpenZeppelin.
- **Inicializar cada clone na mesma transação de criação**.
- Registrar o endereço de cada clone e seu proprietário; permitir consulta/listagem de salas por jogador.
- Expor operações que **chamam funções nos clones**, por exemplo `mergeStudents(classroom, level)` e/ou `claimRewards(classroom)`. Essa chamada é **obrigatória para demonstrar o requisito de Factory**, não bastando apenas registrar clones.
- Validar que a sala foi criada/registrada por esta Factory e pertence ao chamador **antes** de encaminhar operações.
- Emitir `ClassroomCreated` e, conforme o fluxo adotado, eventos de coleta.
- Integrar de forma segura a emissão de RAM ao contrato ERC-20.

### 3.2 `Classroom.sol` — implementação compartilhada por clones

- Armazenar **proprietário**, **Factory autorizada**, contagem de estudantes por nível, melhorias da sala, produção, última contabilização/coleta e saldo de recompensas acumuladas **ainda não emitidas** (se essa for a estratégia escolhida).
- Permitir combinar **2 estudantes do mesmo nível em 1 do nível seguinte** (regra proposta para o MVP).
- Calcular recompensas **sob demanda**, sem enviar transação a cada segundo/minuto.
- Verificar capacidade, limites e regras antes de comprar/melhorar/combinar estudantes.
- Emitir eventos como `StudentsMerged`, `StudentPurchased`, `ClassroomUpgraded`.
- Para operações de alteração de estado, preferir acesso **somente pela Factory** (`onlyFactory`), que validou o jogador.
- Nos clones, `msg.sender` será a **Factory** quando ela encaminhar uma ação; **não confundir `msg.sender` com o jogador original**.
- Usar `initialize(...)` protegida para execução uma única vez, em vez de depender de constructor para parâmetros individuais dos clones. O construtor da implementação pode chamar `_disableInitializers()` para impedir inicialização indevida da própria implementação; isso não impede inicializar o armazenamento dos clones.

### 3.3 `RAMToken.sol` — ERC-20 único

- Um token ERC-20, nome **RAMToken**, símbolo sugerido **RAM**.
- Cada jogador mantém RAM em sua carteira; não há um ERC-20 separado para cada sala.
- **Restringir `mint`** a papel/contrato autorizado (por exemplo, somente a Factory), usando `AccessControl` ou design equivalente.
- `RAMExchange` deve conseguir recolher RAM mediante autorização ERC-20 (`approve`/`transferFrom`) e aplicar a política de queima/retenção adotada.
- Seguir a convenção de `decimals()` do ERC-20; tratar quantidades internamente em unidades mínimas. Decidir explicitamente se a economia do jogo opera com tokens inteiros ou com frações.

### 3.4 `RAMExchange.sol` — resgate RAM → Sepolia ETH

- Contrato recebe Sepolia ETH por financiamento explícito (função `fund()` payable ou `receive()` e evento de depósito).
- O jogador fornece RAM; o contrato entrega **Sepolia ETH da reserva que já possui**, segundo regra/taxa transparente e testada.
- Validar saldo/allowance RAM, quantia mínima, reserva ETH suficiente, limites de resgate e autorização.
- Emitir `RAMRedeemed(player, ramAmount, ethAmount)` e evento de depósito de reserva.
- Usar verificações-efeitos-interações, proteção de reentrância onde apropriado e transferências ERC-20 seguras (`SafeERC20`).
- Se os RAM recebidos forem **queimados**, definir e testar exatamente como isso ocorrerá (`burnFrom` autorizado, ou recolher e queimar conforme a interface do token). Não confundir `transferFrom` com queima automática.
- O contrato **não cria ETH** e **não consegue chamar automaticamente um faucet externo**: alguém precisa depositar Sepolia ETH previamente.
- A lógica de swap deve suportar reserva esgotada de maneira previsível (reverter com erro claro), sem afetar o jogo principal.
- Evitar chamar isso de AMM/DEX se for apenas resgate a **taxa fixa**.

## 4. Clones da OpenZeppelin — decisão arquitetural

Aplicar **OpenZeppelin `Clones` / ERC-1167** apenas às salas:

- Factory e implementação `Classroom` são implantadas normalmente; os jogadores criam instâncias baratas de sala via clones.
- Cada clone possui **endereço e armazenamento próprios**, executando código da implementação via `delegatecall`.
- Usar `Initializable`/`initializer` ou mecanismo de inicialização única equivalente.
- Criação + inicialização **atômicas** para evitar que terceiros inicializem clones não configurados.
- Não reutilizar variáveis `immutable`/constructor da implementação para dados específicos dos clones; armazená-los via `initialize` no clone.
- ERC-1167 clones **não são proxies atualizáveis automaticamente**. Não presumir que atualizar o código da implementação alterará os clones existentes.
- **Não criar um contrato por estudante:** manter estudantes como estado (ex.: `mapping(uint8 => uint256) studentsByLevel`) dentro da sala.
- `RAMToken` e `RAMExchange` serão contratos compartilhados, sem clones no MVP.

## 5. Fluxos funcionais esperados

### A. Criar sala

1. Jogador chama `ClassroomFactory.createClassroom()`.
2. Factory cria o clone, chama `initialize(player, factory, ...)` **na mesma transação**.
3. Factory registra o clone e seu proprietário; emite `ClassroomCreated`.
4. Sala inicia com configuração e estudantes iniciais **a definir**.

### B. Combinar estudantes

1. Jogador solicita `ClassroomFactory.mergeStudents(classroom, level)`.
2. Factory confere autoria/registro da sala.
3. Factory chama `Classroom.mergeStudents(level)`.
4. Sala contabiliza recompensas **até aquele instante antes de alterar a taxa de produção**, verifica se há ≥2 estudantes e troca 2 por 1 no nível seguinte.
5. Sala emite `StudentsMerged` com dados necessários para o frontend atualizar sprites e informação.

### C. Coletar RAM

1. Jogador chama `ClassroomFactory.claimRewards(classroom)`.
2. Factory valida permissão e chama uma função autorizada da sala que **apura e consome** a recompensa pendente.
3. A Factory (ou emissor autorizado escolhido) chama `RAMToken.mint(player, amount)`.
4. Emitir evento de coleta; evitar qualquer caminho que permita emitir a mesma recompensa duas vezes.
5. Se a transação falhar, todo o processo deve reverter sem perder recompensas.

### D. Comprar estudantes / upgrades

1. Jogador aprova ou autoriza despesa de RAM.
2. Factory / sala valida custo e aplica a compra em um fluxo atômico.
3. RAM é efetivamente cobrado (transferido ou queimado, conforme escolha de design).
4. Antes de mudar produção, liquidar contabilidade já acumulada.
5. Emitir evento; atualizar custo, inventário e taxa de produção.

> Atenção: o contrato de sala **não deve acreditar em saldo, produção, tempo, custo ou quantidade informados pelo frontend**. A blockchain define as regras e valida tudo.

### E. Resgatar RAM por Sepolia ETH

1. Jogador autoriza `RAMExchange` a gastar seus RAM via `approve`.
2. Jogador chama `redeem(ramAmount)`.
3. Exchange calcula ETH pela taxa definida on-chain, valida saldo/allowance/limites/reserva e consome RAM.
4. Exchange transfere Sepolia ETH ao jogador, emite `RAMRedeemed`.
5. Se a reserva estiver vazia, o resgate falha, **mas as outras mecânicas continuam disponíveis**.

## 6. Regras e segurança que não podem ser esquecidas

- **Contabilidade temporal:** produção = taxa de RAM por unidade de tempo × tempo transcorrido; liquidar antes de qualquer alteração de nível, quantidade de alunos, upgrades ou bônus. Especificar unidade de tempo, arredondamento e casas decimais para não perder nem duplicar recompensas.
- **Tempo:** usar `block.timestamp` apenas para progressão casual, reconhecendo sua pequena margem de manipulação; não é aleatoriedade segura.
- **Emissão protegida:** ninguém deve poder chamar `mint` livremente. Não permitir autorizar uma sala arbitrária ou falsificada.
- **Autorização:** validar `classroomOwner[classroom] == msg.sender` **e** que a sala foi criada pela Factory. Restringir ações internas do clone a `onlyFactory` quando aplicável.
- **Reentrância:** atenção em `redeem`, pagamento ETH, cobrança de RAM e funções que envolvem chamadas externas.
- **Loops e escala:** não iterar todas as salas ou todos os alunos para atualizar produção em uma única transação; armazenar contadores/taxas agregadas.
- **Conservação:** fusão consome exatamente dois alunos e produz um; compras cobram apenas uma vez; coletas não duplicam RAM.
- **Economia:** RAM poderá ser produzido ao longo do tempo, mas Sepolia ETH é limitado. Os valores de conversão são didáticos, **não garantem rendimento real**.
- **Faucets:** não pressupor disponibilidade ilimitada de Sepolia ETH ou que carteiras novas terão gas; avaliar limites antiabuso do resgate. Limite por carteira isolado não impede Sybil.
- **Eventos:** serão capturados pelo frontend, mas **não substituem o armazenamento do estado**.
- **Segredos:** não colocar private keys, mnemonics, API keys privadas, `.env` ou segredos no Git ou no bundle do frontend.
- **Deployment:** testar localmente primeiro, depois implantar na Sepolia e documentar os endereços.

## 7. Eventos sugeridos para o MVP

- `ClassroomCreated(address indexed player, address indexed classroom)` — Factory.
- `StudentsMerged(address indexed player, uint8 oldLevel, uint8 newLevel)` — sala (receber jogador de armazenamento confiável, não usar `msg.sender` como se fosse o jogador se a chamada veio da Factory).
- `StudentPurchased(address indexed player, uint8 level, uint256 cost)` — sala.
- `ClassroomUpgraded(address indexed player, uint256 newUpgradeLevel, uint256 cost)` — sala.
- `RAMClaimed(address indexed player, address indexed classroom, uint256 amount)` — Factory e/ou sala (evitar dupla contagem na interface).
- `RAMRedeemed(address indexed player, uint256 ramAmount, uint256 ethAmount)` — Exchange.
- `ExchangeFunded(address indexed sender, uint256 ethAmount)` — Exchange.

O frontend, futuramente, deve reagir a eles: animação de evolução de alunos, atualização de sala, saldo RAM, confirmação de resgate etc. **O requisito inclui capturar Events na interface**, não apenas emiti-los.

## 8. Estrutura de repositório sugerida (monólito modular)

```text
ram-evolution/
├── contracts/
│   ├── Classroom.sol
│   ├── ClassroomFactory.sol
│   ├── RAMToken.sol
│   └── RAMExchange.sol
├── test/
│   ├── ClassroomFactory.test.ts
│   ├── Classroom.test.ts
│   ├── RAMToken.test.ts
│   └── RAMExchange.test.ts
├── scripts/
│   └── deploy.ts
├── src/                     # frontend React + Phaser, fora do escopo inicial
│   ├── game/
│   ├── components/
│   └── blockchain/
├── hardhat.config.ts
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

Stack planejada: **Solidity + OpenZeppelin Contracts + Hardhat + TypeScript + Mocha/Chai** para contratos; **React + Phaser + ethers.js** para o frontend futuro. Usar as versões efetivamente instaladas no repositório e verificar compatibilidade antes de escrever código; não inventar versões ou scripts que não existam.

## 9. Decisões que ainda precisam ser definidas (não inventar silenciosamente)

1. Quantos alunos vêm na sala inicial e qual é o nível inicial?
2. Quantos níveis existem, quais são seus nomes (ex.: Calouro → Estagiário → Desenvolvedor) e as taxas RAM/tempo de cada nível?
3. Haverá limite de estudantes por sala? Qual custo/fórmula dos upgrades de capacidade e de novas salas?
4. Como RAM é gasto: **queima** (`burnFrom`) ou **tesouraria** (`transferFrom`)? Vale para compras e resgates?
5. Os jogadores podem criar **múltiplas salas** (recomendado) e qual custo de criação das adicionais?
6. Qual a taxa de resgate RAM → Sepolia ETH, limite por período e teto de resgate?
7. Quem pode abastecer a reserva, alterar a taxa e pausar o Exchange?
8. A emissão de RAM ocorrerá diretamente pela Factory (mais simples) ou por um módulo de recompensas autorizado?
9. Frações de RAM serão permitidas? Qual escala fixa de contabilidade?
10. As primeiras compras poderão ser efetuadas com RAM sem criar um ciclo de aquisição impossível? (Ex.: alunos iniciais gratuitos.)

**Padrão de trabalho para o Codex:** quando for indispensável fixar um número para desenvolver o MVP, propor valores provisórios como **constantes configuráveis**, registrar explicitamente a suposição e solicitar validação do grupo antes de consolidar regras econômicas. Não criar mecânicas extras sem solicitação.

## 10. Plano de implementação recomendado ao Codex

### Fase 1 — Esqueleto e Factory (prioridade atual)

- Inspecionar o repositório existente e não sobrescrever arquivos sem necessidade.
- Configurar/validar Hardhat e OpenZeppelin.
- Criar `Classroom` clonável com `initialize` seguro, proprietário/Factory, estudantes iniciais e `onlyFactory`.
- Criar `ClassroomFactory` com `Clones.clone`, registro de clones, consulta por jogador, validação de titularidade e **encaminhamento de `mergeStudents` ao clone**.
- Adicionar eventos, modifiers, erros claros e testes para essa etapa.
- Não implementar token/swap antes de confirmar que o fluxo Factory ↔ clone funciona.

### Fase 2 — Economia RAM

- Implementar `RAMToken` ERC-20 com `mint` restrito.
- Implementar produção passiva e coleta sem duplicidade, com testes de passagem de tempo (`time.increase` / helpers compatíveis).
- Implementar compra de estudantes e upgrades com cobrança segura.

### Fase 3 — Exchange

- Criar `RAMExchange`, financiar reserva, implementar resgate RAM → Sepolia ETH, eventos e testes de segurança.
- Testar saldo insuficiente, allowance insuficiente, reserva insuficiente, arredondamento, reentrância e permissões administrativas.

### Fase 4 — Deploy e integração

- Script de deploy que implanta implementação da sala, RAMToken, Factory, Exchange; configura permissões e verifica endereços.
- Implantar na Sepolia.
- Integrar frontend posteriormente, com listeners para Events e leituras do estado após confirmação.

## 11. Critérios de aceitação e testes mínimos

**Factory/clones**
- Dois jogadores criam salas; cada sala tem endereço próprio, configuração válida e proprietário correto.
- Um jogador pode criar duas salas se a regra permitir; ambas ficam registradas.
- As salas têm armazenamento independente e compartilham a mesma implementação.
- Um terceiro não consegue inicializar novamente o clone nem operar a sala alheia.
- A Factory chama efetivamente uma função do clone; a fusão 2→1 funciona e reverte com saldo insuficiente.
- `ClassroomCreated` e `StudentsMerged` são emitidos com parâmetros coerentes.

**Produção/token**
- Aumento do tempo aumenta a recompensa corretamente.
- Modificar a taxa de produção não credita taxa nova por tempo anterior.
- Coletar duas vezes sem tempo adicional não duplica valores.
- Somente emissor autorizado consegue emitir RAM.
- Pagamento por alunos/upgrades é cobrado exatamente uma vez e respeita saldo/allowance.

**Exchange**
- Financiamento aumenta a reserva.
- Resgate bem-sucedido consome RAM e envia exatamente a quantia de Sepolia ETH definida pela regra.
- Sem reserva suficiente, sem RAM suficiente ou sem permissão adequada, a transação reverte.
- Só papéis autorizados ajustam parâmetros administrativos; testar proteção contra reentrância.

**Projeto/entrega**
- Testes unitários executáveis via comando documentado no README.
- Deploy demonstrável em Sepolia, GitHub com fontes e frontend disponível por HTTP.
- Eventos de contrato realmente observados e utilizados na interface (fase posterior).

## 12. Instruções práticas para o Codex nesta sessão

1. **Começar pelos contratos, não pelo frontend.**
2. Primeiro ler `package.json`, `hardhat.config.ts`, contratos e testes existentes (se houver).
3. Apresentar um plano curto antes de modificar muitos arquivos.
4. Priorizar o **MVP da Factory + clones + gerenciamento centralizado**.
5. Separar **requisitos obrigatórios**, **decisões confirmadas** e **suposições provisórias**.
6. Implementar testes junto com cada regra, reportando quais passaram e quais falharam de fato.
7. Não chamar uma implementação de “segura”, “testada” ou “implantada” sem executar/verificar.
8. Não criar token ERC-20 por sala, não criar contratos por aluno, não usar oráculo de preço/DEX real sem demanda do grupo.
9. Se já existir código, preferir mudanças pequenas e explicar trade-offs de arquitetura.
10. Se precisar de decisões econômicas ainda abertas, fornecer opções com implicações, sem bloquear a implementação de Factory e clones.

## 13. Primeiro pedido sugerido ao Codex

> Leia este documento e inspecione a estrutura atual do repositório. Quero começar **somente pela Fase 1**: implementar `Classroom.sol` como contrato clonável e `ClassroomFactory.sol` usando OpenZeppelin `Clones`. A Factory deve criar, inicializar e registrar salas, permitir listar salas por proprietário, validar autorização e encaminhar `mergeStudents` para o clone correspondente. Inclua `modifiers`, `events` e testes unitários com Hardhat. Antes de codificar, identifique as versões instaladas e apresente os arquivos que serão criados/alterados; use valores provisórios explícitos para estudantes iniciais e níveis, sem implementar ainda `RAMToken` ou `RAMExchange`.

---

**Resumo da decisão arquitetural:** uma `ClassroomFactory` gerencia clones ERC-1167 de `Classroom`, cada sala mantém seus dados e estudantes, `RAMToken` é um ERC-20 único e `RAMExchange` resgata RAM em **Sepolia ETH pré-financiado**. A prioridade imediata é comprovar, por código e testes, a interação **Factory ↔ clone** exigida pela disciplina.
