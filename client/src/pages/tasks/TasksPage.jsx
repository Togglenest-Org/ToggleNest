import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Flag,
  Pencil,
  Plus,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import PageLayout from '../../components/layout/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';

const emptyForm = {
  title: '',
  description: '',
  projectId: '',
  sprint: '',
  priority: 'medium',
  dueDate: '',
  assignedTo: [],
};

const priorityVariant = (priority) => {
  if (priority === 'high' || priority === 'urgent') return 'danger';
  if (priority === 'medium') return 'warning';
  return 'default';
};

const formatDate = (date) => {
  if (!date) return 'No due date';
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? 'No due date' : parsed.toLocaleDateString();
};

export default function TasksPage() {
  const { token, user, role: globalRole } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filterProjectId, setFilterProjectId] = useState('');
  const [filterSprint, setFilterSprint] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    let active = true;
    if (!token) return () => { active = false; };

    const loadData = async () => {
      setLoading(true);
      try {
        const [loadedTasks, loadedProjects] = await Promise.all([
          taskService.list(token),
          projectService.list(token),
        ]);
        if (active) {
          setTasks(loadedTasks);
          setProjects(loadedProjects);
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadData();
    return () => { active = false; };
  }, [token]);

  const getProjectRole = (project) => {
    if (!project) return 'member';
    if (globalRole === 'admin') return 'admin';
    if (project.currentUserRole) return project.currentUserRole;
    const ownerId = project.owner?._id || project.owner;
    return String(ownerId) === String(user?._id) ? 'owner' : 'member';
  };

  const canManageProject = (project) =>
    ['admin', 'owner', 'lead'].includes(getProjectRole(project));

  const isAssignedToUser = (task) =>
    (task.assignedTo || []).some(
      (member) => String(member._id || member) === String(user?._id),
    );

  const selectedProject = projects.find((project) => project._id === form.projectId);
  const canManageSelectedProject = canManageProject(selectedProject);
  const selectedProjectSprints = selectedProject?.sprints || [];

  const filterProject = projects.find((project) => project._id === filterProjectId);
  const availableFilterSprints = useMemo(() => {
    if (filterProject) {
      return (filterProject.sprints || []).map((sprint) => sprint.name);
    }
    const names = new Set();
    projects.forEach((project) => {
      (project.sprints || []).forEach((sprint) => names.add(sprint.name));
    });
    tasks.forEach((task) => {
      if (task.sprint) names.add(task.sprint);
    });
    return Array.from(names);
  }, [filterProject, projects, tasks]);

  const filteredTasks = useMemo(
    () =>
      tasks.filter((task) => {
        const taskProjectId = String(task.project?._id || task.project || '');
        if (filterProjectId && taskProjectId !== filterProjectId) return false;
        if (filterSprint === '__none__' && task.sprint) return false;
        if (filterSprint && filterSprint !== '__none__' && task.sprint !== filterSprint) {
          return false;
        }
        return true;
      }),
    [tasks, filterProjectId, filterSprint],
  );

  const pageError = error || (!token ? 'Sign in to view your tasks.' : '');

  const openCreateDialog = () => {
    const defaultProjectId = filterProjectId || projects[0]?._id || '';
    const defaultProject = projects.find((p) => p._id === defaultProjectId);
    const defaultSprint =
      filterSprint &&
      filterSprint !== '__none__' &&
      defaultProject?.sprints?.some((s) => s.name === filterSprint)
        ? filterSprint
        : '';

    setEditingTask(null);
    setForm({
      ...emptyForm,
      projectId: defaultProjectId,
      sprint: defaultSprint,
      assignedTo: user?._id ? [user._id] : [],
    });
    setError('');
    setDialogOpen(true);
  };

  const openEditDialog = (task) => {
    setEditingTask(task);
    setForm({
      title: task.title || '',
      description: task.description || '',
      projectId: String(task.project?._id || task.project || ''),
      sprint: task.sprint || '',
      priority: task.priority || 'medium',
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : '',
      assignedTo: (task.assignedTo || []).map((member) => String(member._id || member)),
    });
    setError('');
    setDialogOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.projectId) {
      setError('Create a project before adding tasks.');
      return;
    }

    const canAssignOthers = canManageSelectedProject;
    const effectiveAssignees = canAssignOthers
      ? form.assignedTo
      : user?._id
        ? [user._id]
        : [];

    if (!editingTask && !effectiveAssignees.length) {
      setError('Select at least one team member to assign this task.');
      return;
    }
    if (editingTask && canAssignOthers && !effectiveAssignees.length) {
      setError('Select at least one team member to assign this task.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      sprint: form.sprint.trim(),
      priority: form.priority,
      dueDate: form.dueDate || null,
    };

    if (!editingTask) {
      payload.projectId = form.projectId;
      payload.assignedTo = effectiveAssignees;
    } else if (canAssignOthers) {
      payload.assignedTo = effectiveAssignees;
    }

    try {
      if (editingTask) {
        const updated = await taskService.update(editingTask._id, payload, token);
        setTasks((current) =>
          current.map((task) => (task._id === updated._id ? updated : task)),
        );
        setNotice('Task updated.');
      } else {
        const created = await taskService.create(payload, token);
        setTasks((current) => [created, ...current]);
        setNotice('Task created.');
      }
      setDialogOpen(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleTask = async (task) => {
    const isDone = Boolean(task.isCompleted || task.column === 'Done');
    setTogglingId(task._id);
    setError('');
    setNotice('');
    try {
      const updated = await taskService.update(
        task._id,
        { isCompleted: !isDone },
        token,
      );
      setTasks((current) =>
        current.map((item) => (item._id === updated._id ? updated : item)),
      );
      setNotice(!isDone ? `Marked “${task.title}” as complete.` : `Reopened “${task.title}”.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setTogglingId('');
    }
  };

  const handleDelete = async (task) => {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return;
    setError('');
    setNotice('');
    try {
      await taskService.remove(task._id, token);
      setTasks((current) => current.filter((item) => item._id !== task._id));
      setNotice('Task deleted.');
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return (
    <PageLayout>
      <div className="space-y-8">
        <PageHeader
          eyebrow="Tasks"
          title="Team backlog"
          description="Assign tasks to sprints, track completions, and keep team workloads clear."
          actions={
            projects.length ? (
              <Button onClick={openCreateDialog}>
                <Plus className="mr-1.5 h-4 w-4" /> Create task
              </Button>
            ) : null
          }
        />

        {projects.length ? (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-medium text-neutral-600">
              Project
              <select
                value={filterProjectId}
                onChange={(event) => {
                  setFilterProjectId(event.target.value);
                  setFilterSprint('');
                }}
                className="h-9 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
              >
                <option value="">All projects</option>
                {projects.map((project) => (
                  <option key={project._id} value={project._id}>
                    {project.title}
                  </option>
                ))}
              </select>
            </label>

            {availableFilterSprints.length ? (
              <label className="flex items-center gap-2 text-sm font-medium text-neutral-600">
                Sprint
                <select
                  value={filterSprint}
                  onChange={(event) => setFilterSprint(event.target.value)}
                  className="h-9 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                >
                  <option value="">All sprints</option>
                  <option value="__none__">No sprint (Backlog)</option>
                  {availableFilterSprints.map((sprintName) => (
                    <option key={sprintName} value={sprintName}>
                      {sprintName}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}

        {pageError && !dialogOpen ? (
          <p role="alert" className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {pageError}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </p>
        ) : null}

        {loading && token ? (
          <p role="status" className="text-sm text-neutral-500">Loading tasks…</p>
        ) : filteredTasks.length === 0 ? (
          <Card className="py-12 text-center">
            <CheckSquare className="mx-auto h-8 w-8 text-neutral-400" />
            <h2 className="mt-3 font-semibold text-neutral-900">
              {tasks.length ? 'No tasks match this filter' : 'No tasks yet'}
            </h2>
            {projects.length ? (
              <>
                <p className="mt-1 text-sm text-neutral-500">
                  {tasks.length
                    ? 'Try switching the project or sprint filter, or add a new task.'
                    : 'Create a task to start tracking work.'}
                </p>
                <Button className="mt-5" onClick={openCreateDialog}>
                  <Plus className="mr-1.5 h-4 w-4" /> Create task
                </Button>
              </>
            ) : (
              <p className="mt-1 text-sm text-neutral-500">
                Create a <Link to="/projects" className="font-medium text-neutral-900 underline">project</Link> first, then add tasks to it.
              </p>
            )}
          </Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {filteredTasks.map((task) => {
              const isDone = Boolean(task.isCompleted || task.column === 'Done');
              const taskProjectId = String(task.project?._id || task.project || '');
              const taskProject = projects.find((project) => project._id === taskProjectId);
              const projectTitle = task.project?.title || taskProject?.title || 'Project';
              const canManage = canManageProject(taskProject);
              const canEdit = canManage || isAssignedToUser(task);
              const isToggling = togglingId === task._id;
              const assignee =
                task.assignedTo?.map((member) => member.name).filter(Boolean).join(', ') ||
                'Unassigned';

              return (
                <Card key={task._id} className="transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <button
                        type="button"
                        disabled={!canEdit || isToggling}
                        onClick={() => toggleTask(task)}
                        title={
                          canEdit
                            ? isDone
                              ? 'Reopen task'
                              : 'Mark task complete'
                            : 'Only assigned members or managers can complete this task'
                        }
                        aria-label={isDone ? `Reopen ${task.title}` : `Mark ${task.title} as complete`}
                        aria-pressed={isDone}
                        className="mt-0.5 shrink-0 rounded text-neutral-400 transition hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isDone ? (
                          <CheckSquare className="h-5 w-5 text-emerald-600" />
                        ) : (
                          <Square className="h-5 w-5" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className={`font-semibold ${isDone ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
                            {task.title}
                          </h2>
                          {task.sprint ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                              <Flag className="h-3 w-3" />
                              {task.sprint}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm text-neutral-500">
                          {projectTitle} · {task.column || 'To Do'} · Due{' '}
                          <span className="font-medium text-neutral-700">{formatDate(task.dueDate)}</span>
                        </p>
                        {task.description ? (
                          <p className="mt-2 line-clamp-2 text-sm text-neutral-500">{task.description}</p>
                        ) : null}
                      </div>
                    </div>
                    <Badge variant={priorityVariant(task.priority)}>{task.priority}</Badge>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-4">
                    <span className="text-sm text-neutral-500">
                      Assigned to {assignee}
                      {isDone && task.completedAt ? (
                        <span className="ml-2 text-xs text-emerald-600">
                          · Completed {formatDate(task.completedAt)}
                        </span>
                      ) : null}
                    </span>

                    {canEdit ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={() => toggleTask(task)}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                            isDone
                              ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <RotateCcw className="h-3 w-3" /> Reopen
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Mark complete
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditDialog(task)}
                          className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2.5 py-1.5 text-xs text-neutral-700 transition hover:bg-neutral-200"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => handleDelete(task)}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-600 transition hover:bg-rose-100"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {dialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-dialog-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 id="task-dialog-title" className="text-lg font-semibold text-neutral-900">
              {editingTask ? 'Edit task' : 'Create task'}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              {editingTask ? 'Update the task details below.' : 'Add a task to one of your projects.'}
            </p>
            {error ? <p role="alert" className="mt-4 text-sm text-rose-600">{error}</p> : null}
            <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
              <label className="block text-sm font-medium text-neutral-700">
                Task name
                <input
                  autoFocus
                  required
                  maxLength={200}
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="mt-1.5 flex h-10 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-neutral-700">
                  Project
                  <select
                    required
                    disabled={Boolean(editingTask)}
                    value={form.projectId}
                    onChange={(event) => {
                      const projectId = event.target.value;
                      const project = projects.find((item) => item._id === projectId);
                      const isMember = project?.members?.some(
                        (member) => String(member._id || member) === String(user?._id),
                      );
                      setForm((current) => ({
                        ...current,
                        projectId,
                        sprint: '',
                        assignedTo: isMember && user?._id ? [user._id] : [],
                      }));
                    }}
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 disabled:bg-neutral-50 disabled:text-neutral-500"
                  >
                    <option value="" disabled>Select a project</option>
                    {projects.map((project) => (
                      <option key={project._id} value={project._id}>{project.title}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-neutral-700">
                  Sprint
                  <select
                    value={form.sprint}
                    onChange={(event) => setForm((current) => ({ ...current, sprint: event.target.value }))}
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  >
                    <option value="">No sprint (Backlog)</option>
                    {selectedProjectSprints.map((sprint) => (
                      <option key={sprint._id || sprint.name} value={sprint.name}>
                        {sprint.name}
                      </option>
                    ))}
                    {form.sprint && !selectedProjectSprints.some((s) => s.name === form.sprint) ? (
                      <option value={form.sprint}>{form.sprint}</option>
                    ) : null}
                  </select>
                </label>
              </div>

              {!selectedProjectSprints.length ? (
                <p className="text-xs text-neutral-500">
                  No sprints configured for this project yet — add sprints from the Dashboard Project Health panel.
                </p>
              ) : null}

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-neutral-700">Assign to team members</legend>
                {canManageSelectedProject ? (
                  selectedProject?.members?.length ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {selectedProject.members.map((member) => {
                        const memberId = String(member._id || member);
                        return (
                          <label
                            key={memberId}
                            className="flex items-center gap-2 rounded-md border border-neutral-200 px-3 py-2 text-sm text-neutral-700"
                          >
                            <input
                              type="checkbox"
                              checked={form.assignedTo.includes(memberId)}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  assignedTo: event.target.checked
                                    ? [...new Set([...current.assignedTo, memberId])]
                                    : current.assignedTo.filter((id) => id !== memberId),
                                }))
                              }
                              className="h-4 w-4 accent-neutral-900"
                            />
                            <span className="truncate">{member.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-neutral-500">Add members to this project from Teams to assign them.</p>
                  )
                ) : (
                  <p className="rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                    {editingTask
                      ? 'Only project owners, leads, or admins can reassign tasks.'
                      : 'As a team member, new tasks you create are automatically assigned to you.'}
                  </p>
                )}
              </fieldset>

              <label className="block text-sm font-medium text-neutral-700">
                Description
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  className="mt-1.5 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-neutral-700">
                  Priority
                  <select
                    value={form.priority}
                    onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
                <label className="block text-sm font-medium text-neutral-700">
                  Due date
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))}
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving || projects.length === 0}>
                  {saving ? 'Saving…' : editingTask ? 'Save changes' : 'Create task'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </PageLayout>
  );
}