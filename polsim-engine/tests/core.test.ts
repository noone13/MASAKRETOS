/**
 * PolSim Engine - Core Tests
 */

import { describe, test, expect, beforeEach } from 'bun:test'
import {
  Agent,
  Order,
  OrderResolver,
  Indicator,
  IndicatorEngine,
  Institution,
  GameState,
  GameEngine,
  Faction
} from '../src/core'

describe('Agent', () => {
  test('creates agent with correct attributes', () => {
    const agent = Agent.create('test_1', 'Test Agent', 'politician', {
      loyalty: 80,
      competence: 70,
      ambition: 50,
      courage: 60,
      corruptibility: 30
    })

    expect(agent.id).toBe('test_1')
    expect(agent.name).toBe('Test Agent')
    expect(agent.type).toBe('politician')
    expect(agent.attributes.loyalty).toBe(80)
    expect(agent.isActive()).toBe(true)
  })

  test('modifies attributes within bounds', () => {
    const agent = Agent.create('test_2', 'Test', 'bureaucrat', { loyalty: 50 })

    agent.modifyAttribute('loyalty', 60)
    expect(agent.attributes.loyalty).toBe(100) // capped at 100

    agent.modifyAttribute('loyalty', -150)
    expect(agent.attributes.loyalty).toBe(0) // capped at 0
  })

  test('manages relations correctly', () => {
    const agent = Agent.create('test_3', 'Test', 'politician')

    agent.setRelation('agent_2', 'ally', 60)
    expect(agent.hasRelationWith('agent_2')).toBe(true)
    expect(agent.getRelation('agent_2')?.type).toBe('ally')
    expect(agent.getRelation('agent_2')?.strength).toBe(60)

    agent.setRelation('agent_2', 'rival', -40)
    expect(agent.getRelation('agent_2')?.type).toBe('rival')
    expect(agent.getRelation('agent_2')?.strength).toBe(-40)
  })

  test('calculates fear correctly', () => {
    const braveAgent = Agent.create('brave', 'Brave', 'military', {
      courage: 90,
      ambition: 30
    })

    const cowardAgent = Agent.create('coward', 'Coward', 'bureaucrat', {
      courage: 20,
      ambition: 80
    })

    const braveFear = braveAgent.calculateFear(70)
    const cowardFear = cowardAgent.calculateFear(70)

    expect(cowardFear).toBeGreaterThan(braveFear)
  })

  test('serializes and deserializes correctly', () => {
    const original = Agent.create('test_4', 'Original', 'politician', {
      loyalty: 75,
      competence: 80
    })
    original.wealth = 1000
    original.setRelation('friend', 'ally', 50)

    const json = original.toJSON()
    const restored = Agent.fromJSON(json)

    expect(restored.id).toBe(original.id)
    expect(restored.name).toBe(original.name)
    expect(restored.attributes.loyalty).toBe(original.attributes.loyalty)
    expect(restored.wealth).toBe(original.wealth)
    expect(restored.relations.length).toBe(1)
  })
})

describe('Indicator', () => {
  test('creates indicator with correct values', () => {
    const indicator = Indicator.create('test_ind', 'Test Indicator', 60, {
      min: 0,
      max: 100,
      category: 'economy'
    })

    expect(indicator.id).toBe('test_ind')
    expect(indicator.value).toBe(60)
    expect(indicator.getNormalized()).toBeCloseTo(0.6)
    expect(indicator.getPercentage()).toBeCloseTo(60)
  })

  test('modifies value within bounds', () => {
    const indicator = Indicator.create('test', 'Test', 50)

    indicator.modify(60)
    expect(indicator.value).toBe(100)

    indicator.modify(-150)
    expect(indicator.value).toBe(0)
  })

  test('detects critical and low states', () => {
    const lowIndicator = Indicator.create('low', 'Low', 15)
    const highIndicator = Indicator.create('high', 'High', 85)
    const normalIndicator = Indicator.create('normal', 'Normal', 50)

    expect(lowIndicator.isCritical()).toBe(true)
    expect(lowIndicator.isLow()).toBe(true)
    expect(highIndicator.isCritical()).toBe(true)
    expect(highIndicator.isHigh()).toBe(true)
    expect(normalIndicator.isCritical()).toBe(false)
  })
})

