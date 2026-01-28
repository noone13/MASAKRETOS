/**
 * PolSim Engine - Core Types
 * Bazowe typy i interfejsy dla silnika gry
 */

import { z } from 'zod'

// ============================================================================
// AGENT TYPES
// ============================================================================

export const AgentTypeEnum = z.enum([
  'politician',
  'bureaucrat',
  'military',
  'intelligence',
  'judge',
  'businessman',
  'journalist',
  'activist',
  'religious',
  'academic'
])
export type AgentType = z.infer<typeof AgentTypeEnum>

export const AgentAttributesSchema = z.object({
  loyalty: z.number().min(0).max(100),
  competence: z.number().min(0).max(100),
  ambition: z.number().min(0).max(100),
  courage: z.number().min(0).max(100),
  corruptibility: z.number().min(0).max(100)
})
export type AgentAttributes = z.infer<typeof AgentAttributesSchema>

export const SecretTypeEnum = z.enum([
  'corruption',
  'affair',
  'crime',
  'treason',
  'incompetence',
  'addiction',
  'debt',
  'foreign_ties'
])
export type SecretType = z.infer<typeof SecretTypeEnum>

export const SecretSchema = z.object({
  id: z.string(),
  type: SecretTypeEnum,
  severity: z.number().min(1).max(10),
  description: z.string(),
  knownBy: z.array(z.string()) // agent IDs who know this secret
})
export type Secret = z.infer<typeof SecretSchema>

export const RelationTypeEnum = z.enum([
  'ally',
  'rival',
  'mentor',
  'protege',
  'family',
  'lover',
  'enemy',
  'debtor',
  'creditor',
  'blackmailer',
  'informant'
])
export type RelationType = z.infer<typeof RelationTypeEnum>

export const RelationSchema = z.object({
  targetId: z.string(),
  type: RelationTypeEnum,
  strength: z.number().min(-100).max(100)
})
export type Relation = z.infer<typeof RelationSchema>

// ============================================================================
// POSITION & INSTITUTION TYPES
// ============================================================================

export const PowerTypeEnum = z.enum([
  'appoint',
  'dismiss',
  'arrest',
  'pardon',
  'legislate',
  'veto',
  'command_troops',
  'allocate_budget',
  'investigate',
  'censor',
  'declare_emergency'
])
export type PowerType = z.infer<typeof PowerTypeEnum>

export const PowerSchema = z.object({
  type: PowerTypeEnum,
  scope: z.string().optional(), // e.g., "ministry_interior" for limited scope
  conditions: z.array(z.any()).optional()
})
export type Power = z.infer<typeof PowerSchema>

export const PositionSchema = z.object({
  id: z.string(),
  name: z.string(),
  institutionId: z.string(),
  rank: z.number().min(1).max(10),
  powers: z.array(PowerSchema),
  salary: z.number().optional(),
  occupantId: z.string().optional()
})
export type Position = z.infer<typeof PositionSchema>

export const InstitutionTypeEnum = z.enum([
  'executive',
  'legislative',
  'judicial',
  'military',
  'intelligence',
  'police',
  'economic',
  'media',
  'education',
  'health',
  'religious'
])
export type InstitutionType = z.infer<typeof InstitutionTypeEnum>

export const HierarchyNodeSchema: z.ZodType<HierarchyNode> = z.lazy(() =>
  z.object({
    positionId: z.string(),
    subordinates: z.array(HierarchyNodeSchema)
  })
)
export interface HierarchyNode {
  positionId: string
  subordinates: HierarchyNode[]
}

// ============================================================================
// ORDER TYPES
// ============================================================================

export const OrderTypeEnum = z.enum([
  // Political
  'appoint',
  'dismiss',
  'arrest',
  'release',
  'pardon',
  'investigate',
  'prosecute',

  // Economic
  'allocate_funds',
  'cut_budget',
  'nationalize',
  'privatize',

  // Security
  'surveil',
  'raid',
  'suppress',
  'censor',

  // Military
  'deploy',
  'mobilize',
  'stand_down',

  // Generic
  'execute_task',
  'report',
  'bribe',
  'threaten',
  'recruit'
])
export type OrderType = z.infer<typeof OrderTypeEnum>

export const OrderStatusEnum = z.enum([
  'pending',
  'accepted',
  'refused',
  'sabotaged',
  'failed',
  'completed',
  'betrayed'
])
export type OrderStatus = z.infer<typeof OrderStatusEnum>

export const OrderResultSchema = z.object({
  success: z.boolean(),
  quality: z.number().min(0).max(100),
  message: z.string(),
  sideEffects: z.array(z.any()).optional(),
  revealed: z.boolean().optional() // whether the action became public
})
export type OrderResult = z.infer<typeof OrderResultSchema>

// ============================================================================
// INDICATOR TYPES
// ============================================================================

export const IndicatorAffectSchema = z.object({
  targetId: z.string(),
  strength: z.number().min(-1).max(1),
  delay: z.number().min(0).default(0),
  condition: z.string().optional()
})
export type IndicatorAffect = z.infer<typeof IndicatorAffectSchema>

