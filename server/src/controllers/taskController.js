import { getProjectTeamIds, notifyUsers } from '../utils/notificationHub.js';
import Task from '../models/Task.js';
import Project from '../models/Project.js';
import { logActivity } from '../utils/logActivity.js';

const ARCHIVED_READ_ONLY_MESSAGE =
  'This project is archived and read-only. Restore it to make changes.';

const getEffectiveRole = (project, userId, userRole) =>
  userRole === 'admin' ? 'admin' : project.getMemberRole(userId);

const isManagerialRole = (role) => ['admin', 'owner', 'lead'].includes(role);

const isAssignedToTask = (task, userId) =>
  task.assignedTo.some((assignee) => assignee.toString() === userId.toString());

// @desc    Create a new task
// @route   POST /api/tasks
export const createTask = async (req, res) => {
  try {
    const { title, description, column, priority, projectId, dueDate, sprint } = req.body;

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (project.isArchived) {
      return res.status(400).json({ message: ARCHIVED_READ_ONLY_MESSAGE });
    }

    const role = getEffectiveRole(project, req.user, req.userRole);
    if (!role) {
      return res.status(403).json({ message: 'Not authorized to add tasks to this project' });
    }

    const assignedTo = req.body.assignedTo === undefined
      ? [req.user.toString()]
      : req.body.assignedTo;

    if (!Array.isArray(assignedTo)) {
      return res.status(400).json({ message: 'Assignees must be a list of project members' });
    }

    if (
      assignedTo.some(
        (memberId) => !project.members.some((member) => member.toString() === String(memberId))
      )
    ) {
      return res.status(400).json({ message: 'Tasks can only be assigned to project members' });
    }

    // Standard members can only assign new tasks to themselves
    if (
      !isManagerialRole(role) &&
      assignedTo.some((memberId) => String(memberId) !== req.user.toString())
    ) {
      return res.status(403).json({
        message: 'Only project owners, leads, or admins can assign tasks to other members',
      });
    }

    const resolvedColumn = column || 'To Do';
    const isCompleted = resolvedColumn === 'Done' || Boolean(req.body.isCompleted);
    const trimmedSprint = typeof sprint === 'string' ? sprint.trim() : '';

    const task = await Task.create({
      title,
      description,
      column: isCompleted ? 'Done' : resolvedColumn,
      priority: priority || 'medium',
      dueDate: dueDate || undefined,
      sprint: trimmedSprint,
      project: projectId,
      assignedTo,
      isCompleted,
      completedAt: isCompleted ? new Date() : null,
      completedBy: isCompleted ? req.user : null,
    });

    await logActivity({
      project: project._id,
      actor: req.user,
      action: 'task_created',
      targetType: 'task',
      targetId: task._id,
      summary: trimmedSprint
        ? `created task "${task.title}" in ${task.column} (${trimmedSprint})`
        : `created task "${task.title}" in ${task.column}`,
      metadata: { column: task.column, sprint: trimmedSprint, priority: task.priority },
    });

    const actorName = req.userName || 'A teammate';

    await notifyUsers({
      recipientIds: task.assignedTo,
      actorId: req.user,
      projectId: project._id,
      taskId: task._id,
      type: 'task_assigned',
      title: 'New task assigned',
      message: `${actorName} assigned you to "${task.title}" in ${project.title}.`,
    });

    if (isCompleted) {
      await notifyUsers({
        recipientIds: getProjectTeamIds(project),
        actorId: req.user,
        projectId: project._id,
        taskId: task._id,
        type: 'task_completed',
        title: 'Task completed',
        message: `${actorName} completed "${task.title}" in ${project.title}.`,
      });
    }

    await task.populate('assignedTo', 'name email role');
    return res.status(201).json(task);
  } catch (error) {
    return res.status(500).json({ message: 'Error creating task', error: error.message });
  }
};

