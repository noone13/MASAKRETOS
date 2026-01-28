/**
 * PolSim Engine - Game Engine
 * Główna pętla gry i koordynacja systemów
 */

import { GameState, type LogEntry } from './GameState'
import { Agent } from './Agent'
import { Order, OrderResolver, type OrderContext, type OrderResolution } from './Order'
import { Indicator, type IndicatorUpdateResult } from './Indicator'
import type { Effect, Condition, ConditionGroup } from './types'

/**
 * Wynik tury gry
 */
export interface TurnResult {
  turn: number
  orderResults: OrderResolution[]
  indicatorChanges: IndicatorUpdateResult
  triggeredEvents: string[]
  logs: LogEntry[]
  gameOver: boolean
  gameOverReason?: string
}

/**
 * Warunek końca gry
 */
export interface EndCondition {
  id: string
  name: string
  conditions: (Condition | ConditionGroup)[]
  isVictory: boolean
  message: string
}

/**
 * Konfiguracja silnika
 */
export interface EngineConfig {
  autoProcessOrders: boolean
  maxTurns: number
  endConditions: EndCondition[]
}

/**
 * Główny silnik gry
 */
export class GameEngine {
  private state: GameState
  private orderResolver: OrderResolver
  private config: EngineConfig
  private eventListeners: Map<string, ((data: unknown) => void)[]> = new Map()

  constructor(state: GameState, config?: Partial<EngineConfig>) {
    this.state = state
    this.orderResolver = new OrderResolver()
    this.config = {
      autoProcessOrders: config?.autoProcessOrders ?? true,
      maxTurns: config?.maxTurns ?? 1000,
      endConditions: config?.endConditions ?? []
    }
  }

  /**
   * Pobiera aktualny stan gry
   */
  getState(): GameState {
    return this.state
  }

  /**
   * Pobiera numer aktualnej tury
   */
  getTurn(): number {
    return this.state.turn
  }

  /**
   * Wydaje rozkaz od gracza
   */
  issueOrder(
    receiverId: string,
    type: Parameters<typeof Order.create>[2],
    params: Record<string, unknown> = {},
    options?: { priority?: number; secret?: boolean }
  ): Order {
    const order = Order.create('player', receiverId, type, params, options)
    this.state.queueOrder(order)
    return order
  }

  /**
   * Wykonuje turę gry
   */
  tick(): TurnResult {
    const turnStart = this.state.turn
    const logs: LogEntry[] = []
    const triggeredEvents: string[] = []

    // 1. Rozstrzygnij rozkazy gracza
    const orderResults = this.processOrders()
    for (const result of orderResults) {
      this.state.addLog(result.message, result.outcome === 'completed' ? 'success' : 'warning')
      logs.push(...this.state.getRecentLogs(1))
    }

    // 2. Zastosuj efekty rozkazów
    for (const result of orderResults) {
      this.applyEffects(result.effects)
    }

    // 3. Przetwórz opóźnione efekty
    this.processPendingEffects()

    // 4. Przelicz wskaźniki
    const indicatorChanges = this.state.indicatorEngine.update()

    // 5. Wykonaj procesy automatyczne
    this.processAutomatic()

    // 6. Sprawdź warunki eventów (placeholder)
    // TODO: EventEngine.checkTriggers()

    // 7. AI fakcji podejmuje decyzje (placeholder)
    // TODO: FactionAI.act()

    // 8. Sprawdź win/lose conditions
    const endCheck = this.checkEndConditions()

    // 9. Zwiększ turę
    this.state.turn++

    // Emit turn complete event
    this.emit('turnComplete', {
      turn: this.state.turn,
      orderResults,
      indicatorChanges
    })

    return {
      turn: turnStart,
      orderResults,
      indicatorChanges,
      triggeredEvents,
      logs,
      gameOver: endCheck.gameOver,
      gameOverReason: endCheck.reason
    }
  }

  /**
   * Przetwarza wszystkie oczekujące rozkazy
   */
  private processOrders(): OrderResolution[] {
    const results: OrderResolution[] = []

    for (const order of this.state.pendingOrders) {
      const receiver = this.state.getAgent(order.receiverId)
      if (!receiver) {
        order.status = 'failed'
        order.result = {
          success: false,
          quality: 0,
          message: `Agent ${order.receiverId} nie istnieje.`
        }
        continue
      }

      const ctx = this.buildOrderContext(order, receiver)
      const result = this.orderResolver.resolve(order, ctx)
      results.push(result)
    }

    // Wyczyść kolejkę rozkazów
    this.state.clearPendingOrders()

    return results
  }

