/**
 * PolSim Engine - Indicator System
 * System wskaźników z wzajemnymi zależnościami
 */

import { z } from 'zod'
import type { IndicatorAffect } from './types'
import { IndicatorAffectSchema } from './types'

export const IndicatorSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  value: z.number(),
  min: z.number().default(0),
  max: z.number().default(100),
  affects: z.array(IndicatorAffectSchema).default([]),
  category: z.string().optional(),
  hidden: z.boolean().default(false), // ukryty przed graczem
  icon: z.string().optional()
})

export type IndicatorData = z.infer<typeof IndicatorSchema>

export class Indicator {
  readonly id: string
  name: string
  description?: string
  value: number
  min: number
  max: number
  affects: IndicatorAffect[]
  category?: string
  hidden: boolean
  icon?: string

  constructor(data: IndicatorData) {
    const validated = IndicatorSchema.parse(data)

    this.id = validated.id
    this.name = validated.name
    this.description = validated.description
    this.value = validated.value
    this.min = validated.min
    this.max = validated.max
    this.affects = [...validated.affects]
    this.category = validated.category
    this.hidden = validated.hidden
    this.icon = validated.icon
  }

  /**
   * Ustawia wartość wskaźnika (z ograniczeniem do min/max)
   */
  setValue(value: number): void {
    this.value = Math.max(this.min, Math.min(this.max, value))
  }

  /**
   * Modyfikuje wartość wskaźnika
   */
  modify(delta: number): void {
    this.setValue(this.value + delta)
  }

  /**
   * Zwraca znormalizowaną wartość (0-1)
   */
  getNormalized(): number {
    return (this.value - this.min) / (this.max - this.min)
  }

  /**
   * Zwraca wartość procentową
   */
  getPercentage(): number {
    return this.getNormalized() * 100
  }

  /**
   * Sprawdza czy wskaźnik jest w stanie krytycznym (< 20% lub > 80%)
   */
  isCritical(): boolean {
    const normalized = this.getNormalized()
    return normalized < 0.2 || normalized > 0.8
  }

  /**
   * Sprawdza czy wskaźnik jest niski (< 30%)
   */
  isLow(): boolean {
    return this.getNormalized() < 0.3
  }

  /**
   * Sprawdza czy wskaźnik jest wysoki (> 70%)
   */
  isHigh(): boolean {
    return this.getNormalized() > 0.7
  }

  toJSON(): IndicatorData {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      value: this.value,
      min: this.min,
      max: this.max,
      affects: this.affects,
      category: this.category,
      hidden: this.hidden,
      icon: this.icon
    }
  }

  static fromJSON(data: unknown): Indicator {
    return new Indicator(IndicatorSchema.parse(data))
  }

  static create(
    id: string,
    name: string,
    initialValue: number,
    options: Partial<IndicatorData> = {}
  ): Indicator {
    return new Indicator({
      id,
      name,
      value: initialValue,
      min: options.min ?? 0,
      max: options.max ?? 100,
      affects: options.affects ?? [],
      category: options.category,
      hidden: options.hidden ?? false,
      description: options.description,
      icon: options.icon
    })
  }
}

/**
 * Opóźniona zmiana wskaźnika
 */
interface DelayedChange {
  targetId: string
  change: number
  turnsRemaining: number
  sourceId: string
}

/**
 * Silnik wskaźników - przelicza zależności co turę
 */
export class IndicatorEngine {
  private indicators: Map<string, Indicator> = new Map()
  private delayedChanges: DelayedChange[] = []
  private history: Map<string, number[]> = new Map()
  private maxHistoryLength = 50

  /**
   * Rejestruje wskaźnik
   */
  register(indicator: Indicator): void {
    this.indicators.set(indicator.id, indicator)
    this.history.set(indicator.id, [indicator.value])
  }

  /**
   * Rejestruje wiele wskaźników
   */
  registerAll(indicators: Indicator[]): void {
    for (const indicator of indicators) {
      this.register(indicator)
    }
  }

  /**
   * Pobiera wskaźnik po ID
   */
  get(id: string): Indicator | undefined {
    return this.indicators.get(id)
  }

  /**
   * Pobiera wartość wskaźnika
   */
  getValue(id: string): number | undefined {
    return this.indicators.get(id)?.value
  }

  /**
   * Pobiera wszystkie wskaźniki
   */
  getAll(): Indicator[] {
    return Array.from(this.indicators.values())
  }

  /**
   * Pobiera wskaźniki z kategorii
   */
  getByCategory(category: string): Indicator[] {
    return this.getAll().filter(i => i.category === category)
  }

  /**
   * Modyfikuje wskaźnik bezpośrednio
   */
  modify(id: string, delta: number): void {
    const indicator = this.indicators.get(id)
    if (indicator) {
      indicator.modify(delta)
    }
  }

