import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Flag, GripVertical, Plus, RotateCcw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import PageLayout from '../../components/layout/PageLayout';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';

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
  return Number.isNaN(parsed.getTime())
    ? 'No due date'
    : parsed.toLocaleDateString();
};

export default function KanbanPage() {
  const { token, user, role: globalRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [selectedSprint, setSelectedSprint] = useState('');
  const [loading, setLoading] = useState(Boolean(token));
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [activeColumn, setActiveColumn] = useState('To Do');
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    let active = true;

    if (!token) return () => {
      active = false;
    };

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

    return () => {
      active = false;
    };
  }, [token]);

  const requestedProjectId = searchParams.get('projectId');

  const selectedProjectId = projects.some(
    (project) => project._id === requestedProjectId
  )
    ? requestedProjectId
    : projects[0]?._id || '';

  const selectedProject = projects.find(
    (project) => project._id === selectedProjectId
  );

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

  const canManageProject = ['admin', 'owner', 'lead'].includes(
    effectiveProjectRole
  );

  const isAssignedToUser = (task) =>
    (task.assignedTo || []).some(
      (member) =>
        String(member._id || member) === String(user?._id)
    );

  const canEditSelectedTask =
    !selectedTask ||
    canManageProject ||
    isAssignedToUser(selectedTask);

  const projectTasks = useMemo(
    () =>
      tasks.filter((task) => {
        if (
          String(task.project?._id || task.project) !== selectedProjectId
        ) return false;

        if (activeSprintFilter === '__none__') return !task.sprint;
        if (activeSprintFilter) return task.sprint === activeSprintFilter;

        return true;
      }),
    [tasks, selectedProjectId, activeSprintFilter]
  );

  const baseTitles = selectedProject?.columns?.length
    ? selectedProject.columns
    : defaultColumns;

  const titles = [...baseTitles];
  const tasksByColumn = new Map(
    titles.map((title) => [title, []])
  );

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
    setSelectedTask(null);
    setActiveColumn(columnTitle);

    setForm({
      ...emptyForm,
      sprint:
        activeSprintFilter && activeSprintFilter !== '__none__'
          ? activeSprintFilter
          : '',
      assignedTo: user?._id ? [user._id] : [],
    });

    setError('');
    setDialogOpen(true);
  };

  const openTaskDetails = (task) => {
    setSelectedTask(task);
    setActiveColumn(task.column || 'To Do');

    setForm({
      title: task.title || '',
      description: task.description || '',
      sprint: task.sprint || '',
      priority: task.priority || 'medium',
      dueDate: task.dueDate
        ? new Date(task.dueDate).toISOString().slice(0, 10)
        : '',
      assignedTo: (task.assignedTo || []).map(
        (member) => String(member._id || member)
      ),
    });

    setError('');
    setDialogOpen(true);
  };

  const handleUpdateTask = async (event) => {
    event.preventDefault();

    if (!selectedTask || !canEditSelectedTask) return;

    setSaving(true);
    setError('');
    setNotice('');

    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        sprint: form.sprint.trim(),
        priority: form.priority,
        dueDate: form.dueDate || null,
        column: activeColumn,
      };

      if (canManageProject) {
        payload.assignedTo = form.assignedTo;
      }

      const updated = await taskService.update(
        selectedTask._id,
        payload,
        token
      );

      setTasks((current) =>
        current.map((task) =>
          task._id === updated._id ? updated : task
        )
      );

      setDialogOpen(false);
      setSelectedTask(null);
      setNotice('Task updated successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!selectedTask || !canManageProject) return;

    if (
      !window.confirm(
        `Delete task "${selectedTask.title}"? This cannot be undone.`
      )
    ) return;

    setDeleting(true);
    setError('');

    try {
      await taskService.remove(selectedTask._id, token);

      setTasks((current) =>
        current.filter((task) => task._id !== selectedTask._id)
      );

      setDialogOpen(false);
      setSelectedTask(null);
      setNotice('Task deleted successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateTask = async (event) => {
    event.preventDefault();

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
        token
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

  const handleToggleComplete = async (event, task) => {
    event.stopPropagation();

    const isDone = Boolean(
      task.isCompleted || task.column === 'Done'
    );

    setTogglingId(task._id);
    setError('');
    setNotice('');

    try {
      const updated = await taskService.update(
        task._id,
        { isCompleted: !isDone },
        token
      );

      setTasks((current) =>
        current.map((item) =>
          item._id === updated._id ? updated : item
        )
      );

      setNotice(
        !isDone
          ? `Completed "${task.title}".`
          : `Reopened "${task.title}".`
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setTogglingId('');
    }
  };

  const onDragEnd = async (result) => {
    if (!result.destination) return;

    const { source, destination, draggableId } = result;

    if (
      source.droppableId === destination.droppableId &&
      source.index === destination.index
    ) return;

    const movedTask = tasks.find(
      (task) => task._id === draggableId
    );

    if (!movedTask) return;

    const nextTasks = [...tasks];
    const oldIndex = nextTasks.findIndex(
      (task) => task._id === draggableId
    );

    nextTasks.splice(oldIndex, 1);

    const destinationColumnTasks =
      columns.find(
        (column) => column.id === destination.droppableId
      )?.tasks || [];

    const targetTask = destinationColumnTasks.filter(
      (task) => task._id !== draggableId
    )[destination.index];

    let insertIndex = targetTask
      ? nextTasks.findIndex((task) => task._id === targetTask._id)
      : -1;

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
          token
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

  const pageError =
    error || (!token ? 'Sign in to use the Kanban board.' : '');
return (
    <PageLayout>
      <div className="space-y-8">
        <PageHeader
          eyebrow="Kanban"
          title="Workflow board"
          description="Drag tasks between columns or mark assigned tasks complete."
          actions={
            projects.length ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-medium text-neutral-600">
                  Project
                  <select
                    value={selectedProjectId}
                    onChange={(event) => {
                      const projectId = event.target.value;
                      setSelectedSprint('');
                      setSearchParams({ projectId }, { replace: true });
                    }}
                    className="h-10 max-w-56 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  >
                    {projects.map((project) => (
                      <option key={project._id} value={project._id}>
                        {project.title}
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
        ) : !projects.length ? (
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
                <Droppable key={column.id} droppableId={column.id}>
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
                          const canEditTask = canManageProject || isAssignedToUser(task);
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
                                  onKeyDown={(event) => {
                                    if (event.key === 'Enter' || event.key === ' ') {
                                      event.preventDefault();
                                      openTaskDetails(task);
                                    }
                                  }}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`View task ${task.title}`}
                                  className={`cursor-pointer rounded-md border bg-white p-3 shadow-sm transition hover:border-neutral-400 hover:shadow ${
                                    dragSnapshot.isDragging
                                      ? 'rotate-1 border-neutral-400 shadow-lg'
                                      : 'border-neutral-200'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="text-sm font-semibold text-neutral-900">
                                      {task.title}
                                    </h3>
                                    <GripVertical className="h-4 w-4 shrink-0 text-neutral-400" />
                                  </div>

                                  {task.description ? (
                                    <p className="mt-2 line-clamp-2 text-xs text-neutral-500">
                                      {task.description}
                                    </p>
                                  ) : null}

                                  <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <Badge variant={priorityVariant(task.priority)}>
                                      <Flag className="mr-1 inline h-3 w-3" />
                                      {task.priority || 'medium'}
                                    </Badge>

                                    {task.sprint ? (
                                      <Badge variant="default">{task.sprint}</Badge>
                                    ) : null}
                                  </div>

                                  <div className="mt-3 flex items-center justify-between gap-2">
                                    <span className="text-xs text-neutral-500">
                                      {formatDate(task.dueDate)}
                                    </span>

                                    <button
                                      type="button"
                                      disabled={!canEditTask || isToggling}
                                      onClick={(event) => handleToggleComplete(event, task)}
                                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-neutral-600 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      {isDone ? (
                                        <>
                                          <RotateCcw className="h-3.5 w-3.5" />
                                          Reopen
                                        </>
                                      ) : (
                                        <>
                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                          {isToggling ? 'Saving…' : 'Complete'}
                                        </>
                                      )}
                                    </button>
                                  </div>

                                  {task.assignedTo?.length ? (
                                    <div className="mt-2 border-t border-neutral-100 pt-2">
                                      <p className="truncate text-xs text-neutral-500">
                                        Assigned: {task.assignedTo
                                          .map((member) => member.name || 'Member')
                                          .join(', ')}
                                      </p>
                                    </div>
                                  ) : null}
                                </div>
                              )}
                            </Draggable>
                          );
                        })}
                        {provided.placeholder}
                      </div>

                      <button
                        type="button"
                        onClick={() => openTaskDialog(column.title)}
                        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-neutral-300 py-2 text-sm font-medium text-neutral-500 transition hover:border-neutral-400 hover:bg-white hover:text-neutral-800"
                      >
                        <Plus className="h-4 w-4" /> Add task
                      </button>
                    </div>
                  )}
                </Droppable>
              ))}
            </div>
          </DragDropContext>
        )}
      </div>
      {dialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setDialogOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kanban-task-dialog-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
          >
            <h2
              id="kanban-task-dialog-title"
              className="text-lg font-semibold text-neutral-900"
            >
              {selectedTask ? 'Task details' : `Add task to ${activeColumn}`}
            </h2>

            <p className="mt-1 text-sm text-neutral-500">
              Project: {selectedProject?.title}
            </p>

            {error ? (
              <p role="alert" className="mt-4 text-sm text-rose-600">
                {error}
              </p>
            ) : null}

            {selectedTask && !canEditSelectedTask ? (
              <p className="mt-3 rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                You can view this task, but only its assigned member or a team leader can edit it.
              </p>
            ) : null}

            <form
              className="mt-5 space-y-4"
              onSubmit={selectedTask ? handleUpdateTask : handleCreateTask}
            >
              <label className="block text-sm font-medium text-neutral-700">
                Task name
                <input
                  autoFocus
                  disabled={Boolean(selectedTask) && !canEditSelectedTask}
                  required
                  maxLength={200}
                  value={form.title}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  className="mt-1.5 flex h-10 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                />
              </label>

              <label className="block text-sm font-medium text-neutral-700">
                Sprint
                <select
                  disabled={Boolean(selectedTask) && !canEditSelectedTask}
                  value={form.sprint}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      sprint: event.target.value,
                    }))
                  }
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

              {selectedTask ? (
                <label className="block text-sm font-medium text-neutral-700">
                  Workflow column
                  <select
                    disabled={!canEditSelectedTask}
                    value={activeColumn}
                    onChange={(event) => setActiveColumn(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  >
                    {[...new Set([...baseTitles, activeColumn])].map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label className="block text-sm font-medium text-neutral-700">
                Description
                <textarea
                  disabled={Boolean(selectedTask) && !canEditSelectedTask}
                  rows={3}
                  maxLength={1000}
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  className="mt-1.5 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                />
              </label>

              {(!selectedTask || canManageProject) ? (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-neutral-700">
                    Assign to team members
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
                                disabled={
                                  Boolean(selectedTask) && !canEditSelectedTask
                                }
                                checked={form.assignedTo.includes(memberId)}
                                onChange={(event) =>
                                  setForm((current) => ({
                                    ...current,
                                    assignedTo: event.target.checked
                                      ? [...new Set([...current.assignedTo, memberId])]
                                      : current.assignedTo.filter(
                                          (id) => id !== memberId
                                        ),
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
                      <p className="text-sm text-neutral-500">
                        Add members to this project from Teams to assign them.
                      </p>
                    )
                  ) : (
                    <p className="rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                      As a team member, new tasks you create are automatically assigned to you.
                    </p>
                  )}
                </fieldset>
              ) : (
                <p className="rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                  Assigned members:{' '}
                  {(selectedTask.assignedTo || [])
                    .map((member) => member.name || 'Member')
                    .join(', ') || 'Unassigned'}
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-neutral-700">
                  Priority
                  <select
                    disabled={Boolean(selectedTask) && !canEditSelectedTask}
                    value={form.priority}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        priority: event.target.value,
                      }))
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
                    disabled={Boolean(selectedTask) && !canEditSelectedTask}
                    type="date"
                    value={form.dueDate}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        dueDate: event.target.value,
                      }))
                    }
                    className="mt-1.5 h-10 w-full rounded-md border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div>
                  {selectedTask && canManageProject ? (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={handleDeleteTask}
                      disabled={saving || deleting}
                    >
                      {deleting ? 'Deleting…' : 'Delete task'}
                    </Button>
                  ) : null}
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setDialogOpen(false);
                      setSelectedTask(null);
                    }}
                    disabled={saving || deleting}
                  >
                    Cancel
                  </Button>

                  {canEditSelectedTask ? (
                    <Button type="submit" disabled={saving || deleting}>
                      {saving
                        ? 'Saving…'
                        : selectedTask
                          ? 'Save changes'
                          : 'Add task'}
                    </Button>
                  ) : null}
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </PageLayout>
  );
}