// ============================================================================
// CONDITION SYSTEM (UNIVERSAL)
// ============================================================================

export const OperatorEnum = z.enum(['>', '<', '>=', '<=', '==', '!='])
export type Operator = z.infer<typeof OperatorEnum>

export const ConditionSchema = z.object({
  // Target type
  indicator: z.string().optional(),
  agent: z.union([z.string(), z.literal('selected'), z.literal('any')]).optional(),
  faction: z.string().optional(),
  institution: z.string().optional(),

  // Attribute to check (for agent, faction, institution)
  attribute: z.string().optional(),

  // Comparison
  op: OperatorEnum,
  value: z.union([z.number(), z.string(), z.boolean()])
})
export type Condition = z.infer<typeof ConditionSchema>

export const ConditionGroupSchema: z.ZodType<ConditionGroup> = z.lazy(() =>
  z.object({
    AND: z.array(z.union([ConditionSchema, ConditionGroupSchema])).optional(),
    OR: z.array(z.union([ConditionSchema, ConditionGroupSchema])).optional(),
    NOT: z.union([ConditionSchema, ConditionGroupSchema]).optional()
  })
)
export interface ConditionGroup {
  AND?: (Condition | ConditionGroup)[]
  OR?: (Condition | ConditionGroup)[]
  NOT?: Condition | ConditionGroup
}

// ============================================================================
// EFFECT TYPES
// ============================================================================

export const EffectTypeEnum = z.enum([
  'indicator',
  'agent_attribute',
  'agent_remove',
  'agent_add',
  'relation_change',
  'position_change',
  'institution_change',
  'faction_change',
  'trigger_event',
  'log',
  'flag_set',
  'flag_unset'
])
export type EffectType = z.infer<typeof EffectTypeEnum>

export const EffectSchema = z.object({
  type: EffectTypeEnum,
  target: z.string().optional(),
  attribute: z.string().optional(),
  change: z.number().optional(),
  value: z.union([z.number(), z.string(), z.boolean()]).optional(),
  filter: z.any().optional(),
  message: z.string().optional(),
  event: z.string().optional(),
  probability: z.number().optional(),
  delay: z.number().optional()
})
export type Effect = z.infer<typeof EffectSchema>

// ============================================================================
// EVENT TYPES
// ============================================================================

export const EventTriggerSchema = z.object({
  conditions: z.array(z.union([ConditionSchema, ConditionGroupSchema])),
  probability: z.number().min(0).max(1).default(1),
  cooldown: z.number().min(0).default(0),
  once: z.boolean().default(false),
  priority: z.number().default(0)
})
export type EventTrigger = z.infer<typeof EventTriggerSchema>

export const EventOptionSchema = z.object({
  id: z.string(),
  text: z.string(),
  tooltip: z.string().optional(),
  conditions: z.array(z.union([ConditionSchema, ConditionGroupSchema])).optional(),
  effects: z.array(EffectSchema),
  chainEvents: z.array(z.object({
    eventId: z.string(),
    probability: z.number().min(0).max(1).default(1),
    delay: z.number().min(0).default(0),
    conditions: z.array(z.union([ConditionSchema, ConditionGroupSchema])).optional()
  })).optional()
})
export type EventOption = z.infer<typeof EventOptionSchema>

// ============================================================================
// FACTION TYPES
// ============================================================================

export const IdeologySchema = z.object({
  economic: z.number().min(-100).max(100), // -100 communist, +100 free market
  social: z.number().min(-100).max(100),   // -100 traditionalist, +100 progressive
  authority: z.number().min(-100).max(100) // -100 libertarian, +100 authoritarian
})
export type Ideology = z.infer<typeof IdeologySchema>

export const GoalTypeEnum = z.enum([
  'gain_power',
  'protect_interests',
  'ideology',
  'revenge',
  'wealth',
  'reform',
  'stability',
  'independence'
])
export type GoalType = z.infer<typeof GoalTypeEnum>

export const GoalSchema = z.object({
  type: GoalTypeEnum,
  priority: z.number().min(1).max(10),
  target: z.string().optional(),
  threshold: z.number().optional()
})
export type Goal = z.infer<typeof GoalSchema>

export const FactionStrategyEnum = z.enum([
  'cooperative',
  'competitive',
  'aggressive',
  'passive',
  'opportunistic',
  'revolutionary'
])
export type FactionStrategy = z.infer<typeof FactionStrategyEnum>

// ============================================================================
// GAME STATE FLAGS
// ============================================================================

export const GameFlagsSchema = z.record(z.string(), z.boolean())
export type GameFlags = z.infer<typeof GameFlagsSchema>

// ============================================================================
// PENDING EFFECT (for delayed effects)
// ============================================================================

export const PendingEffectSchema = z.object({
  turn: z.number(),
  effect: EffectSchema,
  source: z.string()
})
export type PendingEffect = z.infer<typeof PendingEffectSchema>
