import { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  CheckCircle2,
  FolderKanban,
  MoveRight,
  Pencil,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';

const ACTION_META = {
  project_created: { icon: FolderKanban, badge: 'bg-indigo-50 text-indigo-700' },
  project_updated: { icon: Pencil, badge: 'bg-neutral-100 text-neutral-700' },
  project_archived: { icon: Archive, badge: 'bg-amber-50 text-amber-800' },
  project_restored: { icon: RotateCcw, badge: 'bg-emerald-50 text-emerald-700' },
  member_added: { icon: UserPlus, badge: 'bg-indigo-50 text-indigo-700' },
  member_role_updated: { icon: Shield, badge: 'bg-amber-50 text-amber-800' },
  task_created: { icon: PlusCircle, badge: 'bg-neutral-100 text-neutral-800' },
  task_moved: { icon: MoveRight, badge: 'bg-indigo-50 text-indigo-700' },
  task_completed: { icon: CheckCircle2, badge: 'bg-emerald-50 text-emerald-700' },
  task_reopened: { icon: RotateCcw, badge: 'bg-amber-50 text-amber-800' },
  task_updated: { icon: Pencil, badge: 'bg-neutral-100 text-neutral-700' },
  task_deleted: { icon: Trash2, badge: 'bg-rose-50 text-rose-600' },
};

const TARGET_FILTERS = [
  { value: '', label: 'All' },
  { value: 'task', label: 'Tasks' },
  { value: 'member', label: 'Team' },
  { value: 'project', label: 'Project' },
];

const formatRelativeTime = (isoValue) => {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export default function ActivityFeedPanel({ projects }) {
  const { token } = useAuth();
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?._id || '');
  const [targetType, setTargetType] = useState('');
  const [limit, setLimit] = useState(15);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const activeProjectId = projects.some((p) => p._id === selectedProjectId)
    ? selectedProjectId
    : projects[0]?._id || '';

  useEffect(() => {
    let active = true;
    if (!token || !activeProjectId) return () => { active = false; };

    const fetchActivity = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await projectService.getActivity(activeProjectId, token, {
          limit,
          targetType,
        });
        if (active) {
          setItems(data.items || []);
          setTotal(data.total || 0);
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchActivity();
    return () => { active = false; };
  }, [token, activeProjectId, limit, targetType, refreshTick]);

  if (!projects.length) return null;

  return (
    <Card className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-neutral-900">
            <Activity className="h-5 w-5 text-neutral-500" />
            Team Activity Log
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Recent task moves, completions, team changes, and board updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select project for activity log"
            value={activeProjectId}
            onChange={(event) => {
              setSelectedProjectId(event.target.value);
              setLimit(15);
            }}
            className="h-9 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
          >
            {projects.map((project) => (
              <option key={project._id} value={project._id}>
                {project.title}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRefreshTick((tick) => tick + 1)}
            disabled={loading}
          >
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-neutral-200 bg-neutral-50 p-0.5 text-xs">
          {TARGET_FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              onClick={() => {
                setTargetType(filter.value);
                setLimit(15);
              }}
              className={`rounded px-2.5 py-1 font-medium transition ${
                targetType === filter.value
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-neutral-500">
          Showing {items.length} of {total} event{total === 1 ? '' : 's'}
        </span>
      </div>

      {error ? (
        <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {loading && !items.length ? (
        <p role="status" className="py-8 text-center text-sm text-neutral-500">
          Loading activity…
        </p>
      ) : !items.length ? (
        <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 py-10 text-center">
          <Activity className="mx-auto h-7 w-7 text-neutral-300" />
          <p className="mt-2 text-sm font-medium text-neutral-700">No activity recorded yet</p>
          <p className="mt-1 text-xs text-neutral-500">
            Create, move, or complete tasks on this project to populate the team timeline.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-neutral-100">
          {items.map((entry) => {
            const meta = ACTION_META[entry.action] || {
              icon: Activity,
              badge: 'bg-neutral-100 text-neutral-600',
            };
            const Icon = meta.icon;
            const actorName = entry.actor?.name || 'Team member';

            return (
              <div key={entry._id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.badge}`}
                >
                  <Icon className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-sm text-neutral-700">
                    <span className="font-semibold text-neutral-900">{actorName}</span>{' '}
                    {entry.summary}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-400">
                    {formatRelativeTime(entry.createdAt)}
                    {entry.actor?.role ? ` · ${entry.actor.role}` : ''}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {items.length < total ? (
        <div className="flex justify-center border-t border-neutral-100 pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => setLimit((current) => Math.min(100, current + 20))}
          >
            {loading ? 'Loading…' : 'Load more activity'}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}