  /**
   * Ustawia wartość wskaźnika
   */
  setValue(id: string, value: number): void {
    const indicator = this.indicators.get(id)
    if (indicator) {
      indicator.setValue(value)
    }
  }

  /**
   * Aktualizuje wszystkie wskaźniki (wywoływane co turę)
   */
  update(): IndicatorUpdateResult {
    const changes: IndicatorChange[] = []
    const pendingChanges: Map<string, number> = new Map()

    // 1. Przetwórz opóźnione zmiany
    const activeDelayed: DelayedChange[] = []
    for (const delayed of this.delayedChanges) {
      delayed.turnsRemaining--
      if (delayed.turnsRemaining <= 0) {
        const current = pendingChanges.get(delayed.targetId) ?? 0
        pendingChanges.set(delayed.targetId, current + delayed.change)
      } else {
        activeDelayed.push(delayed)
      }
    }
    this.delayedChanges = activeDelayed

    // 2. Oblicz wpływy między wskaźnikami
    for (const indicator of this.indicators.values()) {
      for (const affect of indicator.affects) {
        const targetIndicator = this.indicators.get(affect.targetId)
        if (!targetIndicator) continue

        // Sprawdź warunek (uproszczone - na razie tylko proste warunki)
        if (affect.condition && !this.evaluateSimpleCondition(affect.condition)) {
          continue
        }

        // Oblicz zmianę: odchylenie od środka * siła wpływu
        const normalizedValue = indicator.getNormalized()
        const deviation = normalizedValue - 0.5 // -0.5 do +0.5
        const change = deviation * affect.strength * 10 // skalowanie

        if (affect.delay > 0) {
          // Dodaj do opóźnionych zmian
          this.delayedChanges.push({
            targetId: affect.targetId,
            change,
            turnsRemaining: affect.delay,
            sourceId: indicator.id
          })
        } else {
          // Dodaj do natychmiastowych zmian
          const current = pendingChanges.get(affect.targetId) ?? 0
          pendingChanges.set(affect.targetId, current + change)
        }
      }
    }

    // 3. Zastosuj zmiany
    for (const [id, change] of pendingChanges) {
      const indicator = this.indicators.get(id)
      if (indicator) {
        const oldValue = indicator.value
        indicator.modify(change)
        changes.push({
          indicatorId: id,
          oldValue,
          newValue: indicator.value,
          change
        })
      }
    }

    // 4. Zapisz historię
    for (const indicator of this.indicators.values()) {
      const history = this.history.get(indicator.id) ?? []
      history.push(indicator.value)
      if (history.length > this.maxHistoryLength) {
        history.shift()
      }
      this.history.set(indicator.id, history)
    }

    return {
      changes,
      criticalIndicators: this.getCriticalIndicators()
    }
  }

  /**
   * Pobiera historię wartości wskaźnika
   */
  getHistory(id: string): number[] {
    return this.history.get(id) ?? []
  }

  /**
   * Pobiera wskaźniki w stanie krytycznym
   */
  getCriticalIndicators(): Indicator[] {
    return this.getAll().filter(i => i.isCritical() && !i.hidden)
  }

  /**
   * Sprawdza prosty warunek (format: "indicator_id > value")
   */
  private evaluateSimpleCondition(condition: string): boolean {
    const match = condition.match(/^(\w+)\s*(>|<|>=|<=|==|!=)\s*(\d+)$/)
    if (!match) return true // Jeśli format nierozpoznany, przepuść

    const [, indicatorId, operator, valueStr] = match
    const indicator = this.indicators.get(indicatorId)
    if (!indicator) return false

    const value = parseFloat(valueStr)

    switch (operator) {
      case '>': return indicator.value > value
      case '<': return indicator.value < value
      case '>=': return indicator.value >= value
      case '<=': return indicator.value <= value
      case '==': return indicator.value === value
      case '!=': return indicator.value !== value
      default: return true
    }
  }

  /**
   * Serializuje stan silnika
   */
  toJSON(): IndicatorEngineState {
    return {
      indicators: this.getAll().map(i => i.toJSON()),
      delayedChanges: this.delayedChanges,
      history: Object.fromEntries(this.history)
    }
  }

  /**
   * Wczytuje stan silnika
   */
  static fromJSON(state: IndicatorEngineState): IndicatorEngine {
    const engine = new IndicatorEngine()

    for (const data of state.indicators) {
      engine.register(Indicator.fromJSON(data))
    }

    engine.delayedChanges = state.delayedChanges
    engine.history = new Map(Object.entries(state.history))

    return engine
  }
}

export interface IndicatorChange {
  indicatorId: string
  oldValue: number
  newValue: number
  change: number
}

export interface IndicatorUpdateResult {
  changes: IndicatorChange[]
  criticalIndicators: Indicator[]
}

export interface IndicatorEngineState {
  indicators: IndicatorData[]
  delayedChanges: DelayedChange[]
  history: Record<string, number[]>
}
