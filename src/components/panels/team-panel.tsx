'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { AgentAvatar } from '@/components/ui/agent-avatar'
import { Button } from '@/components/ui/button'
import { formatModelName } from '@/lib/agent-card-helpers'
import { AGENT_LANE_META, classifyAgentLane, deriveAgentTags, getAgentSignalLine, getLeadAgent, groupAgentsByLane, type AgentLane } from '@/lib/agent-organogram'
import { useNavigateToPanel } from '@/lib/navigation'
import { useMissionControl, type Agent } from '@/store'

type TeamView = 'signal' | 'roster'
type LaneFilter = AgentLane | 'all'

function formatLastSeen(timestamp?: number): string {
  if (!timestamp) return 'No recent heartbeat'
  const diffMinutes = Math.floor((Date.now() - timestamp * 1000) / 60000)
  if (diffMinutes < 1) return 'Just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  return `${Math.floor(diffHours / 24)}d ago`
}

function activeProjectCount(projects: { status: string }[]): number {
  return projects.filter((project) => project.status !== 'archived').length
}

export function TeamPanel() {
  const { agents, projects, fetchProjects } = useMissionControl()
  const navigateToPanel = useNavigateToPanel()
  const [view, setView] = useState<TeamView>('signal')
  const [laneFilter, setLaneFilter] = useState<LaneFilter>('all')
  const [query, setQuery] = useState('')
  const [selectedAgentId, setSelectedAgentId] = useState<number | null>(null)
  const [hoveredAgentId, setHoveredAgentId] = useState<number | null>(null)
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())

  useEffect(() => {
    if (projects.length === 0) void fetchProjects()
  }, [fetchProjects, projects.length])

  const leadAgent = useMemo(() => getLeadAgent(agents), [agents])

  useEffect(() => {
    if (!selectedAgentId && leadAgent) setSelectedAgentId(leadAgent.id)
  }, [leadAgent, selectedAgentId])

  const filteredAgents = useMemo(() => agents.filter((agent) => {
    const haystack = `${agent.name} ${agent.role} ${agent.last_activity || ''}`.toLowerCase()
    const matchesQuery = deferredQuery.length === 0 || haystack.includes(deferredQuery)
    const matchesLane = laneFilter === 'all' || classifyAgentLane(agent) === laneFilter
    return matchesQuery && matchesLane
  }), [agents, deferredQuery, laneFilter])

  const grouped = useMemo(() => groupAgentsByLane(filteredAgents), [filteredAgents])
  const projectAssignments = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const project of projects) {
      for (const name of project.assigned_agents || []) {
        map.set(name, [...(map.get(name) || []), project.name])
      }
    }
    return map
  }, [projects])

  const selectedAgent = useMemo(() => {
    const displayId = hoveredAgentId ?? selectedAgentId
    return filteredAgents.find((agent) => agent.id === displayId)
      ?? filteredAgents[0]
      ?? (deferredQuery.length === 0 && laneFilter === 'all' ? leadAgent : null)
  }, [deferredQuery.length, filteredAgents, hoveredAgentId, laneFilter, leadAgent, selectedAgentId])

  useEffect(() => {
    if (!selectedAgentId && selectedAgent) setSelectedAgentId(selectedAgent.id)
    if (selectedAgentId && !filteredAgents.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(filteredAgents[0]?.id ?? null)
    }
  }, [filteredAgents, selectedAgent, selectedAgentId])

  if (agents.length === 0) {
    return (
      <div className="px-4 py-10 md:px-8">
        <div className="mx-auto max-w-5xl rounded-[28px] border border-border bg-card p-8 text-center">
          <h2 className="text-3xl font-semibold text-foreground">Team view is ready for your roster.</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            As soon as your agents are synced, this page becomes an interactive org map driven by your live Mission Control data.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button onClick={() => navigateToPanel('agents')}>Open Agents</Button>
            <Button variant="outline" onClick={() => navigateToPanel('office')}>Open Office</Button>
          </div>
        </div>
      </div>
    )
  }

  const busyAgents = agents.filter((agent) => agent.status === 'busy').length
  const activeTasks = agents.reduce((total, agent) => total + (agent.taskStats?.in_progress ?? 0), 0)
  const lanes: AgentLane[] = view === 'signal' ? ['input', 'output', 'operations'] : ['lead', 'input', 'output', 'operations']
  const filters: Array<{ id: LaneFilter; label: string }> = [
    { id: 'all', label: 'All lanes' },
    { id: 'lead', label: 'Lead' },
    { id: 'input', label: 'Input' },
    { id: 'output', label: 'Output' },
    { id: 'operations', label: 'Ops' },
  ]

  return (
    <div className="relative min-h-full overflow-hidden bg-[#05070c] text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.18),transparent_42%),radial-gradient(circle_at_88%_18%,rgba(217,70,239,0.12),transparent_25%),radial-gradient(circle_at_12%_28%,rgba(16,185,129,0.14),transparent_24%)]" />
      <div className="relative mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
        <div className="rounded-full border border-blue-500/25 bg-slate-900/80 px-6 py-4 text-center text-base italic text-slate-200 backdrop-blur">
          &quot;An autonomous organization of AI agents running {activeProjectCount(projects)} active project{activeProjectCount(projects) === 1 ? '' : 's'} with {busyAgents} agents currently in motion.&quot;
        </div>
        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <div className="rounded-[28px] border border-white/10 bg-slate-950/80 p-5 shadow-[0_24px_80px_rgba(2,6,23,0.45)] backdrop-blur">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.32em] text-slate-500">Team</p>
                  <h1 className="mt-2 text-4xl font-semibold tracking-tight text-white md:text-5xl">Meet the Team</h1>
                  <p className="mt-3 max-w-3xl text-base leading-7 text-slate-300">
                    {agents.length} live agents, {activeTasks} active tasks, and a roster built from your real org instead of placeholder profiles.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Pill active label={`Agents ${agents.length}`} />
                  <Pill active label={`Tasks ${activeTasks}`} />
                  <Pill active label={`Projects ${activeProjectCount(projects)}`} />
                </div>
              </div>
              <div className="mt-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-wrap gap-2">
                  <Pill active={view === 'signal'} label="Signal map" onClick={() => setView('signal')} />
                  <Pill active={view === 'roster'} label="Roster view" onClick={() => setView('roster')} />
                  {filters.map((filter) => (
                    <Pill key={filter.id} active={laneFilter === filter.id} label={filter.label} onClick={() => setLaneFilter(filter.id)} />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-300">
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search names, roles, activity"
                      className="w-44 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
                    />
                  </label>
                  <Button variant="outline" size="sm" onClick={() => navigateToPanel('office')}>Office</Button>
                  <Button variant="outline" size="sm" onClick={() => navigateToPanel('tasks')}>Tasks</Button>
                  <Button size="sm" onClick={() => navigateToPanel('agents')}>Full Roster</Button>
                </div>
              </div>
            </div>

            {leadAgent && view === 'signal' && (laneFilter === 'all' || laneFilter === 'lead') ? (
              <TeamCard
                agent={leadAgent}
                lane="lead"
                hero
                active={selectedAgent?.id === leadAgent.id}
                projectNames={projectAssignments.get(leadAgent.name) || []}
                onHover={setHoveredAgentId}
                onLeave={() => setHoveredAgentId(null)}
                onSelect={setSelectedAgentId}
              />
            ) : null}

            {view === 'signal' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-center gap-4 text-xs uppercase tracking-[0.28em] text-slate-500">
                  <span className="text-emerald-300/90">Input signal</span>
                  <span className="h-px flex-1 bg-white/10" />
                  <span className="text-fuchsia-300/90">Output action</span>
                </div>
                <div className="grid gap-4 xl:grid-cols-2">
                  {lanes.filter((lane) => laneFilter === 'all' || laneFilter === lane).map((lane) => (
                    <div key={lane} className={`rounded-[24px] border bg-gradient-to-br p-4 ${AGENT_LANE_META[lane].surface} ${AGENT_LANE_META[lane].border}`}>
                      <div className="mb-4 flex items-center justify-between">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">{AGENT_LANE_META[lane].label}</p>
                          <h3 className="mt-1 text-lg font-semibold text-white">{grouped[lane].length} role{grouped[lane].length === 1 ? '' : 's'}</h3>
                        </div>
                        <span className={`h-2.5 w-2.5 rounded-full ${AGENT_LANE_META[lane].accent}`} />
                      </div>
                      <div className="grid gap-3">
                        {grouped[lane].map((agent) => (
                          <TeamCard
                            key={agent.id}
                            agent={agent}
                            lane={lane}
                            active={selectedAgent?.id === agent.id}
                            projectNames={projectAssignments.get(agent.name) || []}
                            onHover={setHoveredAgentId}
                            onLeave={() => setHoveredAgentId(null)}
                            onSelect={setSelectedAgentId}
                          />
                        ))}
                        {grouped[lane].length === 0 ? <div className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-slate-500">No agents match this lane yet.</div> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {lanes.filter((lane) => laneFilter === 'all' || laneFilter === lane).flatMap((lane) => grouped[lane].map((agent) => (
                  <TeamCard
                    key={agent.id}
                    agent={agent}
                    lane={lane}
                    active={selectedAgent?.id === agent.id}
                    projectNames={projectAssignments.get(agent.name) || []}
                    onHover={setHoveredAgentId}
                    onLeave={() => setHoveredAgentId(null)}
                    onSelect={setSelectedAgentId}
                  />
                )))}
              </div>
            )}
          </div>
          <aside className="lg:sticky lg:top-6 lg:self-start">
            <div className="overflow-hidden rounded-[28px] border border-white/10 bg-slate-950/88 shadow-[0_24px_80px_rgba(2,6,23,0.45)]">
              {selectedAgent ? (
                <Inspector
                  agent={selectedAgent}
                  lane={classifyAgentLane(selectedAgent)}
                  projectNames={projectAssignments.get(selectedAgent.name) || []}
                  onOpenAgents={() => navigateToPanel('agents')}
                  onOpenTasks={() => navigateToPanel('tasks')}
                  onOpenMemory={() => navigateToPanel('memory')}
                />
              ) : <div className="p-6 text-sm text-slate-400">Select a card to inspect the role signature.</div>}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}

function TeamCard({
  agent,
  lane,
  hero = false,
  active,
  projectNames,
  onHover,
  onLeave,
  onSelect,
}: {
  agent: Agent
  lane: AgentLane
  hero?: boolean
  active: boolean
  projectNames: string[]
  onHover: (id: number | null) => void
  onLeave: () => void
  onSelect: (id: number) => void
}) {
  const meta = AGENT_LANE_META[lane]
  const tags = [...deriveAgentTags(agent), ...projectNames.slice(0, hero ? 2 : 1)].slice(0, hero ? 5 : 4)
  return (
    <button
      type="button"
      onMouseEnter={() => onHover(agent.id)}
      onMouseLeave={onLeave}
      onFocus={() => onHover(agent.id)}
      onBlur={onLeave}
      onClick={() => onSelect(agent.id)}
      className={`w-full border text-left transition hover:-translate-y-0.5 ${
        hero ? `bg-gradient-to-br ${meta.surface} ${meta.glow}` : 'bg-slate-950/70'
      } ${hero ? 'rounded-[28px] p-6' : 'rounded-[22px] p-4'} ${meta.border} ${active ? 'ring-1 ring-white/20' : 'hover:border-white/20'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3"><AgentAvatar name={agent.name} size="md" /></div>
          <div className="min-w-0">
            <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.22em] ${meta.chip}`}>
              <span className={`h-2 w-2 rounded-full ${meta.accent}`} />
              {meta.label}
            </div>
            <h3 className={`mt-3 font-semibold text-white ${hero ? 'text-3xl' : 'text-2xl'}`}>{agent.name}</h3>
            <p className="mt-1 text-sm text-slate-300">{agent.role}</p>
            <p className={`mt-3 text-sm leading-7 text-slate-400 ${hero ? 'max-w-3xl' : 'line-clamp-2'}`}>{getAgentSignalLine(agent)}</p>
          </div>
        </div>
        <span className="text-xs uppercase tracking-[0.22em] text-slate-500">Role card</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {tags.map((tag) => <span key={tag} className={`rounded-md border px-2 py-1 text-xs ${meta.chip}`}>{tag}</span>)}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-500">
        <span>{formatLastSeen(agent.last_seen)}</span>
        <span className="text-slate-300">{hero ? (formatModelName(agent.config) || 'Runtime model') : 'Open card ->'}</span>
      </div>
    </button>
  )
}

function Inspector({
  agent,
  lane,
  projectNames,
  onOpenAgents,
  onOpenTasks,
  onOpenMemory,
}: {
  agent: Agent
  lane: AgentLane
  projectNames: string[]
  onOpenAgents: () => void
  onOpenTasks: () => void
  onOpenMemory: () => void
}) {
  const meta = AGENT_LANE_META[lane]
  const metrics = [
    ['Status', agent.status],
    ['Last seen', formatLastSeen(agent.last_seen)],
    ['Active tasks', String(agent.taskStats?.in_progress ?? 0)],
    ['Assigned', String(agent.taskStats?.assigned ?? 0)],
    ['In review', String(agent.taskStats?.quality_review ?? 0)],
    ['Model', formatModelName(agent.config) || 'Default runtime'],
  ]
  return (
    <div className="p-6">
      <div className="flex items-start gap-4">
        <div className={`rounded-2xl border px-3 py-3 ${meta.chip}`}><AgentAvatar name={agent.name} size="md" /></div>
        <div className="min-w-0">
          <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.24em] ${meta.chip}`}>
            <span className={`h-2 w-2 rounded-full ${meta.accent}`} />
            {meta.label}
          </div>
          <h2 className="mt-3 text-2xl font-semibold text-white">{agent.name}</h2>
          <p className="mt-1 text-sm text-slate-300">{agent.role}</p>
        </div>
      </div>
      <p className="mt-5 text-sm leading-7 text-slate-300">{getAgentSignalLine(agent)}</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {metrics.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">{label}</p>
            <p className="mt-2 text-sm text-white">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 space-y-2">
        {projectNames.length > 0 ? projectNames.slice(0, 4).map((name) => (
          <div key={name} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-slate-300">{name}</div>
        )) : <div className="rounded-xl border border-dashed border-white/10 px-3 py-3 text-sm text-slate-500">No project assignment recorded yet.</div>}
      </div>
      <div className="mt-6 grid gap-2">
        <Button onClick={onOpenAgents}>Open Full Profile</Button>
        <Button variant="outline" onClick={onOpenTasks}>See Task Load</Button>
        <Button variant="outline" onClick={onOpenMemory}>Open Memory</Button>
      </div>
    </div>
  )
}

function Pill({ active = false, label, onClick }: { active?: boolean; label: string; onClick?: () => void }) {
  const className = `rounded-full border px-3 py-1.5 text-xs font-medium transition ${
    active ? 'border-white/20 bg-white/10 text-white' : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/15 hover:text-slate-200'
  }`
  if (onClick) {
    return <button type="button" onClick={onClick} className={className}>{label}</button>
  }
  return <div className={className}>{label}</div>
}
