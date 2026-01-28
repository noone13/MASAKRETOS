/**
 * PolSim Engine - GameState
 * Przechowuje cały stan gry
 */

import { z } from 'zod'
import { Agent, AgentSchema, type AgentData } from './Agent'
import { Order, OrderSchema, type OrderData } from './Order'
import { Indicator, IndicatorEngine, type IndicatorData, type IndicatorEngineState } from './Indicator'
import { Institution, InstitutionSchema, type InstitutionData } from './Institution'
import type { GameFlags, PendingEffect } from './types'
import { GameFlagsSchema, PendingEffectSchema } from './types'

// ============================================================================
// FACTION
// ============================================================================

export const FactionSchema = z.object({
  id: z.string(),
  name: z.string(),
  ideology: z.object({
    economic: z.number().min(-100).max(100),
    social: z.number().min(-100).max(100),
    authority: z.number().min(-100).max(100)
  }),
  support: z.number().min(0).max(100).default(0),
  resources: z.number().min(0).default(0),
  memberIds: z.array(z.string()).default([]),
  goals: z.array(z.object({
    type: z.string(),
    priority: z.number(),
    target: z.string().optional(),
    threshold: z.number().optional()
  })).default([]),
  strategy: z.enum([
    'cooperative',
    'competitive',
    'aggressive',
    'passive',
    'opportunistic',
    'revolutionary'
  ]).default('passive'),
  isPlayer: z.boolean().default(false)
})

export type FactionData = z.infer<typeof FactionSchema>

export class Faction {
  readonly id: string
  name: string
  ideology: { economic: number; social: number; authority: number }
  support: number
  resources: number
  memberIds: string[]
  goals: Array<{
    type: string
    priority: number
    target?: string
    threshold?: number
  }>
  strategy: 'cooperative' | 'competitive' | 'aggressive' | 'passive' | 'opportunistic' | 'revolutionary'
  isPlayer: boolean

  constructor(data: FactionData) {
    const validated = FactionSchema.parse(data)

    this.id = validated.id
    this.name = validated.name
    this.ideology = { ...validated.ideology }
    this.support = validated.support
    this.resources = validated.resources
    this.memberIds = [...validated.memberIds]
    this.goals = validated.goals.map(g => ({ ...g }))
    this.strategy = validated.strategy
    this.isPlayer = validated.isPlayer
  }

  hasMember(agentId: string): boolean {
    return this.memberIds.includes(agentId)
  }

  addMember(agentId: string): void {
    if (!this.memberIds.includes(agentId)) {
      this.memberIds.push(agentId)
    }
  }

  removeMember(agentId: string): void {
    this.memberIds = this.memberIds.filter(id => id !== agentId)
  }

  modifySupport(delta: number): void {
    this.support = Math.max(0, Math.min(100, this.support + delta))
  }

  modifyResources(delta: number): void {
    this.resources = Math.max(0, this.resources + delta)
  }

  toJSON(): FactionData {
    return {
      id: this.id,
      name: this.name,
      ideology: { ...this.ideology },
      support: this.support,
      resources: this.resources,
      memberIds: [...this.memberIds],
      goals: this.goals.map(g => ({ ...g })),
      strategy: this.strategy,
      isPlayer: this.isPlayer
    }
  }

  static fromJSON(data: unknown): Faction {
    return new Faction(FactionSchema.parse(data))
  }
}

// ============================================================================
// LOG ENTRY
// ============================================================================

export interface LogEntry {
  turn: number
  message: string
  type: 'info' | 'warning' | 'critical' | 'success' | 'event'
  timestamp: number
}

// ============================================================================
// GAME STATE
// ============================================================================

export interface GameStateData {
  meta: {
    gameId: string
    gameName: string
    gameVersion: string
    engineVersion: string
  }
  turn: number
  agents: AgentData[]
  institutions: InstitutionData[]
  factions: FactionData[]
  indicators: IndicatorEngineState
  pendingOrders: OrderData[]
  pendingEffects: PendingEffect[]
  flags: GameFlags
  log: LogEntry[]
  unlockedNodes: string[]
}

export class GameState {
  meta: {
    gameId: string
    gameName: string
    gameVersion: string
    engineVersion: string
  }

  turn: number

  // Entities
  private agents: Map<string, Agent> = new Map()
  private institutions: Map<string, Institution> = new Map()
  private factions: Map<string, Faction> = new Map()

  // Systems
  indicatorEngine: IndicatorEngine

  // Queues
  pendingOrders: Order[] = []
  pendingEffects: PendingEffect[] = []

  // State
  flags: GameFlags = {}
  log: LogEntry[] = []
  unlockedNodes: string[] = []

  constructor(data?: Partial<GameStateData>) {
    this.meta = data?.meta ?? {
      gameId: 'default',
      gameName: 'Untitled Game',
      gameVersion: '0.1.0',
      engineVersion: '0.1.0'
    }

    this.turn = data?.turn ?? 0
    this.indicatorEngine = new IndicatorEngine()

    if (data?.agents) {
      for (const agentData of data.agents) {
        this.addAgent(new Agent(agentData))
      }
    }

    if (data?.institutions) {
      for (const instData of data.institutions) {
        this.addInstitution(new Institution(instData))
      }
    }

    if (data?.factions) {
      for (const factionData of data.factions) {
        this.addFaction(new Faction(factionData))
      }
    }

    if (data?.indicators) {
      this.indicatorEngine = IndicatorEngine.fromJSON(data.indicators)
    }

    if (data?.pendingOrders) {
      this.pendingOrders = data.pendingOrders.map(o => new Order(o))
    }

    if (data?.pendingEffects) {
      this.pendingEffects = [...data.pendingEffects]
    }

    if (data?.flags) {
      this.flags = { ...data.flags }
    }

    if (data?.log) {
      this.log = [...data.log]
    }

    if (data?.unlockedNodes) {
      this.unlockedNodes = [...data.unlockedNodes]
    }
  }

