/**
 * PolSim Engine - Agent
 * Reprezentuje jednostkę w grze (polityk, urzędnik, wojskowy, etc.)
 */

import { z } from 'zod'
import type {
  AgentType,
  AgentAttributes,
  Secret,
  Relation,
  Position,
  RelationType
} from './types'
import {
  AgentTypeEnum,
  AgentAttributesSchema,
  SecretSchema,
  RelationSchema
} from './types'

export const AgentSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: AgentTypeEnum,
  attributes: AgentAttributesSchema,
  position: z.string().optional(),
  wealth: z.number().min(0).default(0),
  health: z.number().min(0).max(100).default(100),
  secrets: z.array(SecretSchema).default([]),
  relations: z.array(RelationSchema).default([]),
  alive: z.boolean().default(true),
  imprisoned: z.boolean().default(false),
  exiled: z.boolean().default(false)
})

export type AgentData = z.infer<typeof AgentSchema>

/**
 * Generuje losowe atrybuty agenta z opcjonalnymi modyfikatorami
 */
export function generateRandomAttributes(
  modifiers: Partial<AgentAttributes> = {}
): AgentAttributes {
  const randomValue = () => Math.floor(Math.random() * 60) + 20 // 20-80 range

  return {
    loyalty: modifiers.loyalty ?? randomValue(),
    competence: modifiers.competence ?? randomValue(),
    ambition: modifiers.ambition ?? randomValue(),
    courage: modifiers.courage ?? randomValue(),
    corruptibility: modifiers.corruptibility ?? randomValue()
  }
}

export class Agent {
  readonly id: string
  name: string
  type: AgentType
  attributes: AgentAttributes
  position?: string // position ID
  wealth: number
  health: number
  secrets: Secret[]
  relations: Relation[]
  alive: boolean
  imprisoned: boolean
  exiled: boolean

  constructor(data: AgentData) {
    const validated = AgentSchema.parse(data)

    this.id = validated.id
    this.name = validated.name
    this.type = validated.type
    this.attributes = { ...validated.attributes }
    this.position = validated.position
    this.wealth = validated.wealth
    this.health = validated.health
    this.secrets = [...validated.secrets]
    this.relations = [...validated.relations]
    this.alive = validated.alive
    this.imprisoned = validated.imprisoned
    this.exiled = validated.exiled
  }

  /**
   * Sprawdza czy agent jest aktywny (żywy, nie uwięziony, nie na wygnaniu)
   */
  isActive(): boolean {
    return this.alive && !this.imprisoned && !this.exiled
  }

  /**
   * Oblicza strach agenta wobec gracza (bazując na władzy gracza i sytuacji)
   * @param playerPower - siła gracza (0-100)
   */
  calculateFear(playerPower: number): number {
    const baseFear = playerPower * 0.5
    const courageModifier = (100 - this.attributes.courage) * 0.3
    const ambitionModifier = this.attributes.ambition * -0.1

    return Math.max(0, Math.min(100, baseFear + courageModifier + ambitionModifier))
  }

  /**
   * Sprawdza czy agent ma relację z danym agentem
   */
  hasRelationWith(agentId: string): boolean {
    return this.relations.some(r => r.targetId === agentId)
  }

  /**
   * Pobiera relację z danym agentem
   */
  getRelation(agentId: string): Relation | undefined {
    return this.relations.find(r => r.targetId === agentId)
  }

  /**
   * Dodaje lub aktualizuje relację
   */
  setRelation(targetId: string, type: RelationType, strength: number): void {
    const existing = this.relations.find(r => r.targetId === targetId)
    if (existing) {
      existing.type = type
      existing.strength = Math.max(-100, Math.min(100, strength))
    } else {
      this.relations.push({
        targetId,
        type,
        strength: Math.max(-100, Math.min(100, strength))
      })
    }
  }

  /**
   * Modyfikuje atrybut agenta
   */
  modifyAttribute(attr: keyof AgentAttributes, delta: number): void {
    const newValue = this.attributes[attr] + delta
    this.attributes[attr] = Math.max(0, Math.min(100, newValue))
  }

  /**
   * Sprawdza czy agent zna sekret
   */
  knowsSecret(secretId: string): boolean {
    return this.secrets.some(s => s.id === secretId)
  }

  /**
   * Dodaje sekret do agenta
   */
  addSecret(secret: Secret): void {
    if (!this.secrets.some(s => s.id === secret.id)) {
      this.secrets.push(secret)
    }
  }

  /**
   * Sprawdza czy agent ma wrogów wśród swoich relacji
   */
  hasEnemies(): boolean {
    return this.relations.some(
      r => r.type === 'enemy' || r.type === 'rival' || r.strength < -50
    )
  }

  /**
   * Pobiera listę wrogów agenta
   */
  getEnemies(): Relation[] {
    return this.relations.filter(
      r => r.type === 'enemy' || r.type === 'rival' || r.strength < -50
    )
  }

  /**
   * Pobiera listę sojuszników agenta
   */
  getAllies(): Relation[] {
    return this.relations.filter(
      r => r.type === 'ally' || r.type === 'mentor' || r.type === 'protege' || r.strength > 50
    )
  }

  /**
   * Klonuje agenta (do save/load lub symulacji)
   */
  clone(): Agent {
    return new Agent({
      id: this.id,
      name: this.name,
      type: this.type,
      attributes: { ...this.attributes },
      position: this.position,
      wealth: this.wealth,
      health: this.health,
      secrets: this.secrets.map(s => ({ ...s, knownBy: [...s.knownBy] })),
      relations: this.relations.map(r => ({ ...r })),
      alive: this.alive,
      imprisoned: this.imprisoned,
      exiled: this.exiled
    })
  }

  /**
   * Serializuje agenta do obiektu
   */
  toJSON(): AgentData {
    return {
      id: this.id,
      name: this.name,
      type: this.type,
      attributes: { ...this.attributes },
      position: this.position,
      wealth: this.wealth,
      health: this.health,
      secrets: this.secrets,
      relations: this.relations,
      alive: this.alive,
      imprisoned: this.imprisoned,
      exiled: this.exiled
    }
  }

  /**
   * Tworzy agenta z danych JSON
   */
  static fromJSON(data: unknown): Agent {
    return new Agent(AgentSchema.parse(data))
  }

  /**
   * Tworzy nowego agenta z domyślnymi wartościami
   */
  static create(
    id: string,
    name: string,
    type: AgentType,
    attributes?: Partial<AgentAttributes>
  ): Agent {
    return new Agent({
      id,
      name,
      type,
      attributes: generateRandomAttributes(attributes),
      wealth: 0,
      health: 100,
      secrets: [],
      relations: [],
      alive: true,
      imprisoned: false,
      exiled: false
    })
  }
}
