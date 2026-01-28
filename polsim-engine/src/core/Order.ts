/**
 * PolSim Engine - Order System
 * System rozkazów i ich rozstrzygania
 */

import { z } from 'zod'
import type { OrderType, OrderStatus, OrderResult, Effect } from './types'
import { OrderTypeEnum, OrderStatusEnum, OrderResultSchema, EffectSchema } from './types'
import { Agent } from './Agent'

export const OrderSchema = z.object({
  id: z.string(),
  issuerId: z.union([z.literal('player'), z.string()]),
  receiverId: z.string(),
  type: OrderTypeEnum,
  params: z.record(z.string(), z.any()).default({}),
  status: OrderStatusEnum.default('pending'),
  result: OrderResultSchema.optional(),
  turn: z.number().optional(),
  priority: z.number().default(0),
  secret: z.boolean().default(false) // czy rozkaz jest tajny
})

export type OrderData = z.infer<typeof OrderSchema>

export class Order {
  readonly id: string
  readonly issuerId: 'player' | string
  readonly receiverId: string
  readonly type: OrderType
  readonly params: Record<string, unknown>
  status: OrderStatus
  result?: OrderResult
  turn?: number
  priority: number
  secret: boolean

  constructor(data: OrderData) {
    const validated = OrderSchema.parse(data)

    this.id = validated.id
    this.issuerId = validated.issuerId
    this.receiverId = validated.receiverId
    this.type = validated.type
    this.params = validated.params
    this.status = validated.status
    this.result = validated.result
    this.turn = validated.turn
    this.priority = validated.priority
    this.secret = validated.secret
  }

  /**
   * Sprawdza czy rozkaz jest od gracza
   */
  isFromPlayer(): boolean {
    return this.issuerId === 'player'
  }

  /**
   * Sprawdza czy rozkaz został rozstrzygnięty
   */
  isResolved(): boolean {
    return this.status !== 'pending'
  }

  /**
   * Sprawdza czy rozkaz zakończył się sukcesem
   */
  isSuccessful(): boolean {
    return this.status === 'completed' && this.result?.success === true
  }

  toJSON(): OrderData {
    return {
      id: this.id,
      issuerId: this.issuerId,
      receiverId: this.receiverId,
      type: this.type,
      params: this.params,
      status: this.status,
      result: this.result,
      turn: this.turn,
      priority: this.priority,
      secret: this.secret
    }
  }

  static fromJSON(data: unknown): Order {
    return new Order(OrderSchema.parse(data))
  }