describe('IndicatorEngine', () => {
  let engine: IndicatorEngine

  beforeEach(() => {
    engine = new IndicatorEngine()
  })

  test('registers and retrieves indicators', () => {
    const ind = Indicator.create('budget', 'Budget', 50)
    engine.register(ind)

    expect(engine.get('budget')).toBe(ind)
    expect(engine.getValue('budget')).toBe(50)
  })

  test('modifies indicators', () => {
    engine.register(Indicator.create('test', 'Test', 50))
    engine.modify('test', 20)

    expect(engine.getValue('test')).toBe(70)
  })

  test('tracks history', () => {
    engine.register(Indicator.create('test', 'Test', 50))
    engine.update()
    engine.update()

    const history = engine.getHistory('test')
    expect(history.length).toBeGreaterThanOrEqual(2)
  })

  test('processes affects between indicators', () => {
    const source = Indicator.create('source', 'Source', 80, {
      affects: [{ targetId: 'target', strength: 0.5, delay: 0 }]
    })
    const target = Indicator.create('target', 'Target', 50)

    engine.register(source)
    engine.register(target)

    const result = engine.update()

    // Source is at 80% (0.8 normalized), deviation from 0.5 = +0.3
    // Change = 0.3 * 0.5 * 10 = 1.5
    expect(result.changes.length).toBeGreaterThan(0)
  })
})

describe('Order & OrderResolver', () => {
  test('creates order correctly', () => {
    const order = Order.create('player', 'agent_1', 'investigate', { target: 'corruption' })

    expect(order.issuerId).toBe('player')
    expect(order.receiverId).toBe('agent_1')
    expect(order.type).toBe('investigate')
    expect(order.isFromPlayer()).toBe(true)
    expect(order.isResolved()).toBe(false)
  })

  test('resolves order for loyal agent', () => {
    const resolver = new OrderResolver()
    const order = Order.create('player', 'agent', 'report')

    const loyalAgent = Agent.create('agent', 'Loyal', 'politician', {
      loyalty: 90,
      competence: 80,
      ambition: 30,
      courage: 70,
      corruptibility: 20
    })

    const result = resolver.resolve(order, {
      receiver: loyalAgent,
      playerPower: 70,
      availableResources: 50,
      requiredResources: 5
    })

    // Loyal agent should accept the order
    expect(result.accepted).toBe(true)
    expect(['completed', 'failed']).toContain(result.outcome)
  })

  test('sabotages order for ambitious disloyal agent', () => {
    const resolver = new OrderResolver()
    const order = Order.create('player', 'agent', 'arrest')

    const ambitiousAgent = Agent.create('agent', 'Ambitious', 'politician', {
      loyalty: 20,   // < 30
      competence: 80,
      ambition: 80,  // > 60
      courage: 60,
      corruptibility: 40
    })

    // Run multiple times to account for randomness
    let sabotaged = false
    for (let i = 0; i < 10; i++) {
      const result = resolver.resolve(order, {
        receiver: ambitiousAgent,
        playerPower: 50,
        availableResources: 50,
        requiredResources: 30
      })
      if (result.outcome === 'sabotaged') {
        sabotaged = true
        break
      }
    }

    expect(sabotaged).toBe(true)
  })
})

describe('Institution', () => {
  test('creates institution correctly', () => {
    const inst = Institution.create('msw', 'Ministry of Interior', 'executive', {
      loyalty: 60,
      efficiency: 70,
      positions: [
        {
          id: 'minister',
          name: 'Minister',
          institutionId: 'msw',
          rank: 10,
          powers: [{ type: 'arrest' }]
        }
      ]
    })

    expect(inst.id).toBe('msw')
    expect(inst.type).toBe('executive')
    expect(inst.positions.length).toBe(1)
  })

  test('assigns and removes agents from positions', () => {
    const inst = Institution.create('test', 'Test', 'executive', {
      positions: [
        { id: 'pos1', name: 'Position 1', institutionId: 'test', rank: 5, powers: [] }
      ]
    })

    const success = inst.assignPosition('pos1', 'agent_1')
    expect(success).toBe(true)
    expect(inst.getPosition('pos1')?.occupantId).toBe('agent_1')
    expect(inst.hasMember('agent_1')).toBe(true)

    const removed = inst.removeFromPosition('pos1')
    expect(removed).toBe('agent_1')
    expect(inst.getPosition('pos1')?.occupantId).toBeUndefined()
  })
})