// @desc    Get all tasks in active projects the user belongs to (Global admins see all active)
// @route   GET /api/tasks
export const getAllTasks = async (req, res) => {
  try {
    const projectFilter =
      req.userRole === 'admin'
        ? { isArchived: { $ne: true } }
        : { members: req.user, isArchived: { $ne: true } };

    const activeProjects = await Project.find(projectFilter).select('_id');
    const query = { project: { $in: activeProjects.map((project) => project._id) } };

    const tasks = await Task.find(query)
      .populate('project', 'title')
      .populate('assignedTo', 'name email role')
      .sort({ createdAt: -1 });

    return res.status(200).json(tasks);
  } catch (error) {
    return res.status(500).json({ message: 'Error fetching all tasks', error: error.message });
  }
};

// @desc    Get all tasks for a specific project
// @route   GET /api/tasks/:id
export const getTasks = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const role = getEffectiveRole(project, req.user, req.userRole);
    if (!role) {
      return res.status(403).json({ message: 'Not authorized to view this project' });
    }

    const tasks = await Task.find({ project: req.params.id })
      .populate('assignedTo', 'name email role')
      .sort({ createdAt: -1 });

    return res.status(200).json(tasks);
  } catch (error) {
    return res.status(500).json({ message: 'Error fetching tasks', error: error.message });
  }
};

