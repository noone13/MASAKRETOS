/**
 * PolSim Engine - Test konsolowy
 *
 * Test z 5 agentami:
 * - 3 lojalni
 * - 1 ambitny
 * - 1 skorumpowany
 *
 * Gracz wydaje rozkazy, silnik rozstrzyga i wypisuje wyniki.
 */

import {
  GameEngine,
  GameState,
  Agent,
  Indicator,
  Institution
} from './core'

// ============================================================================
// KOLORY DLA KONSOLI
// ============================================================================

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
}

function log(message: string, color?: keyof typeof colors): void {
  if (color) {
    console.log(`${colors[color]}${message}${colors.reset}`)
  } else {
    console.log(message)
  }
}

function divider(): void {
  console.log('─'.repeat(60))
}

function header(title: string): void {
  console.log()
  log('═'.repeat(60), 'cyan')
  log(`  ${title}`, 'bright')
  log('═'.repeat(60), 'cyan')
  console.log()
}

// ============================================================================
// TWORZENIE STANU GRY
// ============================================================================

function createTestGame(): GameEngine {
  const state = GameState.createNew({
    gameId: 'test_game',
    gameName: 'Test PolSim Engine'
  })

  // --- Wskaźniki ---
  const indicators = [
    Indicator.create('support', 'Poparcie społeczne', 60, {
      category: 'politics',
      description: 'Poparcie dla rządu wśród społeczeństwa'
    }),
    Indicator.create('government_stability', 'Stabilność rządu', 70, {
      category: 'politics',
      description: 'Stabilność i spójność rządu'
    }),
    Indicator.create('budget', 'Budżet', 50, {
      category: 'economy',
      description: 'Dostępne środki budżetowe'
    }),
    Indicator.create('military_loyalty', 'Lojalność wojska', 65, {
      category: 'military',
      description: 'Lojalność sił zbrojnych wobec rządu'
    }),
    Indicator.create('corruption', 'Korupcja', 30, {
      category: 'society',
      description: 'Poziom korupcji w państwie'
    }),
    Indicator.create('crime', 'Przestępczość', 25, {
      category: 'security',
      description: 'Poziom przestępczości'
    })
  ]

  // Powiązania między wskaźnikami
  indicators[0].affects = [
    { targetId: 'government_stability', strength: 0.3, delay: 0 }
  ]
  indicators[4].affects = [
    { targetId: 'support', strength: -0.2, delay: 1 },
    { targetId: 'budget', strength: -0.1, delay: 0 }
  ]
  indicators[5].affects = [
    { targetId: 'support', strength: -0.15, delay: 0 }
  ]

  state.indicatorEngine.registerAll(indicators)

  // --- Instytucja: Ministerstwo Spraw Wewnętrznych ---
  const msw = Institution.create('msw', 'Ministerstwo Spraw Wewnętrznych', 'executive', {
    loyalty: 60,
    efficiency: 55,
    budget: 100,
    positions: [
      {
        id: 'minister_interior',
        name: 'Minister Spraw Wewnętrznych',
        institutionId: 'msw',
        rank: 10,
        powers: [
          { type: 'arrest' },
          { type: 'investigate' }
        ]
      },
      {
        id: 'deputy_minister_interior',
        name: 'Wiceminister Spraw Wewnętrznych',
        institutionId: 'msw',
        rank: 8,
        powers: []
      }
    ]
  })
  state.addInstitution(msw)

  // --- Agenci ---

  // 3 lojalni agenci
  const loyalAgent1 = Agent.create('agent_loyal_1', 'Jan Kowalski', 'politician', {
    loyalty: 85,
    competence: 70,
    ambition: 40,
    courage: 60,
    corruptibility: 20
  })
  loyalAgent1.position = 'minister_interior'
  msw.assignPosition('minister_interior', loyalAgent1.id)

  const loyalAgent2 = Agent.create('agent_loyal_2', 'Anna Nowak', 'bureaucrat', {
    loyalty: 75,
    competence: 80,
    ambition: 35,
    courage: 50,
    corruptibility: 15
  })
  loyalAgent2.position = 'deputy_minister_interior'
  msw.assignPosition('deputy_minister_interior', loyalAgent2.id)

  const loyalAgent3 = Agent.create('agent_loyal_3', 'Piotr Wiśniewski', 'military', {
    loyalty: 90,
    competence: 65,
    ambition: 30,
    courage: 85,
    corruptibility: 10
  })

  // 1 ambitny agent (niskie loyalty, wysokie ambition = potencjalny sabotaż)
  const ambitiousAgent = Agent.create('agent_ambitious', 'Marek Zieliński', 'politician', {
    loyalty: 25,        // niska lojalność
    competence: 85,
    ambition: 90,       // bardzo wysoka ambicja
    courage: 70,
    corruptibility: 45
  })

  // 1 skorumpowany agent
  const corruptAgent = Agent.create('agent_corrupt', 'Tomasz Kamiński', 'bureaucrat', {
    loyalty: 40,
    competence: 55,
    ambition: 60,
    courage: 30,
    corruptibility: 85  // bardzo wysoka podatność na korupcję
  })

  // Dodaj relacje
  ambitiousAgent.setRelation(loyalAgent1.id, 'rival', -40)
  loyalAgent1.setRelation(ambitiousAgent.id, 'rival', -30)

  // Ambitny ma kontakt z "wrogiem" (dla mechaniki zdrady)
  ambitiousAgent.setRelation('enemy_faction_leader', 'ally', 50)

  state.addAgent(loyalAgent1)
  state.addAgent(loyalAgent2)
  state.addAgent(loyalAgent3)
  state.addAgent(ambitiousAgent)
  state.addAgent(corruptAgent)

  return new GameEngine(state)
}