  static create(
    issuerId: 'player' | string,
    receiverId: string,
    type: OrderType,
    params: Record<string, unknown> = {},
    options: { priority?: number; secret?: boolean } = {}
  ): Order {
    return new Order({
      id: `order_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      issuerId,
      receiverId,
      type,
      params,
      status: 'pending',
      priority: options.priority ?? 0,
      secret: options.secret ?? false
    })
  }
}

/**
 * Wynik rozstrzygnięcia rozkazu
 */
export interface OrderResolution {
  order: Order
  accepted: boolean
  quality: number
  outcome: OrderStatus
  message: string
  effects: Effect[]
  revealed: boolean
}

/**
 * Kontekst potrzebny do rozstrzygnięcia rozkazu
 */
export interface OrderContext {
  receiver: Agent
  issuer?: Agent // undefined jeśli gracz
  playerPower: number // siła/władza gracza 0-100
  availableResources: number // dostępne zasoby 0-100
  requiredResources: number // wymagane zasoby
}

/**
 * Rozstrzyga rozkazy według formuły z dokumentacji
 */
export class OrderResolver {
  /**
   * Losowa wartość z przedziału
   */
  private random(min: number, max: number): number {
    return Math.random() * (max - min) + min
  }

  /**
   * Oblicza szansę na przyjęcie rozkazu
   * accept_chance = loyalty + (fear * 0.5) - (ambition * conflict_with_goals)
   */
  private calculateAcceptChance(ctx: OrderContext, conflictWithGoals: number = 0): number {
    const { receiver, playerPower } = ctx
    const fear = receiver.calculateFear(playerPower)

    const acceptChance =
      receiver.attributes.loyalty +
      fear * 0.5 -
      receiver.attributes.ambition * conflictWithGoals * 0.01

    return Math.max(0, Math.min(100, acceptChance))
  }

  /**
   * Oblicza jakość wykonania rozkazu
   * quality = competence * (resources / required_resources) * random(0.8-1.2)
   */
  private calculateExecutionQuality(ctx: OrderContext): number {
    const { receiver, availableResources, requiredResources } = ctx

    const resourceRatio = requiredResources > 0
      ? Math.min(1, availableResources / requiredResources)
      : 1

    const quality =
      receiver.attributes.competence *
      resourceRatio *
      this.random(0.8, 1.2)

    return Math.max(0, Math.min(100, quality))
  }

  /**
   * Sprawdza czy agent będzie sabotować
   * sabotage: agent udaje wykonanie (loyalty < 30, ambition > 60)
   */
  private checkSabotage(agent: Agent): boolean {
    return agent.attributes.loyalty < 30 && agent.attributes.ambition > 60
  }

  /**
   * Sprawdza czy agent zdradzi
   * betrayal: agent donosi wrogom (loyalty < 20, ma relację z wrogiem)
   */
  private checkBetrayal(agent: Agent): boolean {
    return agent.attributes.loyalty < 20 && agent.hasEnemies()
  }

  /**
   * Określa wynik na podstawie jakości
   * success: quality > 70
   * partial: quality 40-70
   * failure: quality < 40
   */
  private determineOutcome(quality: number): 'completed' | 'failed' {
    if (quality >= 40) {
      return 'completed'
    }
    return 'failed'
  }

  /**
   * Generuje wiadomość o wyniku
   */
  private generateMessage(
    outcome: OrderStatus,
    quality: number,
    agent: Agent,
    orderType: OrderType
  ): string {
    const agentName = agent.name

    switch (outcome) {
      case 'refused':
        return `${agentName} odmówił wykonania rozkazu (${orderType}).`
      case 'sabotaged':
        return `${agentName} pozornie wykonał rozkaz (${orderType}), ale w rzeczywistości go sabotował.`
      case 'betrayed':
        return `${agentName} zdradził i doniósł wrogom o rozkazie (${orderType})!`
      case 'failed':
        return `${agentName} próbował wykonać rozkaz (${orderType}), ale poniósł porażkę. Jakość: ${quality.toFixed(0)}%.`
      case 'completed':
        if (quality >= 70) {
          return `${agentName} wykonał rozkaz (${orderType}) z sukcesem. Jakość: ${quality.toFixed(0)}%.`
        }
        return `${agentName} wykonał rozkaz (${orderType}) częściowo. Jakość: ${quality.toFixed(0)}%.`
      default:
        return `Rozkaz (${orderType}) dla ${agentName} - status: ${outcome}.`
    }
  }

  /**
   * Rozstrzyga pojedynczy rozkaz
   */
  resolve(order: Order, ctx: OrderContext): OrderResolution {
    const { receiver } = ctx

    // Sprawdź czy agent jest aktywny
    if (!receiver.isActive()) {
      return {
        order,
        accepted: false,
        quality: 0,
        outcome: 'failed',
        message: `${receiver.name} nie może wykonać rozkazu (nieaktywny).`,
        effects: [],
        revealed: false
      }
    }

    // Oblicz konflikt z celami (uproszczone - bazowane na typie rozkazu i ambicji)
    const conflictWithGoals = this.calculateConflictWithGoals(order, receiver)

    // 1. Czy agent przyjmie rozkaz?
    const acceptChance = this.calculateAcceptChance(ctx, conflictWithGoals)
    const acceptRoll = Math.random() * 100

    // 2. Sprawdź odmowę
    if (acceptRoll > acceptChance) {
      order.status = 'refused'
      order.result = {
        success: false,
        quality: 0,
        message: this.generateMessage('refused', 0, receiver, order.type)
      }

      return {
        order,
        accepted: false,
        quality: 0,
        outcome: 'refused',
        message: order.result.message,
        effects: this.generateRefusalEffects(order, receiver),
        revealed: !order.secret
      }
    }

    // 3. Sprawdź zdradę
    if (this.checkBetrayal(receiver)) {
      order.status = 'betrayed'
      order.result = {
        success: false,
        quality: 0,
        message: this.generateMessage('betrayed', 0, receiver, order.type),
        revealed: true
      }

      return {
        order,
        accepted: true,
        quality: 0,
        outcome: 'betrayed',
        message: order.result.message,
        effects: this.generateBetrayalEffects(order, receiver),
        revealed: true
      }
    }

    // 4. Sprawdź sabotaż
    if (this.checkSabotage(receiver)) {
      const fakeQuality = this.random(60, 80) // Agent udaje sukces
      order.status = 'sabotaged'
      order.result = {
        success: false,
        quality: fakeQuality,
        message: this.generateMessage('sabotaged', fakeQuality, receiver, order.type)
      }

      return {
        order,
        accepted: true,
        quality: 0, // rzeczywista jakość = 0
        outcome: 'sabotaged',
        message: order.result.message,
        effects: this.generateSabotageEffects(order, receiver),
        revealed: false // sabotaż początkowo niewykryty
      }
    }

    // 5. Wykonanie rozkazu
    const quality = this.calculateExecutionQuality(ctx)
    const outcome = this.determineOutcome(quality)

    order.status = outcome
    order.result = {
      success: outcome === 'completed',
      quality,
      message: this.generateMessage(outcome, quality, receiver, order.type)
    }

    return {
      order,
      accepted: true,
      quality,
      outcome,
      message: order.result.message,
      effects: this.generateExecutionEffects(order, receiver, quality, outcome),
      revealed: !order.secret && this.random(0, 1) > 0.5 // 50% szans na ujawnienie
    }
  }

  /**
   * Oblicza konflikt rozkazu z celami agenta
   */
  private calculateConflictWithGoals(order: Order, agent: Agent): number {
    // Uproszczona wersja - bazowana na typie rozkazu
    const dangerousOrders: OrderType[] = [
      'arrest',
      'suppress',
      'raid',
      'threaten'
    ]

    if (dangerousOrders.includes(order.type)) {
      return agent.attributes.courage < 50 ? 0.5 : 0.2
    }

    // Rozkazy wymagające lojalności
    if (order.type === 'bribe' || order.type === 'censor') {
      return agent.attributes.corruptibility < 50 ? 0.3 : 0
    }

    return 0
  }

  /**
   * Generuje efekty odmowy
   */
  private generateRefusalEffects(order: Order, agent: Agent): Effect[] {
    return [
      {
        type: 'agent_attribute',
        target: agent.id,
        attribute: 'loyalty',
        change: -5
      },
      {
        type: 'log',
        message: `${agent.name} odmówił wykonania rozkazu.`
      }
    ]
  }

  /**
   * Generuje efekty zdrady
   */
  private generateBetrayalEffects(order: Order, agent: Agent): Effect[] {
    const effects: Effect[] = [
      {
        type: 'agent_attribute',
        target: agent.id,
        attribute: 'loyalty',
        change: -30
      },
      {
        type: 'log',
        message: `ZDRADA! ${agent.name} doniósł wrogom o tajnym rozkazie!`
      }
    ]

    // Dodaj efekt na wskaźnik bezpieczeństwa jeśli istnieje
    effects.push({
      type: 'indicator',
      target: 'government_stability',
      change: -5
    })

    return effects
  }

  /**
   * Generuje efekty sabotażu
   */
  private generateSabotageEffects(order: Order, agent: Agent): Effect[] {
    return [
      {
        type: 'log',
        message: `${agent.name} sabotował rozkaz (niewidoczne dla gracza).`
      }
    ]
  }

  /**
   * Generuje efekty wykonania rozkazu
   */
  private generateExecutionEffects(
    order: Order,
    agent: Agent,
    quality: number,
    outcome: OrderStatus
  ): Effect[] {
    const effects: Effect[] = []

    if (outcome === 'completed' && quality >= 70) {
      // Sukces - mały bonus do lojalności
      effects.push({
        type: 'agent_attribute',
        target: agent.id,
        attribute: 'loyalty',
        change: 2
      })
    } else if (outcome === 'failed') {
      // Porażka - mały malus
      effects.push({
        type: 'agent_attribute',
        target: agent.id,
        attribute: 'loyalty',
        change: -2
      })
    }

    effects.push({
      type: 'log',
      message: order.result?.message || `Rozkaz ${order.type} rozstrzygnięty.`
    })

    return effects
  }

  /**
   * Rozstrzyga listę rozkazów
   */
  resolveAll(orders: Order[], getContext: (order: Order) => OrderContext): OrderResolution[] {
    // Sortuj po priorytecie (wyższy = najpierw)
    const sorted = [...orders].sort((a, b) => b.priority - a.priority)

    return sorted.map(order => {
      const ctx = getContext(order)
      return this.resolve(order, ctx)
    })
  }
}