  // ========== AGENTS ==========

  addAgent(agent: Agent): void {
    this.agents.set(agent.id, agent)
  }

  getAgent(id: string): Agent | undefined {
    return this.agents.get(id)
  }

  getAllAgents(): Agent[] {
    return Array.from(this.agents.values())
  }

  getActiveAgents(): Agent[] {
    return this.getAllAgents().filter(a => a.isActive())
  }

  removeAgent(id: string): boolean {
    return this.agents.delete(id)
  }

  // ========== INSTITUTIONS ==========

  addInstitution(institution: Institution): void {
    this.institutions.set(institution.id, institution)
  }

  getInstitution(id: string): Institution | undefined {
    return this.institutions.get(id)
  }

  getAllInstitutions(): Institution[] {
    return Array.from(this.institutions.values())
  }

  // ========== FACTIONS ==========

  addFaction(faction: Faction): void {
    this.factions.set(faction.id, faction)
  }

  getFaction(id: string): Faction | undefined {
    return this.factions.get(id)
  }

  getAllFactions(): Faction[] {
    return Array.from(this.factions.values())
  }

  getPlayerFaction(): Faction | undefined {
    return this.getAllFactions().find(f => f.isPlayer)
  }

  // ========== ORDERS ==========

  queueOrder(order: Order): void {
    order.turn = this.turn
    this.pendingOrders.push(order)
  }

  clearPendingOrders(): void {
    this.pendingOrders = []
  }

  // ========== INDICATORS ==========

  getIndicator(id: string): Indicator | undefined {
    return this.indicatorEngine.get(id)
  }

  getIndicatorValue(id: string): number | undefined {
    return this.indicatorEngine.getValue(id)
  }

  modifyIndicator(id: string, delta: number): void {
    this.indicatorEngine.modify(id, delta)
  }

  // ========== FLAGS ==========

  setFlag(key: string, value: boolean): void {
    this.flags[key] = value
  }

  getFlag(key: string): boolean {
    return this.flags[key] ?? false
  }

  // ========== LOG ==========

  addLog(message: string, type: LogEntry['type'] = 'info'): void {
    this.log.push({
      turn: this.turn,
      message,
      type,
      timestamp: Date.now()
    })
  }

  getRecentLogs(count: number = 10): LogEntry[] {
    return this.log.slice(-count)
  }

  // ========== PLAYER POWER ==========

  /**
   * Oblicza siłę gracza bazując na kontrolowanych instytucjach i wskaźnikach
   */
  calculatePlayerPower(): number {
    let power = 50 // bazowa wartość

    // Dodaj wskaźnik poparcia jeśli istnieje
    const support = this.getIndicatorValue('support')
    if (support !== undefined) {
      power += (support - 50) * 0.3
    }

    // Dodaj stabilność rządu
    const stability = this.getIndicatorValue('government_stability')
    if (stability !== undefined) {
      power += (stability - 50) * 0.2
    }

    // Dodaj lojalność kluczowych instytucji
    const keyInstitutions = ['military', 'police', 'intelligence']
    for (const instType of keyInstitutions) {
      const inst = this.getAllInstitutions().find(i => i.type === instType)
      if (inst) {
        power += (inst.loyalty - 50) * 0.1
      }
    }

    return Math.max(0, Math.min(100, power))
  }

  // ========== SERIALIZATION ==========

  toJSON(): GameStateData {
    return {
      meta: { ...this.meta },
      turn: this.turn,
      agents: this.getAllAgents().map(a => a.toJSON()),
      institutions: this.getAllInstitutions().map(i => i.toJSON()),
      factions: this.getAllFactions().map(f => f.toJSON()),
      indicators: this.indicatorEngine.toJSON(),
      pendingOrders: this.pendingOrders.map(o => o.toJSON()),
      pendingEffects: this.pendingEffects,
      flags: { ...this.flags },
      log: [...this.log],
      unlockedNodes: [...this.unlockedNodes]
    }
  }

  static fromJSON(data: GameStateData): GameState {
    return new GameState(data)
  }

  /**
   * Tworzy nowy stan gry z minimalną konfiguracją
   */
  static createNew(config: {
    gameId: string
    gameName: string
    gameVersion?: string
  }): GameState {
    return new GameState({
      meta: {
        gameId: config.gameId,
        gameName: config.gameName,
        gameVersion: config.gameVersion ?? '1.0.0',
        engineVersion: '0.1.0'
      },
      turn: 0,
      agents: [],
      institutions: [],
      factions: [],
      indicators: {
        indicators: [],
        delayedChanges: [],
        history: {}
      },
      pendingOrders: [],
      pendingEffects: [],
      flags: {},
      log: [],
      unlockedNodes: []
    })
  }
}
