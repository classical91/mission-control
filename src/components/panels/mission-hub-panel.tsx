'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { AgentAvatar } from '@/components/ui/agent-avatar'
import { Button } from '@/components/ui/button'
import { AGENT_LANE_META, classifyAgentLane, deriveAgentTags, getAgentSignalLine, getLeadAgent } from '@/lib/agent-organogram'
import { useNavigateToPanel } from '@/lib/navigation'
import { useMissionControl, type Agent, type Project, type Task } from '@/store'

export type MissionHubView = 'content' | 'council' | 'calendar' | 'projects' | 'people'

interface HubItem {
  id: string
  title: string
  subtitle: string
  summary: string
  tags: string[]
  metrics: Array<{ label: string; value: string }>
}

function formatDeadline(timestamp?: number): string {
  if (!timestamp) return 'No date'
  return new Date(timestamp * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatWindow(timestamp?: number): string {
  if (!timestamp) return 'No deadline'
  const diffDays = Math.ceil((timestamp * 1000 - Date.now()) / 86400000)
  if (diffDays < 0) return `${Math.abs(diffDays)}d overdue`
  if (diffDays === 0) return 'Due today'
  if (diffDays === 1) return 'Due tomorrow'
  return `Due in ${diffDays}d`
}

function projectsForAgent(projects: Project[], agentName: string): string[] {
  return projects.filter((project) => project.assigned_agents?.includes(agentName)).map((project) => project.name)
}

export function MissionHubPanel({ view }: { view: MissionHubView }) {
  const { agents, projects, currentUser, execApprovals, tasks: storeTasks, fetchProjects } = useMissionControl()
  const navigateToPanel = useNavigateToPanel()
  const [tasks, setTasks] = useState<Task[]>(storeTasks)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())

  useEffect(() => {
    if (projects.length === 0) void fetchProjects()
  }, [fetchProjects, projects.length])

  useEffect(() => {
    if (storeTasks.length > 0) {
      setTasks(storeTasks)
      return
    }
    let cancelled = false
    void fetch('/api/tasks')
      .then((response) => response.ok ? response.json() : { tasks: [] })
      .then((data) => { if (!cancelled) setTasks(Array.isArray(data?.tasks) ? data.tasks : []) })
      .catch(() => { if (!cancelled) setTasks([]) })
    return () => { cancelled = true }
  }, [storeTasks])

  const config = getViewConfig(view)
  const pendingApprovals = execApprovals.filter((approval) => approval.status === 'pending').length
  const leadAgent = getLeadAgent(agents)

  const items = useMemo<HubItem[]>(() => {
    if (view === 'content') {
      return agents.filter((agent) => classifyAgentLane(agent) === 'output').map((agent) => ({
        id: `agent-${agent.id}`,
        title: agent.name,
        subtitle: agent.role,
        summary: getAgentSignalLine(agent),
        tags: [...deriveAgentTags(agent), ...projectsForAgent(projects, agent.name).slice(0, 2)].slice(0, 4),
        metrics: [
          { label: 'Active tasks', value: String(agent.taskStats?.in_progress ?? 0) },
          { label: 'Assigned', value: String(agent.taskStats?.assigned ?? 0) },
          { label: 'Projects', value: String(projectsForAgent(projects, agent.name).length) },
        ],
      }))
    }

    if (view === 'council') {
      const council = agents.filter((agent) => classifyAgentLane(agent) === 'lead')
      const fallback = council.length > 0 ? council : (leadAgent ? [leadAgent] : agents.slice(0, 3))
      return fallback.map((agent) => ({
        id: `agent-${agent.id}`,
        title: agent.name,
        subtitle: agent.role,
        summary: getAgentSignalLine(agent),
        tags: ['Orchestration', `${pendingApprovals} approvals pending`, `${projects.filter((project) => project.status !== 'archived').length} live projects`],
        metrics: [
          { label: 'Active tasks', value: String(agent.taskStats?.in_progress ?? 0) },
          { label: 'Assigned', value: String(agent.taskStats?.assigned ?? 0) },
          { label: 'Status', value: agent.status },
        ],
      }))
    }

    if (view === 'calendar') {
      const taskItems = tasks.filter((task) => task.due_date).map((task) => ({
        id: `task-${task.id}`,
        title: task.title,
        subtitle: task.project_name || task.assigned_to || 'Task deadline',
        summary: `${formatDeadline(task.due_date)} - ${formatWindow(task.due_date)}`,
        tags: [task.status.replace(/_/g, ' '), task.priority],
        metrics: [
          { label: 'Due', value: formatDeadline(task.due_date) },
          { label: 'Window', value: formatWindow(task.due_date) },
          { label: 'Owner', value: task.assigned_to || 'Unassigned' },
        ],
      }))
      const projectItems = projects.filter((project) => project.deadline).map((project) => ({
        id: `project-${project.id}`,
        title: project.name,
        subtitle: project.status,
        summary: `${formatDeadline(project.deadline)} - ${formatWindow(project.deadline)}`,
        tags: [project.ticket_prefix, ...(project.assigned_agents || []).slice(0, 1)],
        metrics: [
          { label: 'Deadline', value: formatDeadline(project.deadline) },
          { label: 'Window', value: formatWindow(project.deadline) },
          { label: 'Agents', value: String((project.assigned_agents || []).length) },
        ],
      }))
      return [...taskItems, ...projectItems]
    }

    if (view === 'projects') {
      return projects.map((project) => {
        const projectTasks = tasks.filter((task) => task.project_id === project.id)
        return {
          id: `project-${project.id}`,
          title: project.name,
          subtitle: project.status,
          summary: project.workspace_path
            ? `${project.description || 'Tracked local workspace.'} Workspace: ${project.workspace_path}`
            : (project.description || 'Project workspace with live task, ownership, and deadline tracking.'),
          tags: [project.ticket_prefix, ...(project.assigned_agents || []).slice(0, 2)],
          metrics: [
            { label: 'Tasks', value: String(project.task_count ?? projectTasks.length) },
            { label: 'Active', value: String(projectTasks.filter((task) => task.status !== 'done').length) },
            { label: 'Workspace', value: project.workspace_path ? 'Linked' : 'Not linked' },
            { label: 'Deadline', value: project.deadline ? formatDeadline(project.deadline) : 'Not set' },
          ],
        }
      })
    }

    const operator: HubItem[] = currentUser ? [{
      id: `operator-${currentUser.id}`,
      title: currentUser.display_name,
      subtitle: `${currentUser.role} operator`,
      summary: 'Primary human operator currently connected to Mission Control.',
      tags: [currentUser.username, currentUser.role, `${projects.length} projects in scope`],
      metrics: [
        { label: 'Identity', value: currentUser.username },
        { label: 'Role', value: currentUser.role },
        { label: 'Projects', value: String(projects.length) },
      ],
    }] : []

    const people = agents.map((agent) => ({
      id: `agent-${agent.id}`,
      title: agent.name,
      subtitle: agent.role,
      summary: getAgentSignalLine(agent),
      tags: [...deriveAgentTags(agent), ...projectsForAgent(projects, agent.name).slice(0, 1)].slice(0, 4),
      metrics: [
        { label: 'Lane', value: AGENT_LANE_META[classifyAgentLane(agent)].label },
        { label: 'Status', value: agent.status },
        { label: 'Assigned', value: String(agent.taskStats?.assigned ?? 0) },
      ],
    }))

    return [...operator, ...people]
  }, [agents, currentUser, leadAgent, pendingApprovals, projects, tasks, view])

  const filteredItems = useMemo(() => items.filter((item) => {
    if (!deferredQuery) return true
    return `${item.title} ${item.subtitle} ${item.summary} ${item.tags.join(' ')}`.toLowerCase().includes(deferredQuery)
  }), [deferredQuery, items])

  useEffect(() => {
    if (!filteredItems.some((item) => item.id === selectedId)) setSelectedId(filteredItems[0]?.id ?? null)
  }, [filteredItems, selectedId])

  const selectedItem = filteredItems.find((item) => item.id === selectedId) ?? filteredItems[0] ?? null
  const stats = getStats(view, agents, projects, tasks, pendingApprovals)

  return (
    <div className="px-4 py-6 md:px-8 md:py-8">
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="overflow-hidden rounded-[30px] border border-white/10 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.14),transparent_25%),radial-gradient(circle_at_top_right,rgba(16,185,129,0.08),transparent_18%),linear-gradient(180deg,rgba(2,6,23,0.96),rgba(2,6,23,0.88))] p-6 shadow-[0_26px_90px_rgba(2,6,23,0.35)]">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.32em] text-slate-500">{config.eyebrow}</p>
                <h1 className="mt-2 text-4xl font-semibold tracking-tight text-white">{config.title}</h1>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">{config.description}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {stats.map((stat) => <div key={stat.label} className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-sm text-slate-300"><span className="text-slate-500">{stat.label}</span> <span className="font-semibold text-white">{stat.value}</span></div>)}
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
              <label className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={config.searchPlaceholder}
                  className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {config.actions.map((action) => <Button key={action.label} size="sm" variant={action.variant} onClick={() => navigateToPanel(action.panel)}>{action.label}</Button>)}
              </div>
            </div>
          </div>
          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            {filteredItems.length > 0 ? filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`rounded-[24px] border p-4 text-left transition hover:-translate-y-0.5 ${selectedItem?.id === item.id ? 'border-white/20 bg-white/[0.08]' : 'border-white/10 bg-white/[0.03] hover:border-white/15'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-semibold text-white">{item.title}</h2>
                    <p className="mt-1 text-sm text-slate-400">{item.subtitle}</p>
                  </div>
                  <span className="text-xs uppercase tracking-[0.22em] text-slate-500">{config.cardLabel}</span>
                </div>
                <p className="mt-3 text-sm leading-7 text-slate-300">{item.summary}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {item.tags.map((tag) => <span key={tag} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-slate-300">{tag}</span>)}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
                  {item.metrics.map((metric) => <div key={metric.label}><p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">{metric.label}</p><p className="mt-1 text-sm text-white">{metric.value}</p></div>)}
                </div>
              </button>
            )) : <div className="rounded-[24px] border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-slate-400">No matches yet. Try a different search or open the related panel to generate more workspace data.</div>}
          </div>
        </section>
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="overflow-hidden rounded-[28px] border border-white/10 bg-slate-950/88 shadow-[0_24px_80px_rgba(2,6,23,0.45)]">
            {selectedItem ? <Inspector item={selectedItem} actions={config.actions} onNavigate={navigateToPanel} /> : <div className="p-6 text-sm text-slate-400">Select a card to inspect this workspace slice.</div>}
          </div>
        </aside>
      </div>
    </div>
  )
}

function Inspector({ item, actions, onNavigate }: { item: HubItem; actions: Array<{ label: string; panel: string; variant: 'default' | 'outline' }>; onNavigate: (panel: string) => void }) {
  return (
    <div className="p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3"><AgentAvatar name={item.title} size="md" /></div>
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Inspector</p>
          <h2 className="mt-2 text-2xl font-semibold text-white">{item.title}</h2>
          <p className="mt-1 text-sm text-slate-400">{item.subtitle}</p>
        </div>
      </div>
      <p className="mt-5 text-sm leading-7 text-slate-300">{item.summary}</p>
      <div className="mt-5 space-y-3">
        {item.metrics.map((metric) => <div key={metric.label} className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3"><p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">{metric.label}</p><p className="mt-2 text-sm text-white">{metric.value}</p></div>)}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {item.tags.map((tag) => <span key={tag} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-slate-300">{tag}</span>)}
      </div>
      <div className="mt-6 grid gap-2">
        {actions.map((action) => <Button key={action.label} size="sm" variant={action.variant} onClick={() => onNavigate(action.panel)}>{action.label}</Button>)}
      </div>
    </div>
  )
}

function getStats(view: MissionHubView, agents: Agent[], projects: Project[], tasks: Task[], pendingApprovals: number) {
  if (view === 'content') return [{ label: 'Studio agents', value: String(agents.filter((agent) => classifyAgentLane(agent) === 'output').length) }, { label: 'Queued work', value: String(agents.reduce((total, agent) => total + (agent.taskStats?.assigned ?? 0), 0)) }, { label: 'Projects', value: String(projects.length) }]
  if (view === 'council') return [{ label: 'Leads', value: String(agents.filter((agent) => classifyAgentLane(agent) === 'lead').length || 1) }, { label: 'Approvals', value: String(pendingApprovals) }, { label: 'Busy agents', value: String(agents.filter((agent) => agent.status === 'busy').length) }]
  if (view === 'calendar') return [{ label: 'Timed tasks', value: String(tasks.filter((task) => task.due_date).length) }, { label: 'Timed projects', value: String(projects.filter((project) => project.deadline).length) }, { label: 'Approaching', value: String(tasks.filter((task) => task.due_date && task.due_date * 1000 - Date.now() < 7 * 86400000).length) }]
  if (view === 'projects') return [{ label: 'Projects', value: String(projects.length) }, { label: 'Active', value: String(projects.filter((project) => project.status !== 'archived').length) }, { label: 'Tasks', value: String(tasks.length) }]
  return [{ label: 'Humans', value: '1' }, { label: 'Agents', value: String(agents.length) }, { label: 'Projects', value: String(projects.length) }]
}

function getViewConfig(view: MissionHubView) {
  if (view === 'content') return { eyebrow: 'Content', title: 'Content Studio', description: 'Tracks the agents turning ideas into outward-facing work: writing, design, social, and distribution lanes all pulled from your live roster.', searchPlaceholder: 'Search content roles, projects, and delivery signal', cardLabel: 'Studio', actions: [{ label: 'Open Team', panel: 'team', variant: 'default' as const }, { label: 'Open Docs', panel: 'docs', variant: 'outline' as const }, { label: 'Open Tasks', panel: 'tasks', variant: 'outline' as const }] }
  if (view === 'council') return { eyebrow: 'Council', title: 'Council Room', description: 'A compact leadership view for orchestration, approvals, and active project pressure without dropping back into generic dashboards.', searchPlaceholder: 'Search leaders, approvals, and operating pressure', cardLabel: 'Council', actions: [{ label: 'Open Approvals', panel: 'approvals', variant: 'default' as const }, { label: 'Open Team', panel: 'team', variant: 'outline' as const }, { label: 'Open Office', panel: 'office', variant: 'outline' as const }] }
  if (view === 'calendar') return { eyebrow: 'Calendar', title: 'Flight Calendar', description: 'Upcoming task deadlines and project windows arranged as a planning surface instead of a plain date list.', searchPlaceholder: 'Search deadlines, projects, and assignees', cardLabel: 'Calendar', actions: [{ label: 'Open Tasks', panel: 'tasks', variant: 'default' as const }, { label: 'Open Projects', panel: 'projects', variant: 'outline' as const }, { label: 'Open Council', panel: 'council', variant: 'outline' as const }] }
  if (view === 'projects') return { eyebrow: 'Projects', title: 'Project Board', description: 'A portfolio view of active workspaces, ticket prefixes, deadlines, and current owners, all sourced from the real Mission Control project state.', searchPlaceholder: 'Search projects, owners, and prefixes', cardLabel: 'Project', actions: [{ label: 'Open Tasks', panel: 'tasks', variant: 'default' as const }, { label: 'Open Team', panel: 'team', variant: 'outline' as const }, { label: 'Open Office', panel: 'office', variant: 'outline' as const }] }
  return { eyebrow: 'People', title: 'People Directory', description: 'A lightweight directory for the human operator plus every live agent in the system, grouped by behavior instead of buried in admin tables.', searchPlaceholder: 'Search people, lanes, and assignments', cardLabel: 'Directory', actions: [{ label: 'Open Team', panel: 'team', variant: 'default' as const }, { label: 'Open Memory', panel: 'memory', variant: 'outline' as const }, { label: 'Open Office', panel: 'office', variant: 'outline' as const }] }
}