  /**
   * Buduje kontekst dla rozstrzygnięcia rozkazu
   */
  private buildOrderContext(order: Order, receiver: Agent): OrderContext {
    let issuer: Agent | undefined
    if (order.issuerId !== 'player') {
      issuer = this.state.getAgent(order.issuerId)
    }

    // Oblicz wymagane zasoby (uproszczone - bazowane na typie rozkazu)
    const requiredResources = this.calculateRequiredResources(order)

    // Dostępne zasoby (bazowane na budżecie lub innych wskaźnikach)
    const budget = this.state.getIndicatorValue('budget') ?? 50
    const availableResources = budget

    return {
      receiver,
      issuer,
      playerPower: this.state.calculatePlayerPower(),
      availableResources,
      requiredResources
    }
  }

  /**
   * Oblicza wymagane zasoby dla rozkazu
   */
  private calculateRequiredResources(order: Order): number {
    const resourceMap: Record<string, number> = {
      appoint: 10,
      dismiss: 5,
      arrest: 30,
      release: 5,
      pardon: 10,
      investigate: 20,
      prosecute: 25,
      allocate_funds: 50,
      cut_budget: 5,
      nationalize: 80,
      privatize: 40,
      surveil: 15,
      raid: 40,
      suppress: 60,
      censor: 20,
      deploy: 50,
      mobilize: 70,
      stand_down: 10,
      execute_task: 20,
      report: 5,
      bribe: 30,
      threaten: 10,
      recruit: 25
    }

    return resourceMap[order.type] ?? 20
  }

  /**
   * Stosuje listę efektów
   */
  applyEffects(effects: Effect[]): void {
    for (const effect of effects) {
      this.applyEffect(effect)
    }
  }

  /**
   * Stosuje pojedynczy efekt
   */
  private applyEffect(effect: Effect): void {
    switch (effect.type) {
      case 'indicator':
        if (effect.target && effect.change !== undefined) {
          this.state.modifyIndicator(effect.target, effect.change)
        }
        break

      case 'agent_attribute':
        if (effect.target && effect.attribute && effect.change !== undefined) {
          const agent = this.state.getAgent(effect.target)
          if (agent && effect.attribute in agent.attributes) {
            agent.modifyAttribute(
              effect.attribute as keyof typeof agent.attributes,
              effect.change
            )
          }
        }
        break

      case 'agent_remove':
        if (effect.target) {
          this.state.removeAgent(effect.target)
        }
        break

      case 'flag_set':
        if (effect.target) {
          this.state.setFlag(effect.target, true)
        }
        break

      case 'flag_unset':
        if (effect.target) {
          this.state.setFlag(effect.target, false)
        }
        break

      case 'log':
        if (effect.message) {
          this.state.addLog(effect.message)
        }
        break

      case 'trigger_event':
        if (effect.event) {
          // Dodaj do opóźnionych efektów jeśli jest delay
          if (effect.delay && effect.delay > 0) {
            this.state.pendingEffects.push({
              turn: this.state.turn + effect.delay,
              effect: { ...effect, delay: 0 },
              source: 'event_trigger'
            })
          } else {
            // TODO: Wywołaj event natychmiast
            this.emit('eventTriggered', { eventId: effect.event })
          }
        }
        break

      default:
        // Nieznany typ efektu - ignoruj
        break
    }
  }

  /**
   * Przetwarza opóźnione efekty
   */
  private processPendingEffects(): void {
    const currentTurn = this.state.turn
    const remaining: typeof this.state.pendingEffects = []

    for (const pending of this.state.pendingEffects) {
      if (pending.turn <= currentTurn) {
        this.applyEffect(pending.effect)
      } else {
        remaining.push(pending)
      }
    }

    this.state.pendingEffects = remaining
  }

  /**
   * Wykonuje automatyczne procesy (np. degradacja wskaźników)
   */
  private processAutomatic(): void {
    // Automatyczna degradacja korupcji w instytucjach
    for (const inst of this.state.getAllInstitutions()) {
      if (inst.corruption > 0 && inst.efficiency > 50) {
        inst.modifyCorruption(-0.5) // Powolne oczyszczanie
      }
    }

    // Automatyczne leczenie agentów
    for (const agent of this.state.getActiveAgents()) {
      if (agent.health < 100 && agent.health > 0) {
        agent.health = Math.min(100, agent.health + 1)
      }
    }
  }

  /**
   * Sprawdza warunki końca gry
   */
  private checkEndConditions(): { gameOver: boolean; reason?: string } {
    // Sprawdź maksymalną liczbę tur
    if (this.state.turn >= this.config.maxTurns) {
      return {
        gameOver: true,
        reason: 'Osiągnięto maksymalną liczbę tur.'
      }
    }

    // Sprawdź niestandardowe warunki końca
    for (const condition of this.config.endConditions) {
      if (this.evaluateConditions(condition.conditions)) {
        return {
          gameOver: true,
          reason: condition.message
        }
      }
    }

    // Sprawdź krytyczne wskaźniki
    const support = this.state.getIndicatorValue('support')
    if (support !== undefined && support <= 0) {
      return {
        gameOver: true,
        reason: 'Całkowita utrata poparcia społecznego. Zostałeś obalony.'
      }
    }

    const stability = this.state.getIndicatorValue('government_stability')
    if (stability !== undefined && stability <= 0) {
      return {
        gameOver: true,
        reason: 'Rząd upadł z powodu braku stabilności.'
      }
    }

    return { gameOver: false }
  }

