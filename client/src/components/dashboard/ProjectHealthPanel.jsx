import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock3,
  Plus,
  TrendingUp,
  Users,
} from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';

const STATUS_META = {
  completed: {
    label: 'Completed',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    stroke: '#10b981',
    icon: CheckCircle2,
  },
  on_track: {
    label: 'On Track',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    stroke: '#10b981',
    icon: CheckCircle2,
  },
  at_risk: {
    label: 'At Risk',
    pill: 'border-amber-200 bg-amber-50 text-amber-800',
    stroke: '#f59e0b',
    icon: AlertTriangle,
  },
  delayed: {
    label: 'Delayed',
    pill: 'border-rose-200 bg-rose-50 text-rose-700',
    stroke: '#e11d48',
    icon: AlertTriangle,
  },
  no_tasks: {
    label: 'Awaiting Tasks',
    pill: 'border-neutral-200 bg-neutral-100 text-neutral-600',
    stroke: '#64748b',
    icon: Activity,
  },
};

const toDateInput = (isoValue) => {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

const formatDisplayDate = (isoValue) => {
  if (!isoValue) return 'Not projected';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return 'Not projected';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

function BurndownChart({ series, maxTasks, forecastColor }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  if (!series.length || !maxTasks) {
    return (
      <div className="flex h-60 flex-col items-center justify-center rounded-lg border border-dashed border-neutral-200 bg-neutral-50 px-6 text-center">
        <TrendingUp className="h-7 w-7 text-neutral-400" />
        <p className="mt-2 text-sm font-medium text-neutral-700">No burndown data yet</p>
        <p className="mt-1 text-xs text-neutral-500">
          Add tasks to this project to track remaining work and forecast completion.
        </p>
      </div>
    );
  }

  const width = 680;
  const height = 250;
  const pad = { top: 20, right: 24, bottom: 38, left: 42 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;

  const yMax = Math.max(maxTasks, 1);
  const getX = (index) =>
    series.length === 1
      ? pad.left + plotWidth / 2
      : pad.left + (index / (series.length - 1)) * plotWidth;
  const getY = (value) => pad.top + plotHeight - (value / yMax) * plotHeight;

  const buildPath = (key) => {
    const coords = series
      .map((point, index) => (point[key] === null || point[key] === undefined ? null : { x: getX(index), y: getY(point[key]) }))
      .filter(Boolean);
    if (!coords.length) return '';
    return coords.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  };

  const actualPoints = series
    .map((point, index) => (point.actualRemaining === null ? null : { x: getX(index), y: getY(point.actualRemaining) }))
    .filter(Boolean);

  const actualAreaPath =
    actualPoints.length > 1
      ? `${actualPoints.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ')} L ${actualPoints[actualPoints.length - 1].x.toFixed(1)} ${(pad.top + plotHeight).toFixed(1)} L ${actualPoints[0].x.toFixed(1)} ${(pad.top + plotHeight).toFixed(1)} Z`
      : '';

  const idealPath = buildPath('idealRemaining');
  const actualPath = buildPath('actualRemaining');
  const projectedPath = buildPath('projectedRemaining');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(yMax * ratio));
  const uniqueYTicks = Array.from(new Set(yTicks));
  const labelStep = Math.max(1, Math.ceil(series.length / 6));

  const todayIndex = series.findIndex((p) => p.isToday);
  const deadlineIndex = series.findIndex((p) => p.isDeadline);
  const activePoint = hoveredIndex !== null ? series[hoveredIndex] : null;

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-neutral-400" />
            Ideal pace
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-neutral-900" />
            Actual remaining
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed" style={{ borderColor: forecastColor }} />
            Predicted finish
          </span>
        </div>
        {activePoint ? (
          <span className="font-medium text-neutral-700">
            {activePoint.label}:{' '}
            {activePoint.actualRemaining !== null ? `Actual ${activePoint.actualRemaining}` : ''}
            {activePoint.actualRemaining !== null && activePoint.projectedRemaining !== null ? ' · ' : ''}
            {activePoint.projectedRemaining !== null ? `Forecast ${activePoint.projectedRemaining}` : ''}
            {activePoint.idealRemaining !== null ? ` · Ideal ${activePoint.idealRemaining}` : ''}
          </span>
        ) : (
          <span>Hover chart to inspect daily counts</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Project burndown and completion forecast graph"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {/* Horizontal gridlines + Y axis labels */}
        {uniqueYTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="#e5e7eb"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-neutral-400 text-[11px]"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Today vertical reference */}
        {todayIndex >= 0 ? (
          <g>
            <line
              x1={getX(todayIndex)}
              x2={getX(todayIndex)}
              y1={pad.top}
              y2={pad.top + plotHeight}
              stroke="#6366f1"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <text
              x={getX(todayIndex)}
              y={pad.top - 6}
              textAnchor="middle"
              className="fill-indigo-600 text-[10px] font-semibold"
            >
              Today
            </text>
          </g>
        ) : null}

        {/* Target deadline vertical reference */}
        {deadlineIndex >= 0 ? (
          <g>
            <line
              x1={getX(deadlineIndex)}
              x2={getX(deadlineIndex)}
              y1={pad.top}
              y2={pad.top + plotHeight}
              stroke="#f43f5e"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            <text
              x={getX(deadlineIndex)}
              y={pad.top + plotHeight + 30}
              textAnchor="middle"
              className="fill-rose-600 text-[10px] font-semibold"
            >
              Deadline
            </text>
          </g>
        ) : null}

        {/* Subtle area fill under actual curve */}
        {actualAreaPath ? (
          <path d={actualAreaPath} fill="#171717" fillOpacity="0.06" />
        ) : null}

        {/* Ideal pace line */}
        {idealPath ? (
          <path
            d={idealPath}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.75"
            strokeDasharray="5 4"
          />
        ) : null}

        {/* Projected completion line */}
        {projectedPath ? (
          <path
            d={projectedPath}
            fill="none"
            stroke={forecastColor}
            strokeWidth="2.25"
            strokeDasharray="6 4"
          />
        ) : null}

        {/* Actual remaining tasks line */}
        {actualPath ? (
          <path
            d={actualPath}
            fill="none"
            stroke="#171717"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {/* Data dots + invisible hover columns */}
        {series.map((point, index) => {
          const cx = getX(index);
          const isHovered = hoveredIndex === index;
          const hitWidth = Math.max(18, plotWidth / Math.max(series.length, 1));
          const showLabel = index === 0 || index === series.length - 1 || index % labelStep === 0;

          return (
            <g key={point.date}>
              {isHovered ? (
                <line
                  x1={cx}
                  x2={cx}
                  y1={pad.top}
                  y2={pad.top + plotHeight}
                  stroke="#cbd5e1"
                  strokeWidth="1"
                />
              ) : null}

              {point.actualRemaining !== null ? (
                <circle
                  cx={cx}
                  cy={getY(point.actualRemaining)}
                  r={isHovered ? 4.5 : 3}
                  fill="#171717"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              ) : null}

              {point.projectedRemaining !== null && point.actualRemaining === null ? (
                <circle
                  cx={cx}
                  cy={getY(point.projectedRemaining)}
                  r={isHovered ? 4.5 : 2.8}
                  fill={forecastColor}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              ) : null}

              {showLabel ? (
                <text
                  x={cx}
                  y={pad.top + plotHeight + 16}
                  textAnchor="middle"
                  className="fill-neutral-400 text-[10px]"
                >
                  {point.label}
                </text>
              ) : null}

              <rect
                x={cx - hitWidth / 2}
                y={pad.top}
                width={hitWidth}
                height={plotHeight}
                fill="transparent"
                onMouseEnter={() => setHoveredIndex(index)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function ProjectHealthPanel({ projects, onProjectUpdated }) {
  const { token } = useAuth();
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?._id || '');
  const [selectedSprint, setSelectedSprint] = useState('');
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Inline schedule / sprint configuration state (for owner, lead, or admin)
  const [configOpen, setConfigOpen] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [targetEndInput, setTargetEndInput] = useState('');
  const [newSprint, setNewSprint] = useState({ name: '', startDate: '', endDate: '' });
  const [configNotice, setConfigNotice] = useState('');

  const activeProjectId = projects.some((p) => p._id === selectedProjectId)
    ? selectedProjectId
    : projects[0]?._id || '';

  const activeProject = projects.find((p) => p._id === activeProjectId);

  useEffect(() => {
    let active = true;
    if (!token || !activeProjectId) return () => { active = false; };

    const fetchHealth = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await projectService.getHealth(activeProjectId, token, selectedSprint);
        if (active) {
          setHealth(data);
          setTargetEndInput(
            data.timeline?.deadlineSource === 'project'
              ? toDateInput(data.timeline.targetEndDate)
              : '',
          );
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchHealth();
    return () => { active = false; };
  }, [token, activeProjectId, selectedSprint]);

  if (!projects.length) return null;

  const canConfigure = ['admin', 'owner', 'lead'].includes(
    health?.currentUserRole || activeProject?.currentUserRole,
  );
  const statusMeta = STATUS_META[health?.forecast?.status] || STATUS_META.no_tasks;
  const StatusIcon = statusMeta.icon;

  const handleSaveTimeline = async (event) => {
    event.preventDefault();
    if (!activeProject) return;

    setSavingConfig(true);
    setError('');
    setConfigNotice('');
    try {
      const existingSprints = activeProject.sprints || health?.sprints || [];
      const payload = {
        targetEndDate: targetEndInput || null,
      };

      if (newSprint.name.trim() && newSprint.startDate && newSprint.endDate) {
        payload.sprints = [
          ...existingSprints,
          {
            name: newSprint.name.trim(),
            startDate: newSprint.startDate,
            endDate: newSprint.endDate,
            status: 'active',
          },
        ];
      }

      const updatedProject = await projectService.update(activeProject._id, payload, token);
      if (onProjectUpdated) onProjectUpdated(updatedProject);

      const refreshedHealth = await projectService.getHealth(
        activeProject._id,
        token,
        selectedSprint,
      );
      setHealth(refreshedHealth);
      setNewSprint({ name: '', startDate: '', endDate: '' });
      setConfigNotice('Project timeline updated and forecast recalculated.');
      setConfigOpen(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <Card className="space-y-6">
      {/* Header + Selectors */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold text-neutral-900">Project Health & Completion Forecast</h2>
            {health ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.pill}`}
              >
                <StatusIcon className="h-3.5 w-3.5" />
                {statusMeta.label} · {health.forecast.healthScore}/100
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-neutral-500">
            Tracks remaining work against team velocity to predict on-time delivery across sprints and assignees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select project for health graph"
            value={activeProjectId}
            onChange={(event) => {
              setSelectedProjectId(event.target.value);
              setSelectedSprint('');
              setConfigNotice('');
            }}
            className="h-9 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
          >
            {projects.map((project) => (
              <option key={project._id} value={project._id}>
                {project.title}
              </option>
            ))}
          </select>

          {health?.sprints?.length ? (
            <select
              aria-label="Filter health by sprint"
              value={selectedSprint}
              onChange={(event) => setSelectedSprint(event.target.value)}
              className="h-9 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
            >
              <option value="">All project tasks</option>
              {health.sprints.map((sprint) => (
                <option key={sprint._id || sprint.name} value={sprint._id || sprint.name}>
                  {sprint.name}
                </option>
              ))}
            </select>
          ) : null}

          {canConfigure ? (
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => setConfigOpen((open) => !open)}
            >
              <Calendar className="mr-1.5 h-3.5 w-3.5" />
              {configOpen ? 'Close timeline' : 'Set deadline / sprint'}
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {configNotice ? (
        <p role="status" className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {configNotice}
        </p>
      ) : null}

      {/* Inline Deadline & Sprint Setup (Owner / Lead / Admin) */}
      {configOpen && canConfigure ? (
        <form
          onSubmit={handleSaveTimeline}
          className="grid gap-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4 md:grid-cols-4"
        >
          <label className="block text-xs font-medium text-neutral-700">
            Project target deadline
            <input
              type="date"
              value={targetEndInput}
              onChange={(event) => setTargetEndInput(event.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-neutral-200 bg-white px-2.5 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
            />
          </label>
          <label className="block text-xs font-medium text-neutral-700">
            New sprint name (optional)
            <input
              type="text"
              placeholder="e.g. Sprint 1"
              value={newSprint.name}
              onChange={(event) =>
                setNewSprint((prev) => ({ ...prev, name: event.target.value }))
              }
              className="mt-1 h-9 w-full rounded-md border border-neutral-200 bg-white px-2.5 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
            />
          </label>
          <label className="block text-xs font-medium text-neutral-700">
            Sprint start date
            <input
              type="date"
              value={newSprint.startDate}
              onChange={(event) =>
                setNewSprint((prev) => ({ ...prev, startDate: event.target.value }))
              }
              className="mt-1 h-9 w-full rounded-md border border-neutral-200 bg-white px-2.5 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
            />
          </label>
          <div className="flex items-end gap-2">
            <label className="block min-w-0 flex-1 text-xs font-medium text-neutral-700">
              Sprint end date
              <input
                type="date"
                value={newSprint.endDate}
                onChange={(event) =>
                  setNewSprint((prev) => ({ ...prev, endDate: event.target.value }))
                }
                className="mt-1 h-9 w-full rounded-md border border-neutral-200 bg-white px-2.5 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
              />
            </label>
            <Button type="submit" size="sm" disabled={savingConfig}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              {savingConfig ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      ) : null}

      {loading && !health ? (
        <p role="status" className="py-10 text-center text-sm text-neutral-500">
          Calculating project health & forecast…
        </p>
      ) : health ? (
        <>
          {/* Forecast Metrics Strip */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-3.5">
              <p className="text-xs font-medium text-neutral-500">Predicted finish</p>
              <p className="mt-1 text-base font-semibold text-neutral-900">
                {formatDisplayDate(health.forecast.predictedFinishDate)}
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                {health.forecast.daysVariance === null
                  ? 'Needs completed tasks'
                  : health.forecast.daysVariance >= 0
                    ? `${health.forecast.daysVariance} day(s) ahead of target`
                    : `${Math.abs(health.forecast.daysVariance)} day(s) past target`}
              </p>
            </div>

            <div className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-3.5">
              <p className="text-xs font-medium text-neutral-500">
                Target deadline ({health.timeline.deadlineSource})
              </p>
              <p className="mt-1 text-base font-semibold text-neutral-900">
                {formatDisplayDate(health.timeline.targetEndDate)}
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                {health.timeline.daysRemainingToDeadline >= 0
                  ? `${health.timeline.daysRemainingToDeadline} day(s) remaining`
                  : `${Math.abs(health.timeline.daysRemainingToDeadline)} day(s) overdue`}
              </p>
            </div>

            <div className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-3.5">
              <p className="text-xs font-medium text-neutral-500">Team velocity</p>
              <p className="mt-1 text-base font-semibold text-neutral-900">
                {health.forecast.velocityPerWeek} tasks / wk
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                Required: {health.forecast.requiredVelocityPerWeek} tasks / wk
              </p>
            </div>

            <div className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-3.5">
              <p className="text-xs font-medium text-neutral-500">Task completion</p>
              <p className="mt-1 text-base font-semibold text-neutral-900">
                {health.summary.completionRate}% ({health.summary.completedCount}/{health.summary.totalTasks})
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                {health.summary.overdueCount > 0
                  ? `${health.summary.overdueCount} overdue task(s)`
                  : `${health.summary.remainingCount} open task(s)`}
              </p>
            </div>
          </div>

          {/* Forecast Insights / Risk Reasons */}
          {health.forecast.reasons?.length ? (
            <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
              <div className="flex items-start gap-2.5">
                <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                <ul className="space-y-1 text-sm text-neutral-700">
                  {health.forecast.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {/* Main Visuals: Burndown Graph + Team Workload */}
          <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
            <div className="rounded-lg border border-neutral-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-neutral-900">
                  Burndown & Finish Forecast
                </h3>
                <span className="text-xs text-neutral-500">
                  {health.activeSprint ? health.activeSprint.name : 'Full project timeline'}
                </span>
              </div>
              <BurndownChart
                series={health.burndownSeries || []}
                maxTasks={health.summary.totalTasks}
                forecastColor={statusMeta.stroke}
              />
            </div>

            <div className="rounded-lg border border-neutral-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                  <Users className="h-4 w-4 text-neutral-500" /> Team Workload
                </h3>
                <span className="text-xs text-neutral-500">Open vs done</span>
              </div>

              {health.memberWorkload?.length ? (
                <div className="space-y-3.5">
                  {health.memberWorkload.map((member) => {
                    const denom = Math.max(member.total, 1);
                    const donePct = (member.completed / denom) * 100;
                    const progressPct = (member.inProgress / denom) * 100;
                    const todoPct = (member.todo / denom) * 100;

                    return (
                      <div key={member.userId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-medium text-neutral-800">
                              {member.name}
                            </span>
                            {member.isOverloaded ? (
                              <span className="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                Bottleneck
                              </span>
                            ) : null}
                          </div>
                          <span className="shrink-0 text-neutral-500">
                            {member.completed}/{member.total} done
                            {member.overdue > 0 ? ` · ${member.overdue} late` : ''}
                          </span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                          {donePct > 0 ? (
                            <div
                              style={{ width: `${donePct}%` }}
                              className="bg-emerald-500"
                              title={`Completed: ${member.completed}`}
                            />
                          ) : null}
                          {progressPct > 0 ? (
                            <div
                              style={{ width: `${progressPct}%` }}
                              className="bg-indigo-500"
                              title={`In Progress / Review: ${member.inProgress}`}
                            />
                          ) : null}
                          {todoPct > 0 ? (
                            <div
                              style={{ width: `${todoPct}%` }}
                              className="bg-neutral-300"
                              title={`To Do: ${member.todo}`}
                            />
                          ) : null}
                        </div>
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap items-center gap-3 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" /> Done
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-indigo-500" /> Active
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-neutral-300" /> To Do
                    </span>
                  </div>
                </div>
              ) : (
                <p className="py-10 text-center text-xs text-neutral-500">
                  No assigned tasks yet.
                </p>
              )}
            </div>
          </div>
        </>
      ) : null}
    </Card>
  );
}