// @desc    Update a task (Managers: any task; Members: assigned tasks only, no reassignment)
// @route   PATCH /api/tasks/:id
export const updateTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const project = await Project.findById(task.project);
    if (!project) {
      return res.status(404).json({ message: 'Parent project not found' });
    }

    if (project.isArchived) {
      return res.status(400).json({ message: ARCHIVED_READ_ONLY_MESSAGE });
    }

    const role = getEffectiveRole(project, req.user, req.userRole);
    if (!role) {
      return res.status(403).json({ message: 'Not authorized to update this task' });
    }

    const canManage = isManagerialRole(role);

    if (!canManage && !isAssignedToTask(task, req.user)) {
      return res.status(403).json({
        message: 'Members can only update tasks assigned to them',
      });
    }

    if (req.body.assignedTo !== undefined) {
      if (!canManage) {
        return res.status(403).json({
          message: 'Only project owners, leads, or admins can reassign tasks',
        });
      }

      if (!Array.isArray(req.body.assignedTo)) {
        return res.status(400).json({ message: 'Assignees must be a list of project members' });
      }

      if (
        req.body.assignedTo.some(
          (memberId) => !project.members.some((member) => member.toString() === String(memberId))
        )
      ) {
        return res.status(400).json({ message: 'Tasks can only be assigned to project members' });
      }
    }

    const previousAssignees = new Set(
      (task.assignedTo || []).map((member) => String(member._id || member))
    );
    const previousColumn = task.column;
    const updates = {};
    for (const field of [
      'title',
      'description',
      'column',
      'sprint',
      'priority',
      'dueDate',
      'tags',
      'checklists',
      'assignedTo',
    ]) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    const wasCompleted = Boolean(task.isCompleted || task.column === 'Done');
    let nextCompleted = wasCompleted;

    if (req.body.isCompleted !== undefined) {
      nextCompleted = Boolean(req.body.isCompleted);
      if (nextCompleted && updates.column === undefined) {
        updates.column = 'Done';
      } else if (!nextCompleted && (updates.column === undefined || updates.column === 'Done')) {
        updates.column = 'In Progress';
      }
    } else if (updates.column !== undefined) {
      nextCompleted = updates.column === 'Done';
    }

    if (nextCompleted && !wasCompleted) {
      updates.isCompleted = true;
      updates.completedAt = new Date();
      updates.completedBy = req.user;
    } else if (!nextCompleted && wasCompleted) {
      updates.isCompleted = false;
      updates.completedAt = null;
      updates.completedBy = null;
    }

    const updatedTask = await Task.findByIdAndUpdate(req.params.id, updates, {
      returnDocument: 'after',
      runValidators: true,
    }).populate('assignedTo', 'name email role');

    // Determine the most specific audit log entry for this update
    let action = 'task_updated';
    let summary = `updated task "${updatedTask.title}"`;
    const metadata = {};

    if (nextCompleted && !wasCompleted) {
      action = 'task_completed';
      summary = `completed task "${updatedTask.title}"`;
    } else if (!nextCompleted && wasCompleted) {
      action = 'task_reopened';
      summary = `reopened task "${updatedTask.title}" into ${updatedTask.column}`;
      metadata.column = updatedTask.column;
    } else if (updates.column && updates.column !== previousColumn) {
      action = 'task_moved';
      summary = `moved "${updatedTask.title}" from ${previousColumn} to ${updates.column}`;
      metadata.from = previousColumn;
      metadata.to = updates.column;
    } else if (updates.sprint !== undefined && updates.sprint !== task.sprint) {
      summary = updates.sprint
        ? `assigned "${updatedTask.title}" to ${updates.sprint}`
        : `removed "${updatedTask.title}" from ${task.sprint}`;
      metadata.sprint = updates.sprint;
    }

    await logActivity({
      project: project._id,
      actor: req.user,
      action,
      targetType: 'task',
      targetId: updatedTask._id,
      summary,
      metadata,
    });

    const actorName = req.userName || 'A teammate';
    const currentAssignees = (updatedTask.assignedTo || []).map((member) =>
      String(member._id || member)
    );
    const newlyAssigned = currentAssignees.filter((id) => !previousAssignees.has(id));
    const existingAssignees = currentAssignees.filter((id) => previousAssignees.has(id));

    if (newlyAssigned.length) {
      await notifyUsers({
        recipientIds: newlyAssigned,
        actorId: req.user,
        projectId: project._id,
        taskId: updatedTask._id,
        type: 'task_assigned',
        title: 'Task assigned to you',
        message: `${actorName} assigned you to "${updatedTask.title}" in ${project.title}.`,
      });
    }

    if (nextCompleted && !wasCompleted) {
      await notifyUsers({
        recipientIds: getProjectTeamIds(project),
        actorId: req.user,
        projectId: project._id,
        taskId: updatedTask._id,
        type: 'task_completed',
        title: 'Task completed',
        message: `${actorName} completed "${updatedTask.title}" in ${project.title}.`,
      });
    } else if (
      existingAssignees.length &&
      (updatedTask.column !== previousColumn ||
        (!nextCompleted && wasCompleted) ||
        updates.title !== undefined ||
        updates.description !== undefined ||
        updates.priority !== undefined ||
        updates.dueDate !== undefined ||
        updates.sprint !== undefined)
    ) {
      const updateMessage =
        !nextCompleted && wasCompleted
          ? `${actorName} reopened "${updatedTask.title}" into ${updatedTask.column} in ${project.title}.`
          : updatedTask.column !== previousColumn
            ? `${actorName} moved "${updatedTask.title}" to ${updatedTask.column} in ${project.title}.`
            : `${actorName} updated "${updatedTask.title}" in ${project.title}.`;

      await notifyUsers({
        recipientIds: existingAssignees,
        actorId: req.user,
        projectId: project._id,
        taskId: updatedTask._id,
        type: 'task_updated',
        title: 'Task updated',
        message: updateMessage,
      });
    }

    return res.status(200).json(updatedTask);
  } catch (error) {
    return res.status(500).json({ message: 'Error updating task', error: error.message });
  }
};

// @desc    Delete a task (Owner, Lead, or Global Admin only)
// @route   DELETE /api/tasks/:id
export const deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const project = await Project.findById(task.project);
    if (!project) {
      return res.status(404).json({ message: 'Parent project not found' });
    }

    if (project.isArchived) {
      return res.status(400).json({ message: ARCHIVED_READ_ONLY_MESSAGE });
    }

    const role = getEffectiveRole(project, req.user, req.userRole);
    if (!isManagerialRole(role)) {
      return res.status(403).json({
        message: 'Only project owners, leads, or admins can delete tasks',
      });
    }

    await Task.findByIdAndDelete(req.params.id);

    await logActivity({
      project: project._id,
      actor: req.user,
      action: 'task_deleted',
      targetType: 'task',
      targetId: task._id,
      summary: `deleted task "${task.title}"`,
    });

    const actorName = req.userName || 'A teammate';
    await notifyUsers({
      recipientIds: task.assignedTo,
      actorId: req.user,
      projectId: project._id,
      taskId: task._id,
      type: 'task_updated',
      title: 'Task deleted',
      message: `${actorName} deleted "${task.title}" from ${project.title}.`,
    });

    return res.status(200).json({ message: 'Task deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Error deleting task', error: error.message });
  }
};