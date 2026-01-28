/**
 * PolSim Engine - Institution
 * Reprezentuje instytucję w grze (ministerstwo, sąd, armia, etc.)
 */

import { z } from 'zod'
import type { InstitutionType, Position, HierarchyNode, Power } from './types'
import {
  InstitutionTypeEnum,
  PositionSchema,
  HierarchyNodeSchema,
  PowerSchema
} from './types'

export const InstitutionSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: InstitutionTypeEnum,
  positions: z.array(PositionSchema).default([]),
  hierarchy: z.array(HierarchyNodeSchema).default([]),
  loyalty: z.number().min(0).max(100).default(50),
  efficiency: z.number().min(0).max(100).default(50),
  corruption: z.number().min(0).max(100).default(0),
  budget: z.number().min(0).default(0),
  memberIds: z.array(z.string()).default([])
})

export type InstitutionData = z.infer<typeof InstitutionSchema>

export class Institution {
  readonly id: string
  name: string
  type: InstitutionType
  positions: Position[]
  hierarchy: HierarchyNode[]
  loyalty: number
  efficiency: number
  corruption: number
  budget: number
  memberIds: string[]

  constructor(data: InstitutionData) {
    const validated = InstitutionSchema.parse(data)

    this.id = validated.id
    this.name = validated.name
    this.type = validated.type
    this.positions = [...validated.positions]
    this.hierarchy = [...validated.hierarchy]
    this.loyalty = validated.loyalty
    this.efficiency = validated.efficiency
    this.corruption = validated.corruption
    this.budget = validated.budget
    this.memberIds = [...validated.memberIds]
  }

  /**
   * Pobiera pozycję po ID
   */
  getPosition(positionId: string): Position | undefined {
    return this.positions.find(p => p.id === positionId)
  }

  /**
   * Pobiera wszystkie obsadzone pozycje
   */
  getOccupiedPositions(): Position[] {
    return this.positions.filter(p => p.occupantId !== undefined)
  }

  /**
   * Pobiera wszystkie wolne pozycje
   */
  getVacantPositions(): Position[] {
    return this.positions.filter(p => p.occupantId === undefined)
  }

  /**
   * Obsadza pozycję agentem
   */
  assignPosition(positionId: string, agentId: string): boolean {
    const position = this.getPosition(positionId)
    if (!position) return false

    position.occupantId = agentId
    if (!this.memberIds.includes(agentId)) {
      this.memberIds.push(agentId)
    }
    return true
  }

  /**
   * Usuwa agenta z pozycji
   */
  removeFromPosition(positionId: string): string | undefined {
    const position = this.getPosition(positionId)
    if (!position || !position.occupantId) return undefined

    const agentId = position.occupantId
    position.occupantId = undefined

    // Usuń z członków jeśli nie ma innych pozycji
    const hasOtherPositions = this.positions.some(
      p => p.occupantId === agentId && p.id !== positionId
    )
    if (!hasOtherPositions) {
      this.memberIds = this.memberIds.filter(id => id !== agentId)
    }

    return agentId
  }

  /**
   * Pobiera pozycję agenta w instytucji
   */
  getAgentPosition(agentId: string): Position | undefined {
    return this.positions.find(p => p.occupantId === agentId)
  }

  /**
   * Sprawdza czy agent jest członkiem instytucji
   */
  hasMember(agentId: string): boolean {
    return this.memberIds.includes(agentId)
  }

  /**
   * Pobiera najwyższą pozycję w hierarchii
   */
  getTopPosition(): Position | undefined {
    if (this.hierarchy.length === 0) return undefined
    const topNodeId = this.hierarchy[0].positionId
    return this.getPosition(topNodeId)
  }

  /**
   * Pobiera podwładnych pozycji
   */
  getSubordinates(positionId: string): Position[] {
    const findNode = (nodes: HierarchyNode[]): HierarchyNode | undefined => {
      for (const node of nodes) {
        if (node.positionId === positionId) return node
        const found = findNode(node.subordinates)
        if (found) return found
      }
      return undefined
    }

    const node = findNode(this.hierarchy)
    if (!node) return []

    return node.subordinates
      .map(sub => this.getPosition(sub.positionId))
      .filter((p): p is Position => p !== undefined)
  }

  /**
   * Pobiera przełożonego pozycji
   */
  getSuperior(positionId: string): Position | undefined {
    const findSuperior = (
      nodes: HierarchyNode[],
      parent?: HierarchyNode
    ): HierarchyNode | undefined => {
      for (const node of nodes) {
        if (node.positionId === positionId) return parent
        const found = findSuperior(node.subordinates, node)
        if (found) return found
      }
      return undefined
    }

    const superiorNode = findSuperior(this.hierarchy)
    if (!superiorNode) return undefined

    return this.getPosition(superiorNode.positionId)
  }

  /**
   * Oblicza średnią lojalność instytucji
   * (bazując na lojalności obsadzonych pozycji - wymaga dostępu do agentów)
   */
  calculateAverageLoyalty(getAgentLoyalty: (agentId: string) => number): number {
    const occupiedPositions = this.getOccupiedPositions()
    if (occupiedPositions.length === 0) return this.loyalty

    let totalLoyalty = 0
    let weight = 0

    for (const position of occupiedPositions) {
      if (position.occupantId) {
        const positionWeight = position.rank
        totalLoyalty += getAgentLoyalty(position.occupantId) * positionWeight
        weight += positionWeight
      }
    }

    return weight > 0 ? totalLoyalty / weight : this.loyalty
  }

  /**
   * Modyfikuje lojalność instytucji
   */
  modifyLoyalty(delta: number): void {
    this.loyalty = Math.max(0, Math.min(100, this.loyalty + delta))
  }

  /**
   * Modyfikuje efektywność instytucji
   */
  modifyEfficiency(delta: number): void {
    this.efficiency = Math.max(0, Math.min(100, this.efficiency + delta))
  }

  /**
   * Modyfikuje korupcję instytucji
   */
  modifyCorruption(delta: number): void {
    this.corruption = Math.max(0, Math.min(100, this.corruption + delta))
  }

  /**
   * Modyfikuje budżet instytucji
   */
  modifyBudget(delta: number): void {
    this.budget = Math.max(0, this.budget + delta)
  }

  toJSON(): InstitutionData {
    return {
      id: this.id,
      name: this.name,
      type: this.type,
      positions: this.positions,
      hierarchy: this.hierarchy,
      loyalty: this.loyalty,
      efficiency: this.efficiency,
      corruption: this.corruption,
      budget: this.budget,
      memberIds: this.memberIds
    }
  }

  static fromJSON(data: unknown): Institution {
    return new Institution(InstitutionSchema.parse(data))
  }

  static create(
    id: string,
    name: string,
    type: InstitutionType,
    options: Partial<InstitutionData> = {}
  ): Institution {
    return new Institution({
      id,
      name,
      type,
      positions: options.positions ?? [],
      hierarchy: options.hierarchy ?? [],
      loyalty: options.loyalty ?? 50,
      efficiency: options.efficiency ?? 50,
      corruption: options.corruption ?? 0,
      budget: options.budget ?? 0,
      memberIds: options.memberIds ?? []
    })
  }
}
