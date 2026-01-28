/**
 * PolSim Engine - Core Module
 * Eksportuje wszystkie klasy i typy z rdzenia silnika
 */

// Types
export * from './types'

// Agent
export { Agent, AgentSchema, generateRandomAttributes } from './Agent'
export type { AgentData } from './Agent'

// Order
export { Order, OrderSchema, OrderResolver } from './Order'
export type { OrderData, OrderContext, OrderResolution } from './Order'

// Indicator
export { Indicator, IndicatorSchema, IndicatorEngine } from './Indicator'
export type {
  IndicatorData,
  IndicatorChange,
  IndicatorUpdateResult,
  IndicatorEngineState
} from './Indicator'

// Institution
export { Institution, InstitutionSchema } from './Institution'
export type { InstitutionData } from './Institution'

// GameState
export { GameState, Faction, FactionSchema } from './GameState'
export type { GameStateData, FactionData, LogEntry } from './GameState'

// Engine
export { GameEngine } from './Engine'
export type { TurnResult, EndCondition, EngineConfig } from './Engine'