// ============================================================================
// WYŚWIETLANIE STANU
// ============================================================================

function displayAgents(engine: GameEngine): void {
  header('AGENCI')

  const state = engine.getState()
  const agents = state.getAllAgents()

  for (const agent of agents) {
    const status = agent.isActive() ? '✓' : '✗'
    const statusColor = agent.isActive() ? 'green' : 'red'

    log(`${colors[statusColor]}[${status}]${colors.reset} ${colors.bright}${agent.name}${colors.reset} (${agent.type})`)
    console.log(`    Lojalność: ${formatBar(agent.attributes.loyalty)}`)
    console.log(`    Kompetencja: ${formatBar(agent.attributes.competence)}`)
    console.log(`    Ambicja: ${formatBar(agent.attributes.ambition)}`)
    console.log(`    Odwaga: ${formatBar(agent.attributes.courage)}`)
    console.log(`    Podatność na korupcję: ${formatBar(agent.attributes.corruptibility)}`)

    if (agent.position) {
      log(`    📍 Stanowisko: ${agent.position}`, 'cyan')
    }

    console.log()
  }
}

function displayIndicators(engine: GameEngine): void {
  header('WSKAŹNIKI')

  const state = engine.getState()
  const indicators = state.indicatorEngine.getAll()

  for (const indicator of indicators) {
    const color = indicator.isCritical() ? 'red' : indicator.isLow() ? 'yellow' : 'green'
    console.log(`  ${indicator.name}: ${formatBar(indicator.value, color)}`)
  }
}

function formatBar(value: number, forceColor?: string): string {
  const width = 20
  const filled = Math.round((value / 100) * width)
  const empty = width - filled

  let color: string
  if (forceColor) {
    color = colors[forceColor as keyof typeof colors] || ''
  } else if (value >= 70) {
    color = colors.green
  } else if (value >= 40) {
    color = colors.yellow
  } else {
    color = colors.red
  }

  const bar = `${color}${'█'.repeat(filled)}${colors.dim}${'░'.repeat(empty)}${colors.reset}`
  return `${bar} ${value.toFixed(0)}%`
}

// ============================================================================
// GŁÓWNY TEST
// ============================================================================

