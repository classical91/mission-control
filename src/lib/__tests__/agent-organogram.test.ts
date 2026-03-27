import { describe, expect, it } from 'vitest'
import { classifyAgentLane, deriveAgentTags, getLeadAgent, groupAgentsByLane } from '@/lib/agent-organogram'
import type { Agent } from '@/store'

function makeAgent(overrides: Partial<Agent>): Agent {
  return {
    id: overrides.id ?? 1,
    name: overrides.name ?? 'Agent',
    role: overrides.role ?? 'Generalist',
    status: overrides.status ?? 'idle',
    created_at: overrides.created_at ?? 1,
    updated_at: overrides.updated_at ?? 1,
    ...overrides,
  }
}

describe('agent-organogram', () => {
  it('classifies common role patterns into stable lanes', () => {
    expect(classifyAgentLane(makeAgent({ name: 'Henry', role: 'Chief of Staff' }))).toBe('lead')
    expect(classifyAgentLane(makeAgent({ name: 'Scout', role: 'Trend Analyst' }))).toBe('input')
    expect(classifyAgentLane(makeAgent({ name: 'Pixel', role: 'Thumbnail Designer' }))).toBe('output')
    expect(classifyAgentLane(makeAgent({ name: 'Forge', role: 'Automation Engineer' }))).toBe('operations')
    expect(classifyAgentLane(makeAgent({ name: 'Command', role: 'agent' }))).toBe('lead')
    expect(classifyAgentLane(makeAgent({ name: 'X-Hunter', role: 'agent' }))).toBe('input')
    expect(classifyAgentLane(makeAgent({ name: 'sora', role: 'agent' }))).toBe('output')
  })

  it('prefers a leadership agent for spotlight selection', () => {
    const agents = [
      makeAgent({ id: 1, name: 'Forge', role: 'Automation Engineer', taskStats: { total: 8, assigned: 2, in_progress: 2, quality_review: 0, done: 4, completed: 4 } }),
      makeAgent({ id: 2, name: 'Henry', role: 'Chief of Staff', status: 'busy', taskStats: { total: 4, assigned: 1, in_progress: 1, quality_review: 1, done: 1, completed: 1 } }),
    ]

    expect(getLeadAgent(agents)?.name).toBe('Henry')
  })

  it('derives tags and groups agents by lane', () => {
    const scout = makeAgent({
      id: 3,
      name: 'Scout',
      role: 'Trend Analyst',
      status: 'busy',
      taskStats: { total: 5, assigned: 2, in_progress: 2, quality_review: 0, done: 1, completed: 1 },
    })

    expect(deriveAgentTags(scout)).toContain('Signal')
    expect(deriveAgentTags(scout)).toContain('In motion')
    expect(groupAgentsByLane([scout]).input).toHaveLength(1)
  })
})
