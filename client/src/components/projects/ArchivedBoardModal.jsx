import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  CheckCircle2,
  Flag,
  Lock,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import Badge from '../ui/Badge';
import Button from '../ui/Button';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const defaultColumns = ['To Do', 'In Progress', 'In Review', 'Done'];

const priorityVariant = (priority) => {
  if (priority === 'high' || priority === 'urgent') return 'danger';
  if (priority === 'medium') return 'warning';
  return 'default';
};

const formatDate = (value, fallback = 'Not set') => {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toLocaleDateString();
};

export default function ArchivedBoardModal({
  project,
  token,
  onClose,
  onRestore,
  canRestore = false,
  restoring = false,
}) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(Boolean(project?._id && token));
  const [error, setError] = useState('');
  const [selectedSprint, setSelectedSprint] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);

  useEffect(() => {
    if (!project?._id || !token) return undefined;
    let active = true;

    const loadTasks = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`${API_BASE}/tasks/${project._id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || 'Failed to load archived board tasks');
        }
        if (active) {
          setTasks(Array.isArray(data) ? data : []);
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadTasks();
    return () => { active = false; };
  }, [project?._id, token]);

  const projectSprints = project?.sprints || [];

  const filteredTasks = useMemo(
    () =>
      tasks.filter((task) => {
        if (selectedSprint === '__none__') return !task.sprint;
        if (selectedSprint) return task.sprint === selectedSprint;
        return true;
      }),
    [tasks, selectedSprint],
  );

  const columns = useMemo(() => {
    const baseTitles = project?.columns?.length ? project.columns : defaultColumns;
    const titles = [...baseTitles];
    const map = new Map(titles.map((title) => [title, []]));

    for (const task of filteredTasks) {
      const col = task.column || 'To Do';
      if (!map.has(col)) {
        titles.push(col);
        map.set(col, []);
      }
      map.get(col).push(task);
    }

    return titles.map((title) => ({
      id: title,
      title,
      tasks: map.get(title) || [],
    }));
  }, [project, filteredTasks]);

  if (!project) return null;

  const completedCount = filteredTasks.filter(
    (task) => task.isCompleted || task.column === 'Done',
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !restoring) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="archived-board-title"
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="archived-board-title"
                className="truncate text-lg font-semibold text-neutral-900"
              >
                {project.title}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                <Lock className="h-3 w-3" /> Archived · Read-only
              </span>
            </div>
            {project.description ? (
              <p className="mt-1 text-sm text-neutral-600">{project.description}</p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {canRestore && onRestore ? (
              <Button
                type="button"
                disabled={restoring}
                onClick={() => onRestore(project)}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                {restoring ? 'Restoring…' : 'Restore Board'}
              </Button>
            ) : null}
            <button
              type="button"
              aria-label="Close archived board"
              disabled={restoring}
              onClick={onClose}
              className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Read-only notice + metadata */}
        <div className="border-b border-neutral-200 bg-neutral-50 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-amber-800">
                <Archive className="h-3.5 w-3.5" />
                Archived {formatDate(project.archivedAt, 'recently')}
                {project.archivedBy?.name ? ` by ${project.archivedBy.name}` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {completedCount} / {filteredTasks.length} tasks completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-neutral-500" />
                {project.members?.length || 0} member(s)
              </span>
              {project.targetEndDate ? (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-neutral-500" />
                  Target: {formatDate(project.targetEndDate)}
                </span>
              ) : null}
            </div>

            {projectSprints.length > 0 ? (
              <label className="flex items-center gap-2 font-medium text-neutral-700">
                Sprint
                <select
                  value={selectedSprint}
                  onChange={(event) => setSelectedSprint(event.target.value)}
                  className="h-8 rounded-md border border-neutral-200 bg-white px-2.5 text-xs text-neutral-900 outline-none"
                >
                  <option value="">All sprints</option>
                  <option value="__none__">No sprint</option>
                  {projectSprints.map((sprint) => (
                    <option key={sprint._id || sprint.name} value={sprint.name}>
                      {sprint.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </div>

        {/* Board body */}
        <div className="flex-1 overflow-y-auto p-5">
          {error ? (
            <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          ) : loading ? (
            <p role="status" className="py-10 text-center text-sm text-neutral-500">
              Loading archived tasks…
            </p>
          ) : filteredTasks.length === 0 ? (
            <p className="py-10 text-center text-sm text-neutral-500">
              No tasks found in this archived board{selectedSprint ? ' for the selected sprint' : ''}.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {columns.map((column) => (
                <div
                  key={column.id}
                  className="rounded-lg border border-neutral-200 bg-neutral-50 p-3"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <h3 className="text-sm font-semibold text-neutral-800">{column.title}</h3>
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-neutral-200 text-[11px] font-semibold text-neutral-600">
                      {column.tasks.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {column.tasks.map((task) => {
                      const isDone = Boolean(task.isCompleted || task.column === 'Done');
                      return (
                        <button
                          key={task._id}
                          type="button"
                          onClick={() => setSelectedTask(task)}
                          className="w-full rounded-md border border-neutral-200 bg-white p-3.5 text-left shadow-sm transition hover:border-neutral-300 hover:shadow"
                        >
                          <h4
                            className={`text-sm font-semibold ${
                              isDone ? 'text-neutral-400 line-through' : 'text-neutral-900'
                            }`}
                          >
                            {task.title}
                          </h4>

                          {task.sprint ? (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                              <Flag className="h-2.5 w-2.5" />
                              {task.sprint}
                            </span>
                          ) : null}

                          {task.description ? (
                            <p className="mt-1 line-clamp-2 text-xs text-neutral-500">
                              {task.description}
                            </p>
                          ) : null}

                          <p className="mt-1.5 text-xs text-neutral-500">
                            {task.assignedTo
                              ?.map((member) => member.name)
                              .filter(Boolean)
                              .join(', ') || 'Unassigned'}
                          </p>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <Badge
                              variant={priorityVariant(task.priority)}
                              className="px-2 py-0.5 text-[11px]"
                            >
                              {task.priority}
                            </Badge>
                            <span className="text-[11px] text-neutral-400">
                              {formatDate(task.dueDate, 'No due date')}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Read-only Task Details overlay */}
      {selectedTask ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedTask(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-neutral-900">Task Details</h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  <Lock className="h-3 w-3" /> Read-only
                </span>
              </div>
              <button
                type="button"
                aria-label="Close task details"
                onClick={() => setSelectedTask(null)}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <h4 className="text-xl font-semibold text-neutral-900">{selectedTask.title}</h4>
                <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-600">
                  {selectedTask.description || 'No description added.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 p-4 text-sm">
                <div>
                  <p className="text-xs text-neutral-500">Status</p>
                  <p className="mt-1 font-medium text-neutral-800">{selectedTask.column}</p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500">Priority</p>
                  <p className="mt-1 font-medium text-neutral-800">{selectedTask.priority}</p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500">Sprint</p>
                  <p className="mt-1 font-medium text-neutral-800">
                    {selectedTask.sprint || 'No sprint'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500">Due date</p>
                  <p className="mt-1 font-medium text-neutral-800">
                    {formatDate(selectedTask.dueDate, 'No due date')}
                  </p>
                </div>
                {selectedTask.completedAt ? (
                  <div className="col-span-2">
                    <p className="text-xs text-neutral-500">Completed on</p>
                    <p className="mt-1 font-medium text-emerald-700">
                      {formatDate(selectedTask.completedAt)}
                    </p>
                  </div>
                ) : null}
              </div>

              <div>
                <p className="text-xs text-neutral-500">Assigned members</p>
                {selectedTask.assignedTo?.length ? (
                  <ul className="mt-1.5 space-y-1 text-sm text-neutral-800">
                    {selectedTask.assignedTo.map((member) => (
                      <li key={member._id || member}>
                        {member.name || 'Team member'}
                        {member.email ? (
                          <span className="ml-1.5 text-xs text-neutral-500">({member.email})</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-neutral-600">Unassigned</p>
                )}
              </div>

              {selectedTask.tags?.length ? (
                <div>
                  <p className="text-xs text-neutral-500">Tags</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedTask.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-700"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <p className="border-t border-neutral-100 pt-3 text-xs text-amber-800">
                Restore this board to edit details, move tasks, or reassign members.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}