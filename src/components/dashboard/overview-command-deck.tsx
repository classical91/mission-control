'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import type { DashboardData } from './widget-primitives'
import {
  ActivityIconMini,
  AgentIcon,
  GatewayIcon,
  LogActionIcon,
  SessionIcon,
  TaskActionIcon,
  TaskIcon,
} from './widget-primitives'

interface OverviewCommandDeckProps {
  data: DashboardData
  onCreateTask: () => void
  onOpenTask: (taskId: number) => void
}

type DeckTone = 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate'

type DeckAction = {
  label: string
  desc: string
  icon: ReactNode
  tone: DeckTone
  onClick: () => void
}

type Recommendation = {
  eyebrow: string
  title: string
  description: string
  primaryLabel: string
  secondaryLabel: string
  onPrimary: () => void
  onSecondary: () => void
  tone: DeckTone
}

const TASK_PRIORITY_WEIGHT: Record<string, number> = {
  urgent: 0,
  critical: 1,
  high: 2,
  medium: 3,
  low: 4,
}

const TASK_STATUS_WEIGHT: Record<string, number> = {
  review: 0,
  quality_review: 1,
  in_progress: 2,
  assigned: 3,
  awaiting_owner: 4,
  inbox: 5,
  done: 6,
}

const AGENT_STATUS_WEIGHT: Record<string, number> = {
  error: 0,
  busy: 1,
  offline: 2,
  idle: 3,
}

const TASK_STATUS_LABELS: Record<string, string> = {
  inbox: 'Inbox',
  assigned: 'Assigned',
  awaiting_owner: 'Awaiting owner',
  in_progress: 'In progress',
  review: 'Review',
  quality_review: 'Quality review',
  done: 'Done',
}

const TASK_STATUS_BADGE: Record<string, string> = {
  inbox: 'bg-slate-500/10 text-slate-300 border-slate-400/20',
  assigned: 'bg-blue-500/10 text-blue-300 border-blue-400/20',
  awaiting_owner: 'bg-amber-500/10 text-amber-300 border-amber-400/20',
  in_progress: 'bg-emerald-500/10 text-emerald-300 border-emerald-400/20',
  review: 'bg-orange-500/10 text-orange-300 border-orange-400/20',
  quality_review: 'bg-fuchsia-500/10 text-fuchsia-300 border-fuchsia-400/20',
  done: 'bg-slate-500/10 text-slate-300 border-slate-400/20',
}

const AGENT_STATUS_BADGE: Record<string, string> = {
  busy: 'bg-emerald-500/10 text-emerald-300 border-emerald-400/20',
  idle: 'bg-sky-500/10 text-sky-300 border-sky-400/20',
  offline: 'bg-slate-500/10 text-slate-300 border-slate-400/20',
  error: 'bg-rose-500/10 text-rose-300 border-rose-400/20',
}

