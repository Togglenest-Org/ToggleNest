import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Flag,
  GripVertical,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import PageLayout from '../../components/layout/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const defaultColumns = ['To Do', 'In Progress', 'In Review', 'Done'];
const emptyForm = {
  title: '',
  description: '',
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

export default function KanbanPage() {
  const { token, user, role: globalRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [archivedBoard, setArchivedBoard] = useState({ project: null, tasks: [] });
  const [selectedSprint, setSelectedSprint] = useState('');
  const [loading, setLoading] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activeColumn, setActiveColumn] = useState('To Do');
  const [form, setForm] = useState(emptyForm);
  const [selectedTask, setSelectedTask] = useState(null);
  const [isEditingTask, setIsEditingTask] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    dueDate: '',
    sprint: '',
    assignedTo: [],
  });

  useEffect(() => {
    let active = true;
    if (!token) return () => { active = false; };

    const loadBoard = async () => {
      setLoading(true);
      try {
        const [loadedProjects, loadedTasks] = await Promise.all([
          projectService.list(token),
          taskService.list(token),
        ]);
        if (active) {
          setProjects(loadedProjects);
          setTasks(loadedTasks);
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadBoard();
    return () => { active = false; };
  }, [token]);

  const requestedProjectId = searchParams.get('projectId');
  const isRequestedActive = projects.some((project) => project._id === requestedProjectId);

  // If navigated directly to an archived project (?projectId=...), fetch it read-only
  useEffect(() => {
    if (!token || loading || !requestedProjectId || isRequestedActive) return undefined;
    let active = true;

    const loadArchivedBoard = async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [projectRes, tasksRes] = await Promise.all([
          fetch(`${API_BASE}/projects/${requestedProjectId}`, { headers }),
          fetch(`${API_BASE}/tasks/${requestedProjectId}`, { headers }),
        ]);

        if (!projectRes.ok || !tasksRes.ok) return;
        const [projectData, tasksData] = await Promise.all([
          projectRes.json(),
          tasksRes.json(),
        ]);

        if (active) {
          setArchivedBoard({
            project: projectData,
            tasks: Array.isArray(tasksData) ? tasksData : [],
          });
        }
      } catch {
        // Ignore if user does not have access or ID is invalid
      }
    };

    loadArchivedBoard();
    return () => { active = false; };
  }, [token, loading, requestedProjectId, isRequestedActive]);

  const activeArchivedProject =
    !isRequestedActive && archivedBoard.project?._id === requestedProjectId
      ? archivedBoard.project
      : null;

  const selectedProject = isRequestedActive
    ? projects.find((project) => project._id === requestedProjectId)
    : activeArchivedProject || projects[0] || null;

  const selectedProjectId = selectedProject?._id || '';
  const isArchivedBoard = Boolean(selectedProject?.isArchived);
  const projectSprints = selectedProject?.sprints || [];

  const activeSprintFilter =
    selectedSprint === '__none__' ||
    projectSprints.some((sprint) => sprint.name === selectedSprint)
      ? selectedSprint
      : '';

  const ownerId = selectedProject?.owner?._id || selectedProject?.owner;
  const effectiveProjectRole =
    globalRole === 'admin'
      ? 'admin'
      : selectedProject?.currentUserRole ||
        (String(ownerId) === String(user?._id) ? 'owner' : 'member');
  const canManageProject = ['admin', 'owner', 'lead'].includes(effectiveProjectRole);

  const isAssignedToUser = (task) =>
    (task.assignedTo || []).some(
      (member) => String(member._id || member) === String(user?._id),
    );

  const canEditSelectedTask =
    !isArchivedBoard && selectedTask
      ? canManageProject || isAssignedToUser(selectedTask)
      : false;

  const boardTasksSource = activeArchivedProject ? archivedBoard.tasks : tasks;

  const projectTasks = useMemo(
    () =>
      boardTasksSource.filter((task) => {
        if (String(task.project?._id || task.project) !== selectedProjectId) return false;
        if (activeSprintFilter === '__none__') return !task.sprint;
        if (activeSprintFilter) return task.sprint === activeSprintFilter;
        return true;
      }),
    [boardTasksSource, selectedProjectId, activeSprintFilter],
  );

  const baseTitles = selectedProject?.columns?.length ? selectedProject.columns : defaultColumns;
  const titles = [...baseTitles];
  const tasksByColumn = new Map(titles.map((title) => [title, []]));

  for (const task of projectTasks) {
    const col = task.column || 'To Do';
    if (!tasksByColumn.has(col)) {
      titles.push(col);
      tasksByColumn.set(col, []);
    }
    tasksByColumn.get(col).push(task);
  }

  const columns = titles.map((title) => ({
    id: title,
    title,
    tasks: tasksByColumn.get(title) || [],
  }));

  const openTaskDialog = (columnTitle) => {
    if (isArchivedBoard) return;
    setActiveColumn(columnTitle);
    setForm({
      ...emptyForm,
      sprint: activeSprintFilter && activeSprintFilter !== '__none__' ? activeSprintFilter : '',
      assignedTo: user?._id ? [user._id] : [],
    });
    setError('');
    setDialogOpen(true);
  };

  const handleCreateTask = async (event) => {
    event.preventDefault();
    if (isArchivedBoard) return;
    if (!selectedProjectId) {
      setError('Create a project before adding tasks.');
      return;
    }

    const effectiveAssignees = canManageProject
      ? form.assignedTo
      : user?._id
        ? [user._id]
        : [];

    if (!effectiveAssignees.length) {
      setError('Select at least one team member to assign this task.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const created = await taskService.create(
        {
          title: form.title.trim(),
          description: form.description.trim(),
          projectId: selectedProjectId,
          sprint: form.sprint.trim(),
          priority: form.priority,
          dueDate: form.dueDate || null,
          column: activeColumn,
          assignedTo: effectiveAssignees,
        },
        token,
      );
      setTasks((current) => [created, ...current]);
      setDialogOpen(false);
      setNotice('Task added to the board.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const openTaskDetails = (task) => {
    setSelectedTask(task);
    setIsEditingTask(false);
    setTaskForm({
      title: task.title || '',
      description: task.description || '',
      priority: task.priority || 'medium',
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : '',
      sprint: task.sprint || '',
      assignedTo: (task.assignedTo || []).map((member) => String(member._id || member)),
    });
    setError('');
  };

  const handleSaveTask = async (event) => {
    event.preventDefault();
    if (!selectedTask || !canEditSelectedTask || isArchivedBoard) return;

    const payload = {
      title: taskForm.title.trim(),
      description: taskForm.description.trim(),
      priority: taskForm.priority,
      dueDate: taskForm.dueDate || null,
      sprint: taskForm.sprint.trim(),
    };

    // Only owners, leads, and admins are allowed by backend RBAC to change assignees
    if (canManageProject) {
      payload.assignedTo = taskForm.assignedTo;
    }

    setSaving(true);
    setError('');
    try {
      const updated = await taskService.update(selectedTask._id, payload, token);
      setTasks((current) =>
        current.map((task) => (task._id === updated._id ? updated : task)),
      );
      setSelectedTask(updated);
      setTaskForm((current) => ({
        ...current,
        assignedTo: (updated.assignedTo || []).map((member) => String(member._id || member)),
      }));
      setIsEditingTask(false);
      setNotice('Task updated successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!selectedTask || !canManageProject || isArchivedBoard) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete "${selectedTask.title}"?`,
    );
    if (!confirmed) return;

    setSaving(true);
    setError('');
    try {
      await taskService.remove(selectedTask._id, token);
      setTasks((current) =>
        current.filter((task) => task._id !== selectedTask._id),
      );
      setSelectedTask(null);
      setIsEditingTask(false);
      setNotice('Task deleted successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (event, task) => {
    event.stopPropagation();
    if (isArchivedBoard) return;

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
      setNotice(!isDone ? `Completed “${task.title}”.` : `Reopened “${task.title}”.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setTogglingId('');
    }
  };

  const onDragEnd = async (result) => {
    if (isArchivedBoard || !result.destination) return;
    const { source, destination, draggableId } = result;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const movedTask = tasks.find((task) => task._id === draggableId);
    if (!movedTask) return;

    const nextTasks = [...tasks];
    const oldIndex = nextTasks.findIndex((task) => task._id === draggableId);
    nextTasks.splice(oldIndex, 1);
    const destinationColumnTasks =
      columns.find((column) => column.id === destination.droppableId)?.tasks || [];
    const targetTask = destinationColumnTasks.filter((task) => task._id !== draggableId)[
      destination.index
    ];
    let insertIndex = targetTask ? nextTasks.findIndex((task) => task._id === targetTask._id) : -1;
    if (insertIndex < 0) {
      nextTasks.forEach((task, index) => {
        if (
          String(task.project?._id || task.project) === selectedProjectId &&
          task.column === destination.droppableId
        ) {
          insertIndex = index + 1;
        }
      });
    }
    if (insertIndex < 0) insertIndex = nextTasks.length;

    const updatedTask = {
      ...movedTask,
      column: destination.droppableId,
      isCompleted: destination.droppableId === 'Done',
    };
    nextTasks.splice(insertIndex, 0, updatedTask);

    if (source.droppableId !== destination.droppableId) {
      try {
        const savedTask = await taskService.update(
          draggableId,
          { column: destination.droppableId },
          token,
        );
        nextTasks[insertIndex] = savedTask;
      } catch (requestError) {
        setError(requestError.message);
        return;
      }
    }
    setError('');
    setTasks(nextTasks);
  };

  const pageError = error || (!token ? 'Sign in to use the Kanban board.' : '');
  const selectableProjects = activeArchivedProject
    ? [activeArchivedProject, ...projects]
    : projects;

  return (
    <PageLayout>
      <div className="space-y-8">
        <PageHeader
          eyebrow={isArchivedBoard ? 'Archived Board' : 'Kanban'}
          title={isArchivedBoard ? `${selectedProject?.title} (Read-only)` : 'Workflow board'}
          description={
            isArchivedBoard
              ? 'Viewing an archived board. All tasks and details are readable; restore the board from Projects to make changes.'
              : 'Drag tasks between columns, click a card to view or edit details, or mark assigned tasks complete.'
          }
          actions={
            selectableProjects.length ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-medium text-neutral-600">
                  Project
                  <select
                    value={selectedProjectId}
                    onChange={(event) => {
                      const projectId = event.target.value;
                      setSelectedSprint('');
                      setSelectedTask(null);
                      setIsEditingTask(false);
                      setSearchParams({ projectId }, { replace: true });
                    }}
                    className="h-10 max-w-56 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  >
                    {selectableProjects.map((project) => (
                      <option key={project._id} value={project._id}>
                        {project.isArchived ? `${project.title} (Archived)` : project.title}
                      </option>
                    ))}
                  </select>
                </label>

                {projectSprints.length ? (
                  <label className="flex items-center gap-2 text-sm font-medium text-neutral-600">
                    Sprint
                    <select
                      value={activeSprintFilter}
                      onChange={(event) => setSelectedSprint(event.target.value)}
                      className="h-10 max-w-48 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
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
            ) : null
          }
        />

        {isArchivedBoard ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2">
              <Archive className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                This board is archived and read-only. Restore it in Projects to edit tasks, drag cards, or change assignees.
              </span>
            </div>
            <Link
              to="/projects"
              className="inline-flex items-center rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
            >
              Back to Projects
            </Link>
          </div>
        ) : null}

        {pageError ? (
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
          <p role="status" className="text-sm text-neutral-500">Loading board…</p>
        ) : !selectedProject ? (
          <div className="rounded-lg border border-neutral-200 bg-white p-8 text-center">
            <h2 className="font-semibold text-neutral-900">Create a project to start a board</h2>
            <p className="mt-1 text-sm text-neutral-500">Kanban tasks are organized inside projects.</p>
            <Link
              to="/projects"
              className="mt-4 inline-flex rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
            >
              Go to projects
            </Link>
          </div>
        ) : (
          <DragDropContext onDragEnd={onDragEnd}>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {columns.map((column) => (
                <Droppable key={column.id} droppableId={column.id} isDropDisabled={isArchivedBoard}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`rounded-lg border p-3 transition ${
                        snapshot.isDraggingOver
                          ? 'border-neutral-400 bg-neutral-100'
                          : 'border-neutral-200 bg-neutral-50'
                      }`}
                    >
                      <div className="mb-3 flex items-center justify-between px-1">
                        <h2 className="text-sm font-semibold text-neutral-800">{column.title}</h2>
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-neutral-200 text-[11px] font-semibold text-neutral-600">
                          {column.tasks.length}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {column.tasks.map((task, index) => {
                          const isDone = Boolean(task.isCompleted || task.column === 'Done');
                          const canEditTask =
                            !isArchivedBoard && (canManageProject || isAssignedToUser(task));
                          const isToggling = togglingId === task._id;

                          return (
                            <Draggable
                              key={task._id}
                              draggableId={task._id}
                              index={index}
                              isDragDisabled={!canEditTask}
                            >
                              {(dragProvided, dragSnapshot) => (
                                <div
                                  ref={dragProvided.innerRef}
                                  {...dragProvided.draggableProps}
                                  {...dragProvided.dragHandleProps}
                                  onClick={() => openTaskDetails(task)}
                                  className={`cursor-pointer rounded-md border bg-white p-3.5 shadow-sm transition ${
                                    dragSnapshot.isDragging
                                      ? 'border-neutral-900 shadow-lg'
                                      : 'border-neutral-200 hover:border-neutral-300 hover:shadow'
                                  }`}
                                >
                                  <div className="flex items-start gap-2">
                                    <GripVertical
                                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                                        canEditTask ? 'text-neutral-300' : 'text-neutral-200 opacity-40'
                                      }`}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <h3
                                        className={`text-sm font-semibold ${
                                          isDone ? 'text-neutral-400 line-through' : 'text-neutral-900'
                                        }`}
                                      >
                                        {task.title}
                                      </h3>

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
                                        {task.assignedTo?.map((member) => member.name).filter(Boolean).join(', ') ||
                                          'Unassigned'}
                                      </p>

                                      <div className="mt-3 flex items-center justify-between gap-2">
                                        <Badge
                                          variant={priorityVariant(task.priority)}
                                          className="px-2 py-0.5 text-[11px]"
                                        >
                                          {task.priority}
                                        </Badge>
                                        <span className="text-[11px] text-neutral-400">
                                          {formatDate(task.dueDate)}
                                        </span>
                                      </div>

                                      {canEditTask ? (
                                        <div className="mt-2.5 border-t border-neutral-100 pt-2">
                                          <button
                                            type="button"
                                            disabled={isToggling}
                                            onClick={(event) => handleToggleComplete(event, task)}
                                            className={`inline-flex w-full items-center justify-center gap-1 rounded px-2 py-1 text-xs font-medium transition disabled:opacity-50 ${
                                              isDone
                                                ? 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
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
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </Draggable>
                          );
                        })}
                        {provided.placeholder}
                      </div>

                      {!isArchivedBoard ? (
                        <button
                          type="button"
                          onClick={() => openTaskDialog(column.title)}
                          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-neutral-300 py-2 text-sm font-medium text-neutral-500 transition hover:border-neutral-400 hover:bg-white hover:text-neutral-800"
                        >
                          <Plus className="h-4 w-4" /> Add task
                        </button>
                      ) : null}
                    </div>
                  )}
                </Droppable>
              ))}
            </div>
          </DragDropContext>
        )}
      </div>

      {dialogOpen && !isArchivedBoard ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setDialogOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kanban-task-dialog-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 id="kanban-task-dialog-title" className="text-lg font-semibold text-neutral-900">
              Add task to {activeColumn}
            </h2>
            <p className="mt-1 text-sm text-neutral-500">Project: {selectedProject?.title}</p>
            {error ? <p role="alert" className="mt-4 text-sm text-rose-600">{error}</p> : null}
            <form className="mt-5 space-y-4" onSubmit={handleCreateTask}>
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

              <label className="block text-sm font-medium text-neutral-700">
                Sprint
                <select
                  value={form.sprint}
                  onChange={(event) => setForm((current) => ({ ...current, sprint: event.target.value }))}
                  className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                >
                  <option value="">No sprint (Backlog)</option>
                  {projectSprints.map((sprint) => (
                    <option key={sprint._id || sprint.name} value={sprint.name}>
                      {sprint.name}
                    </option>
                  ))}
                </select>
              </label>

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

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-neutral-700">Assign to team members</legend>
                {canManageProject ? (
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
                    As a team member, new tasks you create are automatically assigned to you.
                  </p>
                )}
              </fieldset>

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
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Add task'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {selectedTask ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setSelectedTask(null);
              setIsEditingTask(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-neutral-900">
                  {isEditingTask ? 'Edit Task' : 'Task Details'}
                </h2>
                {isArchivedBoard ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                    <Lock className="h-3 w-3" /> Read-only
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                aria-label="Close task details"
                disabled={saving}
                onClick={() => {
                  setSelectedTask(null);
                  setIsEditingTask(false);
                }}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error ? (
              <p role="alert" className="mt-3 text-sm text-rose-600">
                {error}
              </p>
            ) : null}

            {isEditingTask && !isArchivedBoard ? (
              <form onSubmit={handleSaveTask} className="mt-5 space-y-4">
                <label className="block text-sm font-medium text-neutral-700">
                  Task name
                  <input
                    required
                    maxLength={200}
                    value={taskForm.title}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, title: event.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  />
                </label>

                <label className="block text-sm font-medium text-neutral-700">
                  Description
                  <textarea
                    rows={4}
                    maxLength={1000}
                    value={taskForm.description}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, description: event.target.value }))
                    }
                    className="mt-1.5 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  />
                </label>

                <label className="block text-sm font-medium text-neutral-700">
                  Sprint
                  <select
                    value={taskForm.sprint}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, sprint: event.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  >
                    <option value="">No sprint</option>
                    {projectSprints.map((sprint) => (
                      <option key={sprint._id || sprint.name} value={sprint.name}>
                        {sprint.name}
                      </option>
                    ))}
                  </select>
                </label>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-neutral-700">
                    Assigned team members
                  </legend>
                  {canManageProject ? (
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
                                checked={taskForm.assignedTo.includes(memberId)}
                                onChange={(event) =>
                                  setTaskForm((current) => ({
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
                      <p className="text-xs text-neutral-500">
                        No project members available to assign.
                      </p>
                    )
                  ) : (
                    <p className="rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                      Assigned to:{' '}
                      {selectedTask.assignedTo
                        ?.map((member) => member.name)
                        .filter(Boolean)
                        .join(', ') || 'Unassigned'}
                      . Only project owners, leads, or admins can change assignees.
                    </p>
                  )}
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-neutral-700">
                    Priority
                    <select
                      value={taskForm.priority}
                      onChange={(event) =>
                        setTaskForm((current) => ({ ...current, priority: event.target.value }))
                      }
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
                      value={taskForm.dueDate}
                      onChange={(event) =>
                        setTaskForm((current) => ({ ...current, dueDate: event.target.value }))
                      }
                      className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                    />
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => setIsEditingTask(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving…' : 'Save Changes'}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-4">
                <div>
                  <h3 className="text-xl font-semibold text-neutral-900">
                    {selectedTask.title}
                  </h3>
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
                      {formatDate(selectedTask.dueDate)}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-neutral-500">Assigned members</p>
                  <p className="mt-1 text-sm text-neutral-800">
                    {selectedTask.assignedTo
                      ?.map((member) => member.name)
                      .filter(Boolean)
                      .join(', ') || 'Unassigned'}
                  </p>
                </div>

                {!isArchivedBoard && (canEditSelectedTask || canManageProject) ? (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-100 pt-4">
                    {canManageProject ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleDeleteTask}
                        className="rounded-md border border-rose-200 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      >
                        Delete Task
                      </button>
                    ) : null}

                    {canEditSelectedTask ? (
                      <button
                        type="button"
                        onClick={() => setIsEditingTask(true)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit Task
                      </button>
                    ) : null}
                  </div>
                ) : isArchivedBoard ? (
                  <p className="border-t border-neutral-100 pt-3 text-xs text-amber-800">
                    This task belongs to an archived board and cannot be edited until the board is restored.
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </PageLayout>
  );
}