  /**
   * Ewaluuje listę warunków
   */
  evaluateConditions(conditions: (Condition | ConditionGroup)[]): boolean {
    return conditions.every(c => this.evaluateCondition(c))
  }

  /**
   * Ewaluuje pojedynczy warunek lub grupę
   */
  private evaluateCondition(condition: Condition | ConditionGroup): boolean {
    // Sprawdź czy to grupa warunków
    if ('AND' in condition || 'OR' in condition || 'NOT' in condition) {
      return this.evaluateConditionGroup(condition as ConditionGroup)
    }

    // Pojedynczy warunek
    const cond = condition as Condition
    let actualValue: number | string | boolean | undefined

    // Pobierz wartość do porównania
    if (cond.indicator) {
      actualValue = this.state.getIndicatorValue(cond.indicator)
    } else if (cond.agent) {
      const agent = cond.agent === 'selected'
        ? undefined // TODO: obsługa wybranego agenta
        : this.state.getAgent(cond.agent)

      if (agent && cond.attribute) {
        if (cond.attribute in agent.attributes) {
          actualValue = agent.attributes[cond.attribute as keyof typeof agent.attributes]
        } else if (cond.attribute === 'health') {
          actualValue = agent.health
        } else if (cond.attribute === 'wealth') {
          actualValue = agent.wealth
        }
      }
    } else if (cond.faction) {
      const faction = this.state.getFaction(cond.faction)
      if (faction && cond.attribute) {
        if (cond.attribute === 'support') {
          actualValue = faction.support
        } else if (cond.attribute === 'resources') {
          actualValue = faction.resources
        }
      }
    } else if (cond.institution) {
      const inst = this.state.getInstitution(cond.institution)
      if (inst && cond.attribute) {
        if (cond.attribute === 'loyalty') {
          actualValue = inst.loyalty
        } else if (cond.attribute === 'efficiency') {
          actualValue = inst.efficiency
        } else if (cond.attribute === 'corruption') {
          actualValue = inst.corruption
        }
      }
    }

    if (actualValue === undefined) return false

    // Porównaj wartości
    return this.compare(actualValue, cond.op, cond.value)
  }

  /**
   * Ewaluuje grupę warunków (AND, OR, NOT)
   */
  private evaluateConditionGroup(group: ConditionGroup): boolean {
    if (group.AND) {
      return group.AND.every(c => this.evaluateCondition(c))
    }

    if (group.OR) {
      return group.OR.some(c => this.evaluateCondition(c))
    }

    if (group.NOT) {
      return !this.evaluateCondition(group.NOT)
    }

    return true
  }

  /**
   * Porównuje dwie wartości
   */
  private compare(
    actual: number | string | boolean,
    op: string,
    expected: number | string | boolean
  ): boolean {
    switch (op) {
      case '>': return actual > expected
      case '<': return actual < expected
      case '>=': return actual >= expected
      case '<=': return actual <= expected
      case '==': return actual === expected
      case '!=': return actual !== expected
      default: return false
    }
  }

  // ========== EVENT SYSTEM ==========

  /**
   * Rejestruje listener na event
   */
  on(event: string, callback: (data: unknown) => void): void {
    const listeners = this.eventListeners.get(event) ?? []
    listeners.push(callback)
    this.eventListeners.set(event, listeners)
  }

  /**
   * Usuwa listener
   */
  off(event: string, callback: (data: unknown) => void): void {
    const listeners = this.eventListeners.get(event) ?? []
    const index = listeners.indexOf(callback)
    if (index >= 0) {
      listeners.splice(index, 1)
    }
  }

  /**
   * Emituje event
   */
  private emit(event: string, data: unknown): void {
    const listeners = this.eventListeners.get(event) ?? []
    for (const listener of listeners) {
      listener(data)
    }
  }

  // ========== SERIALIZATION ==========

  /**
   * Serializuje stan gry do JSON
   */
  save(): string {
    return JSON.stringify(this.state.toJSON(), null, 2)
  }

  /**
   * Wczytuje stan gry z JSON
   */
  load(json: string): void {
    const data = JSON.parse(json)
    this.state = GameState.fromJSON(data)
  }

  /**
   * Tworzy nową grę
   */
  static createGame(config: {
    gameId: string
    gameName: string
    gameVersion?: string
    engineConfig?: Partial<EngineConfig>
  }): GameEngine {
    const state = GameState.createNew({
      gameId: config.gameId,
      gameName: config.gameName,
      gameVersion: config.gameVersion
    })

    return new GameEngine(state, config.engineConfig)
  }
}
