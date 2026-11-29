# DEEPCORE — Mining Operations

Idle mining simulator com identidade futurista, produção 100% automática, economia em camadas e simulação offline real.

## Como rodar

```bash
npm install
npm run dev        # servidor de desenvolvimento (Vite)
npm run build      # typecheck + build → dist/index.html (arquivo único, abre direto no navegador)
npm test           # suíte de testes do motor (45 verificações)
npm run balance 12 # bot guloso joga 12h simuladas e imprime marcos de progressão
```

## Arquitetura

```
src/
  core/        bignum.ts (classe D: mantissa × 10^expoente), format.ts, events.ts (EventBus tipado)
  data/        definições puras: items, regions, recipes, upgrades, tech, achievements, layers
  state/       state.ts (GameState serializável), save.ts (versionado, migrações, backup)
  systems/     lógica — um módulo por sistema
    stats.ts       pipeline de atributos derivados (todas as fontes de modificador)
    mining.ts      máquina de estados do minerador (+ lote de viagens completas)
    inventory.ts   depósito (kg) e armazém (unidades); nada é descartado
    forge.ts       forjas, receitas, AUTO, prioridades, reservas de insumo
    market.ts      vendas automáticas, demanda, reservas, contratos
    depth.ts       poço, profundidade e regiões
    purchase.ts    compra genérica de upgrades (dinheiro, rubis, fragmentos) e tecnologia
    chrono.ts      Núcleo Cronológico (Carga Cronal, Eco Temporal, distribuição, velocidade)
    progress.ts    abas progressivas, conquistas, recompensa diária, objetivos
    prestige.ts    Ruptura do Núcleo (camada 1)
    offline.ts     simulação offline + relatório
  engine/game.ts   orquestrador: estado, bus, cache de stats, ordem dos sistemas
  render/scene.ts  cena animada em canvas (somente leitura do estado)
  ui/              shell, abas, componentes, modais, toasts
```

**Fluxo:** `Game.tick(realDt)` → Núcleo Cronológico define a velocidade → `simulate(dt)` roda, em ordem fixa:
profundidade → mineração → forjas → mercado → contratos (+ conquistas/desbloqueios a cada 1s).
Os sistemas mutam o estado e emitem eventos; UI, partículas e conquistas escutam o `EventBus`.
`computeStats()` é recalculado apenas quando algo é comprado/desbloqueado (`invalidate()`).

### Números grandes
`D` guarda `m × 10^e` com expoente `number` → valores até ~10^(9×10^15). Suporta aritmética,
`pow`, `log10`, comparação, custo geométrico (`geoCost`) e máximo comprável (`geoMaxAffordable`).
Formatação configurável: padrão (K…Oc), científica (`1.00e30`, `1.00e1000`) e engenharia.

### Simulação offline
Ao abrir o jogo: `ausência = agora − lastSave`. O Eco Temporal define quanto desse tempo é coberto
(estoque + geração durante a ausência, limitado ao reservatório) e a Eficiência de Simulação converte em
tempo de produção. Os **mesmos sistemas** rodam em até 3000 passos; mineração e forjas processam `dt`
grande em lote (viagens completas, lotes inteiros) respeitando bolsa, depósito, armazém, combustível,
reservas e contratos. Testado: offline com 100% de eficiência ≈ online (razão 1,008); 2h simuladas em ~40 ms.

### Salvamento
Autosave a cada 15s, ao ocultar a aba e ao fechar. Payload versionado (`SAVE_VERSION` + `MIGRATIONS`),
merge com o estado padrão (campos novos recebem defaults), cópia de backup e export/import em Base64.

## Conteúdo desta entrega
- Minerador automático (golpe → bolsa → retorno → descarga), até 6 equipes animadas + reforço de equipe
- 7 regiões com mix de minérios, achados raros, rendimento e visual próprios
- Depósito com gargalo visível (mineradores aguardam; nenhum minério se perde)
- Até 8 forjas, 12 receitas em cadeia, combustível, lotes, prioridades, modo AUTO, reciclagem
- Mercado com venda automática por item, reservas para forjas/contratos, demanda flutuante, contratos
- 15 upgrades, 6 funcionários, 12 tecnologias, 30+ conquistas, recompensa diária com sequência
- Núcleo Cronológico completo (slider, 1x–60x, loja de rubis com 6 upgrades)
- Ruptura do Núcleo (prestígio) com 7 melhorias permanentes
- Roadmap das próximas camadas (Expedições, Era Primordial, Instituto, Sóis, Expansão Temporal)

## Como estender (nova camada)
1. Definições em `src/data/` e um registro em `data/layers.ts` (`implemented: true`).
2. Estado em `GameState` + default em `createInitialState` (o merge do save cuida de saves antigos).
3. Um `systems/<camada>.ts` com `tick(g, dt)` chamado em `Game.simulate`.
4. Modificadores em `computeStats()` — nunca multiplique valores diretamente nos sistemas.
5. Uma aba em `ui/tabs/` + entrada em `TABS` (`systems/progress.ts`) com condição de desbloqueio.