async function main(): Promise<void> {
  log('\n🎮 PolSim Engine - Test konsolowy\n', 'bright')
  log('Wersja silnika: 0.1.0', 'dim')
  divider()

  // Utwórz grę
  const engine = createTestGame()

  // Wyświetl początkowy stan
  displayAgents(engine)
  displayIndicators(engine)

  // --- TURA 1: Rozkazy dla lojalnych agentów ---
  header('TURA 1: Rozkazy dla lojalnych agentów')

  log('Wydaję rozkaz: Jan Kowalski - przeprowadź śledztwo', 'cyan')
  engine.issueOrder('agent_loyal_1', 'investigate', { target: 'corruption_case' })

  log('Wydaję rozkaz: Anna Nowak - przygotuj raport', 'cyan')
  engine.issueOrder('agent_loyal_2', 'report', { topic: 'budget_analysis' })

  log('Wydaję rozkaz: Piotr Wiśniewski - rozmieść jednostki', 'cyan')
  engine.issueOrder('agent_loyal_3', 'deploy', { location: 'border' })

  console.log()
  log('Wykonuję turę...', 'yellow')
  const turn1 = engine.tick()

  divider()
  log('WYNIKI TURY 1:', 'bright')

  for (const result of turn1.orderResults) {
    const color = result.outcome === 'completed' ? 'green' :
                  result.outcome === 'failed' ? 'red' : 'yellow'
    log(`  ${result.message}`, color)
  }

  // --- TURA 2: Rozkazy dla trudnych agentów ---
  header('TURA 2: Rozkazy dla ambitnego i skorumpowanego agenta')

  log('Wydaję rozkaz: Marek Zieliński (ambitny) - aresztuj opozycjonistę', 'cyan')
  engine.issueOrder('agent_ambitious', 'arrest', { target: 'opposition_leader' })

  log('Wydaję rozkaz: Tomasz Kamiński (skorumpowany) - przeprowadź nalot', 'cyan')
  engine.issueOrder('agent_corrupt', 'raid', { target: 'smuggler_warehouse' })

  console.log()
  log('Wykonuję turę...', 'yellow')
  const turn2 = engine.tick()

  divider()
  log('WYNIKI TURY 2:', 'bright')

  for (const result of turn2.orderResults) {
    const color = result.outcome === 'completed' ? 'green' :
                  result.outcome === 'sabotaged' ? 'magenta' :
                  result.outcome === 'betrayed' ? 'red' :
                  result.outcome === 'refused' ? 'yellow' : 'red'

    log(`  [${result.outcome.toUpperCase()}] ${result.message}`, color)
  }

  // --- TURA 3: Więcej testów ---
  header('TURA 3: Kolejne rozkazy')

  log('Wydaję rozkaz: Jan Kowalski - przekup informatora', 'cyan')
  engine.issueOrder('agent_loyal_1', 'bribe', { target: 'informant', amount: 1000 })

  log('Wydaję rozkaz: Marek Zieliński - zagróź dziennikarzowi', 'cyan')
  engine.issueOrder('agent_ambitious', 'threaten', { target: 'journalist' })

  console.log()
  log('Wykonuję turę...', 'yellow')
  const turn3 = engine.tick()

  divider()
  log('WYNIKI TURY 3:', 'bright')

  for (const result of turn3.orderResults) {
    const color = result.outcome === 'completed' ? 'green' :
                  result.outcome === 'sabotaged' ? 'magenta' :
                  result.outcome === 'betrayed' ? 'red' :
                  result.outcome === 'refused' ? 'yellow' : 'red'

    log(`  [${result.outcome.toUpperCase()}] ${result.message}`, color)
  }

  // --- KOŃCOWY STAN ---
  displayIndicators(engine)

  // Wyświetl zmiany wskaźników
  header('ZMIANY WSKAŹNIKÓW')

  const state = engine.getState()
  for (const indicator of state.indicatorEngine.getAll()) {
    const history = state.indicatorEngine.getHistory(indicator.id)
    if (history.length >= 2) {
      const change = history[history.length - 1] - history[0]
      const arrow = change > 0 ? '↑' : change < 0 ? '↓' : '→'
      const color = change > 0 ? 'green' : change < 0 ? 'red' : 'dim'
      log(`  ${indicator.name}: ${history[0].toFixed(0)} ${arrow} ${history[history.length - 1].toFixed(0)} (${change >= 0 ? '+' : ''}${change.toFixed(1)})`, color)
    }
  }

  // --- LOG GRY ---
  header('LOG GRY')

  for (const entry of state.getRecentLogs(15)) {
    const typeIcon = entry.type === 'success' ? '✓' :
                     entry.type === 'warning' ? '⚠' :
                     entry.type === 'critical' ? '✗' :
                     entry.type === 'event' ? '📢' : 'ℹ'

    const color = entry.type === 'success' ? 'green' :
                  entry.type === 'warning' ? 'yellow' :
                  entry.type === 'critical' ? 'red' : 'dim'

    log(`  [T${entry.turn}] ${typeIcon} ${entry.message}`, color)
  }

  // --- PODSUMOWANIE ---
  header('PODSUMOWANIE')

  log(`Ukończono tur: ${engine.getTurn()}`, 'bright')
  log(`Siła gracza: ${formatBar(state.calculatePlayerPower())}`)

  const playerPower = state.calculatePlayerPower()
  if (playerPower >= 70) {
    log('\n💪 Twoja pozycja jest silna!', 'green')
  } else if (playerPower >= 40) {
    log('\n⚖️ Twoja pozycja jest stabilna, ale bądź czujny.', 'yellow')
  } else {
    log('\n⚠️ Twoja pozycja jest zagrożona!', 'red')
  }

  console.log()
  divider()
  log('Test zakończony pomyślnie.', 'green')
  console.log()
}

// Uruchom test
main().catch(console.error)