export function OverviewCommandDeck({ data, onCreateTask, onOpenTask }: OverviewCommandDeckProps) {
  const {
    isLocal,
    connection,
    sessions,
    agents,
    tasks,
    activeSessions,
    onlineAgents,
    backlogCount,
    runningTasks,
    reviewCount,
    errorCount,
    openSession,
    navigateToPanel,
    mergedRecentLogs,
    dbStats,
  } = data

  const totalTasks = dbStats?.tasks.total ?? tasks.length
  const totalAgents = dbStats?.agents.total ?? agents.length

  const sortedSessions = [...sessions].sort((a, b) => {
    const left = b.lastActivity || b.startTime || 0
    const right = a.lastActivity || a.startTime || 0
    if (Boolean(b.active) !== Boolean(a.active)) return Number(Boolean(b.active)) - Number(Boolean(a.active))
    return left - right
  })
  const leadSession = sortedSessions[0] || null
  const sessionPreview = sortedSessions.slice(0, 4)

  const priorityQueue = [...tasks]
    .sort((a, b) => {
      const leftPriority = TASK_PRIORITY_WEIGHT[a.priority] ?? 99
      const rightPriority = TASK_PRIORITY_WEIGHT[b.priority] ?? 99
      if (leftPriority !== rightPriority) return leftPriority - rightPriority
      const leftStatus = TASK_STATUS_WEIGHT[a.status] ?? 99
      const rightStatus = TASK_STATUS_WEIGHT[b.status] ?? 99
      if (leftStatus !== rightStatus) return leftStatus - rightStatus
      return (b.updated_at || 0) - (a.updated_at || 0)
    })
    .slice(0, 4)

  const watchedAgents = [...agents]
    .sort((a, b) => {
      const leftStatus = AGENT_STATUS_WEIGHT[a.status] ?? 99
      const rightStatus = AGENT_STATUS_WEIGHT[b.status] ?? 99
      if (leftStatus !== rightStatus) return leftStatus - rightStatus
      return (b.last_seen || 0) - (a.last_seen || 0)
    })
    .slice(0, 4)

  const signalCards = [
    {
      label: 'Agents Online',
      value: `${onlineAgents}/${Math.max(totalAgents, onlineAgents)}`,
      meta: totalAgents > 0 ? 'fleet capacity ready' : 'no fleet registered',
      tone: onlineAgents > 0 ? 'emerald' as const : 'amber' as const,
      icon: <AgentIcon />,
      onClick: () => navigateToPanel('agents'),
    },
    {
      label: 'Sessions Live',
      value: String(activeSessions),
      meta: leadSession ? formatSessionMeta(leadSession) : 'no active seats',
      tone: activeSessions > 0 ? 'cyan' as const : 'slate' as const,
      icon: <SessionIcon />,
      onClick: () => {
        if (leadSession) {
          openSession(leadSession)
          return
        }
        navigateToPanel('chat')
      },
    },
    {
      label: 'Queue Pressure',
      value: String(backlogCount),
      meta: reviewCount > 0 ? `${reviewCount} waiting in review` : runningTasks > 0 ? `${runningTasks} in motion` : 'board is calm',
      tone: reviewCount > 0 || backlogCount > 8 ? 'amber' as const : 'slate' as const,
      icon: <TaskIcon />,
      onClick: () => navigateToPanel('tasks'),
    },
    {
      label: 'System Signal',
      value: errorCount > 0 ? `${errorCount} alerts` : connection.isConnected ? 'stable' : 'offline',
      meta: errorCount > 0 ? 'incident stream needs a look' : connection.isConnected ? 'gateway transport linked' : 'reconnect runtime path',
      tone: errorCount > 0 ? 'rose' as const : connection.isConnected ? 'emerald' as const : 'amber' as const,
      icon: errorCount > 0 ? <LogActionIcon /> : <GatewayIcon />,
      onClick: () => navigateToPanel(errorCount > 0 ? 'logs' : 'activity'),
    },
  ]

  const recommendation = buildRecommendation({
    totalTasks,
    totalAgents,
    reviewCount,
    runningTasks,
    errorCount,
    connectionHealthy: connection.isConnected,
    leadSession,
    onCreateTask,
    onOpenSession: leadSession ? () => openSession(leadSession) : () => navigateToPanel('chat'),
    onOpenTasks: () => navigateToPanel('tasks'),
    onOpenLogs: () => navigateToPanel('logs'),
    onOpenOffice: () => navigateToPanel('office'),
    onOpenTeam: () => navigateToPanel('team'),
    onOpenAgents: () => navigateToPanel('agents'),
  })

  const actionDeck: DeckAction[] = [
    {
      label: totalTasks === 0 ? 'Create First Task' : 'Dispatch Work',
      desc: totalTasks === 0 ? 'Open the composer and give the fleet its first objective.' : 'Push a fresh objective into the board.',
      icon: <TaskActionIcon />,
      tone: 'cyan',
      onClick: onCreateTask,
    },
    {
      label: leadSession ? 'Resume Session' : 'Open Chat',
      desc: leadSession ? formatSessionMeta(leadSession) : 'Inspect the live session router.',
      icon: <SessionIcon />,
      tone: 'emerald',
      onClick: leadSession ? () => openSession(leadSession) : () => navigateToPanel('chat'),
    },
    {
      label: reviewCount > 0 ? 'Review Queue' : 'Open Office',
      desc: reviewCount > 0 ? `${reviewCount} tasks need approval or feedback.` : 'See the team floor and active motion.',
      icon: reviewCount > 0 ? <TaskIcon /> : <AgentIcon />,
      tone: reviewCount > 0 ? 'amber' : 'slate',
      onClick: reviewCount > 0 ? () => navigateToPanel('tasks') : () => navigateToPanel('office'),
    },
    {
      label: errorCount > 0 ? 'Inspect Logs' : 'Team Map',
      desc: errorCount > 0 ? `${errorCount} error signals are active.` : 'Open roles, lanes, and the roster inspector.',
      icon: errorCount > 0 ? <ActivityIconMini /> : <GatewayIcon />,
      tone: errorCount > 0 ? 'rose' : 'slate',
      onClick: errorCount > 0 ? () => navigateToPanel('logs') : () => navigateToPanel('team'),
    },
  ]

  const lastSignal = mergedRecentLogs[0] || null

  return (
    <section
      className="relative overflow-hidden rounded-[30px] border border-border/70 bg-card/95 px-5 py-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] md:px-6 md:py-6"
      style={{
        backgroundImage: [
          'radial-gradient(circle at 0% 0%, rgba(34,211,238,0.12), transparent 32%)',
          'radial-gradient(circle at 78% 12%, rgba(16,185,129,0.08), transparent 24%)',
          'linear-gradient(180deg, rgba(9,14,25,0.96), rgba(8,12,20,0.98))',
        ].join(', '),
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgba(255,255,255,0.03),transparent_30%,transparent_72%,rgba(255,255,255,0.02))]" />

      <div className="relative grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_360px] xl:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-cyan-300/65">
            <span className="inline-flex h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.7)]" />
            Command Deck
          </div>

          <div className="mt-4 max-w-3xl">
            <h2 className="text-3xl font-semibold tracking-[-0.04em] text-white md:text-[2.9rem]">
              Run the next move, not the whole dashboard.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
              {isLocal
                ? 'This deck pulls your live sessions, local runtimes, and queue state into one operating surface so you can dispatch, resume, and triage without tab-hopping.'
                : 'This deck pulls gateway health, live sessions, queue pressure, and agent readiness into one operating surface so you can dispatch, resume, and triage without tab-hopping.'}
            </p>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {actionDeck.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className={`group flex min-h-[92px] flex-col justify-between rounded-[20px] border px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${actionToneClass(action.tone)}`}
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-white/80 transition-transform duration-200 group-hover:scale-[1.04]">
                  <div className="h-4 w-4">{action.icon}</div>
                </div>
                <div className="pt-5">
                  <div className="text-sm font-semibold text-white">{action.label}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-300">{action.desc}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {signalCards.map((signal) => (
              <button
                key={signal.label}
                type="button"
                onClick={signal.onClick}
                className={`group rounded-[18px] border px-4 py-3 text-left transition-all duration-200 hover:border-white/12 hover:bg-white/[0.045] ${signalToneClass(signal.tone)}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.22em] text-slate-400">{signal.label}</div>
                    <div className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white">{signal.value}</div>
                  </div>
                  <div className="h-4 w-4 text-white/55 group-hover:text-white/80">
                    {signal.icon}
                  </div>
                </div>
                <div className="mt-2 text-xs leading-5 text-slate-300">{signal.meta}</div>
              </button>
            ))}
          </div>
        </div>

        <aside className={`rounded-[24px] border px-5 py-5 ${recommendationToneClass(recommendation.tone)}`}>
          <div className="text-[10px] uppercase tracking-[0.26em] text-slate-400">{recommendation.eyebrow}</div>
          <h3 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-white">{recommendation.title}</h3>
          <p className="mt-3 text-sm leading-6 text-slate-300">{recommendation.description}</p>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={recommendation.onPrimary} className="h-10 rounded-full px-4 text-sm">
              {recommendation.primaryLabel}
            </Button>
            <Button variant="outline" onClick={recommendation.onSecondary} className="h-10 rounded-full px-4 text-sm">
              {recommendation.secondaryLabel}
            </Button>
          </div>

          <div className="mt-5 rounded-[18px] border border-white/10 bg-black/20 px-4 py-4">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Latest Signal</div>
            <div className="mt-2 text-sm text-white">
              {lastSignal ? truncate(lastSignal.message, 120) : 'No fresh incident messages are waiting right now.'}
            </div>
            <div className="mt-2 text-xs text-slate-400">
              {lastSignal ? `${lastSignal.source} • ${new Date(lastSignal.timestamp).toLocaleTimeString()}` : 'System stream is quiet.'}
            </div>
          </div>
        </aside>
      </div>

      <div className="relative mt-6 grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_320px]">
        <section className="rounded-[22px] border border-border/60 bg-black/10 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Sessions In Motion</div>
              <div className="mt-1 text-xs text-slate-400">Jump straight into the live seats with the newest activity.</div>
            </div>
            <Button variant="ghost" size="sm" className="h-8 px-3 text-xs" onClick={() => navigateToPanel('chat')}>
              Full Router
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            {sessionPreview.length === 0 ? (
              <div className="rounded-[18px] border border-dashed border-border/50 px-4 py-5 text-sm text-slate-400">
                No live sessions yet. Open Chat when you want to watch the router light up.
              </div>
            ) : (
              sessionPreview.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => openSession(session)}
                  className="group flex w-full items-center gap-3 rounded-[18px] border border-transparent px-3 py-3 text-left transition-all duration-200 hover:border-white/10 hover:bg-white/[0.045]"
                >
                  <span className={`mt-0.5 h-2.5 w-2.5 rounded-full shrink-0 ${session.active ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7)]' : 'bg-slate-500'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">{session.key || session.id}</div>
                    <div className="mt-1 truncate text-xs text-slate-400">{formatSessionMeta(session)}</div>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <div>{session.tokens || 'No tokens'}</div>
                    <div className="mt-1">{session.age || 'now'}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="rounded-[22px] border border-border/60 bg-black/10 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Priority Queue</div>
              <div className="mt-1 text-xs text-slate-400">Top tasks sorted by urgency so you can jump straight into the work that matters.</div>
            </div>
            <Button variant="ghost" size="sm" className="h-8 px-3 text-xs" onClick={() => navigateToPanel('tasks')}>
              Open Board
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            {priorityQueue.length === 0 ? (
              <div className="rounded-[18px] border border-dashed border-border/50 px-4 py-5">
                <div className="text-sm font-medium text-white">No queued work yet</div>
                <div className="mt-1 text-xs leading-5 text-slate-400">Use the command deck to create the first task and start the handoff loop.</div>
                <Button className="mt-4 h-9 rounded-full px-4 text-sm" onClick={onCreateTask}>
                  Create Task
                </Button>
              </div>
            ) : (
              priorityQueue.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onOpenTask(task.id)}
                  className="group flex w-full items-start gap-3 rounded-[18px] border border-transparent px-3 py-3 text-left transition-all duration-200 hover:border-white/10 hover:bg-white/[0.045]"
                >
                  <div className={`mt-0.5 rounded-full border px-2 py-1 text-[10px] uppercase tracking-[0.18em] ${TASK_STATUS_BADGE[task.status] || TASK_STATUS_BADGE.inbox}`}>
                    {TASK_STATUS_LABELS[task.status] || task.status}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">{task.title}</div>
                    <div className="mt-1 truncate text-xs text-slate-400">
                      {task.assigned_to ? `Assigned to ${task.assigned_to}` : 'Unassigned'} • {capitalize(task.priority)}
                    </div>
                  </div>
                  <div className="text-xs text-slate-400">{task.project_prefix || 'TASK'}-{task.project_ticket_no || task.id}</div>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="rounded-[22px] border border-border/60 bg-black/10 px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Agent Watch</div>
              <div className="mt-1 text-xs text-slate-400">The first agents to check when you need to rebalance, inspect, or hand off.</div>
            </div>
            <Button variant="ghost" size="sm" className="h-8 px-3 text-xs" onClick={() => navigateToPanel('team')}>
              Open Team
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            {watchedAgents.length === 0 ? (
              <div className="rounded-[18px] border border-dashed border-border/50 px-4 py-5 text-sm text-slate-400">
                No agents have checked in yet. Open Team when the roster is ready.
              </div>
            ) : (
              watchedAgents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => navigateToPanel('team')}
                  className="group flex w-full items-start gap-3 rounded-[18px] border border-transparent px-3 py-3 text-left transition-all duration-200 hover:border-white/10 hover:bg-white/[0.045]"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-sm font-semibold text-white">
                    {agent.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">{agent.name}</div>
                    <div className="mt-1 truncate text-xs text-slate-400">{agent.role || 'agent'}</div>
                  </div>
                  <div className={`rounded-full border px-2 py-1 text-[10px] uppercase tracking-[0.18em] ${AGENT_STATUS_BADGE[agent.status] || AGENT_STATUS_BADGE.idle}`}>
                    {agent.status}
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </section>
  )
}

function buildRecommendation({
  totalTasks,
  totalAgents,
  reviewCount,
  runningTasks,
  errorCount,
  connectionHealthy,
  leadSession,
  onCreateTask,
  onOpenSession,
  onOpenTasks,
  onOpenLogs,
  onOpenOffice,
  onOpenTeam,
  onOpenAgents,
}: {
  totalTasks: number
  totalAgents: number
  reviewCount: number
  runningTasks: number
  errorCount: number
  connectionHealthy: boolean
  leadSession: any | null
  onCreateTask: () => void
  onOpenSession: () => void
  onOpenTasks: () => void
  onOpenLogs: () => void
  onOpenOffice: () => void
  onOpenTeam: () => void
  onOpenAgents: () => void
}): Recommendation {
  if (errorCount > 0) {
    return {
      eyebrow: 'Investigate',
      title: `${errorCount} live error signal${errorCount === 1 ? '' : 's'}`,
      description: 'Open the incident stream first. That is the fastest path to the failing session, tool, or gateway edge before it ripples through the rest of the board.',
      primaryLabel: 'Open Logs',
      secondaryLabel: leadSession ? 'Resume Session' : 'Open Activity',
      onPrimary: onOpenLogs,
      onSecondary: leadSession ? onOpenSession : onOpenLogs,
      tone: 'rose',
    }
  }

  if (!connectionHealthy && totalAgents > 0) {
    return {
      eyebrow: 'Recover',
      title: 'Transport path needs attention',
      description: 'The fleet exists, but the control plane is not fully stable. Inspect live activity first, then jump into the office or agent roster if a reconnect is needed.',
      primaryLabel: 'Open Activity',
      secondaryLabel: 'Open Agents',
      onPrimary: onOpenLogs,
      onSecondary: onOpenAgents,
      tone: 'amber',
    }
  }

  if (reviewCount > 0) {
    return {
      eyebrow: 'Clear Queue',
      title: `${reviewCount} task${reviewCount === 1 ? '' : 's'} waiting in review`,
      description: 'Review is your current bottleneck. Clear that lane before creating more work so the board keeps moving instead of stacking up downstream.',
      primaryLabel: 'Open Task Board',
      secondaryLabel: 'Open Team',
      onPrimary: onOpenTasks,
      onSecondary: onOpenTeam,
      tone: 'amber',
    }
  }

  if (totalTasks === 0 && totalAgents > 0) {
    return {
      eyebrow: 'Dispatch',
      title: 'The fleet is ready for its next objective',
      description: 'You have agents online but no queued work. Send a concrete task into the board to make the overview turn from monitoring into execution.',
      primaryLabel: 'Create Task',
      secondaryLabel: 'Open Team',
      onPrimary: onCreateTask,
      onSecondary: onOpenTeam,
      tone: 'cyan',
    }
  }

  if (leadSession) {
    return {
      eyebrow: 'Resume',
      title: leadSession.key || leadSession.id || 'Latest active session',
      description: 'There is live motion on the board already. Jump back into the newest active session instead of searching through the router manually.',
      primaryLabel: 'Open Session',
      secondaryLabel: 'Open Office',
      onPrimary: onOpenSession,
      onSecondary: onOpenOffice,
      tone: 'emerald',
    }
  }

  if (runningTasks > 0) {
    return {
      eyebrow: 'Monitor',
      title: `${runningTasks} task${runningTasks === 1 ? '' : 's'} currently in motion`,
      description: 'The board is active even without a hot seat selected. Open the office or task flow to monitor handoffs and check whether anything is drifting toward review.',
      primaryLabel: 'Open Office',
      secondaryLabel: 'Open Task Board',
      onPrimary: onOpenOffice,
      onSecondary: onOpenTasks,
      tone: 'emerald',
    }
  }

  return {
    eyebrow: 'Operate',
    title: 'The deck is stable and ready',
    description: 'Use the office to watch the team, or drop into the task board to dispatch the next chunk of work. Nothing critical is competing for your attention right now.',
    primaryLabel: 'Open Office',
    secondaryLabel: 'Create Task',
    onPrimary: onOpenOffice,
    onSecondary: onCreateTask,
    tone: 'slate',
  }
}

function actionToneClass(tone: DeckTone): string {
  switch (tone) {
    case 'cyan':
      return 'border-cyan-400/20 bg-cyan-400/[0.08] hover:border-cyan-300/35 hover:bg-cyan-400/[0.12]'
    case 'emerald':
      return 'border-emerald-400/20 bg-emerald-400/[0.08] hover:border-emerald-300/35 hover:bg-emerald-400/[0.12]'
    case 'amber':
      return 'border-amber-400/20 bg-amber-400/[0.08] hover:border-amber-300/35 hover:bg-amber-400/[0.12]'
    case 'rose':
      return 'border-rose-400/20 bg-rose-400/[0.08] hover:border-rose-300/35 hover:bg-rose-400/[0.12]'
    default:
      return 'border-white/10 bg-white/[0.04] hover:border-white/15 hover:bg-white/[0.07]'
  }
}

function signalToneClass(tone: DeckTone): string {
  switch (tone) {
    case 'cyan':
      return 'border-cyan-400/15 hover:border-cyan-300/30'
    case 'emerald':
      return 'border-emerald-400/15 hover:border-emerald-300/30'
    case 'amber':
      return 'border-amber-400/15 hover:border-amber-300/30'
    case 'rose':
      return 'border-rose-400/15 hover:border-rose-300/30'
    default:
      return 'border-white/10 hover:border-white/15'
  }
}

function recommendationToneClass(tone: DeckTone): string {
  switch (tone) {
    case 'cyan':
      return 'border-cyan-400/20 bg-cyan-400/[0.07]'
    case 'emerald':
      return 'border-emerald-400/20 bg-emerald-400/[0.07]'
    case 'amber':
      return 'border-amber-400/20 bg-amber-400/[0.07]'
    case 'rose':
      return 'border-rose-400/20 bg-rose-400/[0.07]'
    default:
      return 'border-white/10 bg-white/[0.04]'
  }
}

function formatSessionMeta(session: any): string {
  const kind = session.kind === 'codex-cli'
    ? 'Codex'
    : session.kind === 'claude-code'
      ? 'Claude'
      : session.kind === 'hermes'
        ? 'Hermes'
        : session.kind || 'session'

  const model = String(session.model || '').split('/').pop() || 'default runtime'
  return `${kind} • ${model}`
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value
  return `${value.slice(0, max - 1)}...`
}