describe('GameState', () => {
  test('creates new game state', () => {
    const state = GameState.createNew({
      gameId: 'test_game',
      gameName: 'Test Game'
    })

    expect(state.meta.gameId).toBe('test_game')
    expect(state.turn).toBe(0)
    expect(state.getAllAgents()).toHaveLength(0)
  })

  test('adds and retrieves entities', () => {
    const state = GameState.createNew({ gameId: 'test', gameName: 'Test' })

    const agent = Agent.create('agent_1', 'Agent One', 'politician')
    state.addAgent(agent)

    expect(state.getAgent('agent_1')).toBe(agent)
    expect(state.getAllAgents()).toHaveLength(1)
  })

  test('serializes and deserializes', () => {
    const state = GameState.createNew({ gameId: 'test', gameName: 'Test' })
    state.addAgent(Agent.create('a1', 'Agent', 'politician'))
    state.indicatorEngine.register(Indicator.create('budget', 'Budget', 50))

    const json = state.toJSON()
    const restored = GameState.fromJSON(json)

    expect(restored.meta.gameId).toBe('test')
    expect(restored.getAllAgents()).toHaveLength(1)
    expect(restored.indicatorEngine.getValue('budget')).toBe(50)
  })
})

describe('GameEngine', () => {
  test('creates game and runs turns', () => {
    const engine = GameEngine.createGame({
      gameId: 'test',
      gameName: 'Test Game'
    })

    const state = engine.getState()
    state.addAgent(Agent.create('a1', 'Agent One', 'politician', { loyalty: 80, competence: 70 }))
    state.indicatorEngine.register(Indicator.create('support', 'Support', 60))

    engine.issueOrder('a1', 'report', { topic: 'test' })

    const result = engine.tick()

    expect(result.turn).toBe(0)
    expect(engine.getTurn()).toBe(1)
    expect(result.orderResults.length).toBeGreaterThan(0)
  })

  test('saves and loads game', () => {
    const engine = GameEngine.createGame({
      gameId: 'save_test',
      gameName: 'Save Test'
    })

    engine.getState().addAgent(Agent.create('a1', 'Agent', 'politician'))
    engine.tick()
    engine.tick()

    const saveData = engine.save()

    const newEngine = GameEngine.createGame({ gameId: 'new', gameName: 'New' })
    newEngine.load(saveData)

    expect(newEngine.getState().meta.gameId).toBe('save_test')
    expect(newEngine.getTurn()).toBe(2)
    expect(newEngine.getState().getAllAgents()).toHaveLength(1)
  })

  test('evaluates conditions correctly', () => {
    const engine = GameEngine.createGame({ gameId: 'cond', gameName: 'Conditions' })
    const state = engine.getState()

    state.indicatorEngine.register(Indicator.create('support', 'Support', 60))
    state.addAgent(Agent.create('a1', 'Agent', 'politician', { loyalty: 80 }))

    const result1 = engine.evaluateConditions([
      { indicator: 'support', op: '>', value: 50 }
    ])
    expect(result1).toBe(true)

    const result2 = engine.evaluateConditions([
      { indicator: 'support', op: '<', value: 50 }
    ])
    expect(result2).toBe(false)

    const result3 = engine.evaluateConditions([
      { agent: 'a1', attribute: 'loyalty', op: '>=', value: 80 }
    ])
    expect(result3).toBe(true)
  })
})

describe('Faction', () => {
  test('creates faction correctly', () => {
    const faction = new Faction({
      id: 'opposition',
      name: 'Opposition',
      ideology: { economic: -30, social: 20, authority: -50 },
      support: 25,
      resources: 100,
      strategy: 'competitive'
    })

    expect(faction.id).toBe('opposition')
    expect(faction.support).toBe(25)
    expect(faction.ideology.authority).toBe(-50)
  })

  test('manages members', () => {
    const faction = new Faction({
      id: 'test',
      name: 'Test',
      ideology: { economic: 0, social: 0, authority: 0 }
    })

    faction.addMember('agent_1')
    expect(faction.hasMember('agent_1')).toBe(true)

    faction.removeMember('agent_1')
    expect(faction.hasMember('agent_1')).toBe(false)
  })
})
