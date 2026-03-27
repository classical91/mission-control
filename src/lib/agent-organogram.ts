import type { Agent } from '@/store'

export type AgentLane = 'lead' | 'input' | 'output' | 'operations'

type AgentLike = Pick<Agent, 'name' | 'role' | 'status' | 'taskStats' | 'last_activity' | 'session_key'>

const laneKeywords: Record<AgentLane, string[]> = {
  lead: ['chief', 'lead', 'manager', 'director', 'coordinator', 'staff', 'founder', 'operator', 'orchestr', 'command', 'coder'],
  input: ['research', 'analyst', 'trend', 'scout', 'monitor', 'intel', 'signal', 'memory', 'listener', 'hunter', 'trader', 'radar', 'webclaw', 'crawler'],
  output: ['writer', 'content', 'design', 'designer', 'social', 'marketing', 'growth', 'brand', 'copy', 'video', 'sora', 'xbot', 'echo', 'pixel', 'quill', 'studio'],
  operations: ['engineer', 'developer', 'build', 'ops', 'qa', 'approval', 'executor', 'automation', 'workflow', 'support', 'guardian', 'nova'],
}

export const AGENT_LANE_META: Record<AgentLane, {
  label: string
  surface: string
  border: string
  glow: string
  chip: string
  accent: string
}> = {
  lead: {
    label: 'Mission lead',
    surface: 'from-slate-950 via-slate-900 to-slate-950',
    border: 'border-blue-500/30',
    glow: 'shadow-[0_0_0_1px_rgba(59,130,246,0.15),0_22px_80px_rgba(37,99,235,0.18)]',
    chip: 'bg-blue-500/12 text-blue-200 border-blue-400/25',
    accent: 'bg-blue-300',
  },
  input: {
    label: 'Input signal',
    surface: 'from-emerald-950/80 via-slate-950 to-slate-950',
    border: 'border-emerald-500/25',
    glow: 'shadow-[0_0_0_1px_rgba(16,185,129,0.12),0_20px_70px_rgba(5,150,105,0.16)]',
    chip: 'bg-emerald-500/12 text-emerald-200 border-emerald-400/25',
    accent: 'bg-emerald-300',
  },
  output: {
    label: 'Output action',
    surface: 'from-fuchsia-950/70 via-slate-950 to-slate-950',
    border: 'border-fuchsia-500/25',
    glow: 'shadow-[0_0_0_1px_rgba(217,70,239,0.12),0_20px_70px_rgba(192,38,211,0.16)]',
    chip: 'bg-fuchsia-500/12 text-fuchsia-200 border-fuchsia-400/25',
    accent: 'bg-fuchsia-300',
  },
  operations: {
    label: 'Operations',
    surface: 'from-cyan-950/70 via-slate-950 to-slate-950',
    border: 'border-cyan-500/25',
    glow: 'shadow-[0_0_0_1px_rgba(34,211,238,0.12),0_20px_70px_rgba(6,182,212,0.16)]',
    chip: 'bg-cyan-500/12 text-cyan-200 border-cyan-400/25',
    accent: 'bg-cyan-300',
  },
}

function sourceText(agent: Pick<Agent, 'name' | 'role'>): string {
  return `${agent.name} ${agent.role}`.toLowerCase()
}

function scoreAgent(agent: AgentLike): number {
  const stats = agent.taskStats
  const totalTasks = stats?.total ?? 0
  const activeTasks = (stats?.in_progress ?? 0) * 2
  const assignedTasks = stats?.assigned ?? 0
  const reviewTasks = stats?.quality_review ?? 0
  const sessionBonus = agent.session_key ? 2 : 0
  const statusBonus = agent.status === 'busy' ? 6 : agent.status === 'idle' ? 4 : agent.status === 'error' ? 1 : 0
  return totalTasks + activeTasks + assignedTasks + reviewTasks + sessionBonus + statusBonus
}

export function classifyAgentLane(agent: Pick<Agent, 'name' | 'role'>): AgentLane {
  const source = sourceText(agent)

  for (const keyword of laneKeywords.lead) {
    if (source.includes(keyword)) return 'lead'
  }

  for (const keyword of laneKeywords.input) {
    if (source.includes(keyword)) return 'input'
  }

  for (const keyword of laneKeywords.output) {
    if (source.includes(keyword)) return 'output'
  }

  return 'operations'
}

export function deriveAgentTags(agent: AgentLike): string[] {
  const source = sourceText(agent)
  const tags = new Set<string>()

  if (classifyAgentLane(agent) === 'lead') tags.add('Orchestration')
  if (laneKeywords.input.some((keyword) => source.includes(keyword))) tags.add('Signal')
  if (laneKeywords.output.some((keyword) => source.includes(keyword))) tags.add('Execution')
  if (laneKeywords.operations.some((keyword) => source.includes(keyword))) tags.add('Systems')

  if (agent.status === 'busy') tags.add('In motion')
  if (agent.status === 'idle') tags.add('Ready')
  if (agent.status === 'error') tags.add('Needs support')

  if ((agent.taskStats?.in_progress ?? 0) > 0) {
    tags.add(`${agent.taskStats?.in_progress ?? 0} active`)
  }

  if ((agent.taskStats?.quality_review ?? 0) > 0) {
    tags.add(`${agent.taskStats?.quality_review ?? 0} in review`)
  }

  return Array.from(tags).slice(0, 4)
}

export function getAgentSignalLine(agent: AgentLike): string {
  if (agent.last_activity && agent.last_activity.trim()) return agent.last_activity

  const lane = classifyAgentLane(agent)
  if (lane === 'lead') return 'Keeps the network aligned and delegates work where it moves fastest.'
  if (lane === 'input') return 'Scans for new signal, incoming work, and weak patterns worth acting on.'
  if (lane === 'output') return 'Turns direction into visible artifacts, launches, and external-facing work.'
  return 'Keeps the machinery healthy so the rest of the org can keep shipping.'
}

export function getLeadAgent(agents: Agent[]): Agent | null {
  if (agents.length === 0) return null

  const leadCandidates = agents.filter((agent) => classifyAgentLane(agent) === 'lead')
  const pool = leadCandidates.length > 0 ? leadCandidates : agents

  return [...pool].sort((left, right) => scoreAgent(right) - scoreAgent(left))[0] ?? null
}

export function groupAgentsByLane(agents: Agent[]): Record<AgentLane, Agent[]> {
  const grouped: Record<AgentLane, Agent[]> = {
    lead: [],
    input: [],
    output: [],
    operations: [],
  }

  for (const agent of agents) {
    grouped[classifyAgentLane(agent)].push(agent)
  }

  for (const lane of Object.keys(grouped) as AgentLane[]) {
    grouped[lane].sort((left, right) => scoreAgent(right) - scoreAgent(left))
  }

  return grouped
}
