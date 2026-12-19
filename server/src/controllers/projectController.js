import Project from '../models/Project.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import ActivityLog from '../models/ActivityLog.js';
import Notification from '../models/Notification.js';
import { logActivity } from '../utils/logActivity.js';
import { getProjectTeamIds, notifyUsers } from '../utils/notificationHub.js';

const DAY_MS = 86400000;
const ARCHIVED_READ_ONLY_MESSAGE =
  'This project is archived and read-only. Restore it to make changes.';

const startOfDay = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);

const formatShortDate = (date) =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const formatProject = (project, userId, userRole) => ({
  ...project.toObject({ flattenMaps: true }),
  currentUserRole: userRole === 'admin' ? 'admin' : project.getMemberRole(userId),
});

const sanitizeSprints = (rawSprints) => {
  if (!Array.isArray(rawSprints)) return [];
  return rawSprints
    .filter((sprint) => sprint?.name?.trim() && sprint?.startDate && sprint?.endDate)
    .map((sprint) => ({
      ...(sprint._id ? { _id: sprint._id } : {}),
      name: sprint.name.trim(),
      startDate: new Date(sprint.startDate),
      endDate: new Date(sprint.endDate),
      status: ['planned', 'active', 'completed'].includes(sprint.status)
        ? sprint.status
        : 'active',
    }))
    .filter(
      (sprint) =>
        !Number.isNaN(sprint.startDate.getTime()) &&
        !Number.isNaN(sprint.endDate.getTime()) &&
        sprint.endDate >= sprint.startDate
    );
};

// @desc    Create a new project (Global admin or manager)
// @route   POST /api/projects
export const createProject = async (req, res) => {
  try {
    const { title, description, startDate, targetEndDate, sprints } = req.body;

    const project = await Project.create({
      title,
      description,
      owner: req.user,
      members: [req.user],
      ...(startDate ? { startDate: new Date(startDate) } : {}),
      ...(targetEndDate ? { targetEndDate: new Date(targetEndDate) } : {}),
      ...(sprints !== undefined ? { sprints: sanitizeSprints(sprints) } : {}),
    });

    await logActivity({
      project: project._id,
      actor: req.user,
      action: 'project_created',
      targetType: 'project',
      targetId: project._id,
      summary: `created project "${project.title}"`,
    });

    await project.populate([
      { path: 'owner', select: 'name email role' },
      { path: 'members', select: 'name email role' },
    ]);

    return res.status(201).json(formatProject(project, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error creating project', error: error.message });
  }
};

// @desc    Get projects for the logged-in user (active by default; ?archived=true|all)
// @route   GET /api/projects
export const getProjects = async (req, res) => {
  try {
    const filter = req.userRole === 'admin' ? {} : { members: req.user };
    const archivedParam = String(req.query.archived || '').toLowerCase();

    if (archivedParam === 'true') {
      filter.isArchived = true;
    } else if (archivedParam !== 'all') {
      filter.isArchived = { $ne: true };
    }

    const projects = await Project.find(filter)
      .populate('owner', 'name email role')
      .populate('members', 'name email role')
      .populate('archivedBy', 'name email')
      .sort({ updatedAt: -1 });

    const enriched = projects.map((project) =>
      formatProject(project, req.user, req.userRole)
    );

    return res.status(200).json(enriched);
  } catch (error) {
    return res.status(500).json({ message: 'Error fetching projects', error: error.message });
  }
};

// @desc    Get a single project by ID (Guarded by requireProjectRole)
// @route   GET /api/projects/:id
export const getProjectById = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email role')
      .populate('members', 'name email role')
      .populate('archivedBy', 'name email');

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    return res.status(200).json(formatProject(project, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error fetching project', error: error.message });
  }
};

// @desc    Get recent activity logs for a project
// @route   GET /api/projects/:id/activity?limit=25&targetType=...
export const getProjectActivity = async (req, res) => {
  try {
    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isNaN(parsedLimit)
      ? 25
      : Math.max(1, Math.min(parsedLimit, 100));

    const filter = { project: req.params.id };
    if (['project', 'task', 'member'].includes(req.query.targetType)) {
      filter.targetType = req.query.targetType;
    }

    const [items, total] = await Promise.all([
      ActivityLog.find(filter)
        .populate('actor', 'name email role avatar')
        .sort({ createdAt: -1 })
        .limit(limit),
      ActivityLog.countDocuments(filter),
    ]);

    return res.status(200).json({
      projectId: req.params.id,
      items,
      total,
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Error fetching project activity',
      error: error.message,
    });
  }
};

// @desc    Archive or restore a project board (Owner or Global Admin)
// @route   PATCH /api/projects/:id/archive
export const toggleArchiveProject = async (req, res) => {
  try {
    const project = req.project;
    const nextArchived =
      typeof req.body.isArchived === 'boolean'
        ? req.body.isArchived
        : !Boolean(project.isArchived);

    project.isArchived = nextArchived;
    project.archivedAt = nextArchived ? new Date() : null;
    project.archivedBy = nextArchived ? req.user : null;

    await project.save();

    await logActivity({
      project: project._id,
      actor: req.user,
      action: nextArchived ? 'project_archived' : 'project_restored',
      targetType: 'project',
      targetId: project._id,
      summary: nextArchived
        ? `archived board "${project.title}"`
        : `restored board "${project.title}"`,
    });

    const actorName = req.userName || 'A teammate';
    await notifyUsers({
      recipientIds: getProjectTeamIds(project),
      actorId: req.user,
      projectId: project._id,
      type: 'project_updated',
      title: nextArchived ? 'Board archived' : 'Board restored',
      message: nextArchived
        ? `${actorName} archived "${project.title}" (read-only).`
        : `${actorName} restored "${project.title}".`,
    });

    await project.populate([
      { path: 'owner', select: 'name email role' },
      { path: 'members', select: 'name email role' },
      { path: 'archivedBy', select: 'name email' },
    ]);

    return res.status(200).json(formatProject(project, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({
      message: 'Error updating archive status',
      error: error.message,
    });
  }
};

// @desc    Get project health, burndown series, team workload, and finish prediction
// @route   GET /api/projects/:id/health?sprint=...
export const getProjectHealth = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email role')
      .populate('members', 'name email role');

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const sprintQuery = typeof req.query.sprint === 'string' ? req.query.sprint.trim() : '';
    const allProjectTasks = await Task.find({ project: project._id })
      .populate('assignedTo', 'name email role')
      .sort({ createdAt: 1 });

    const matchedSprint = sprintQuery
      ? (project.sprints || []).find(
          (item) => item._id.toString() === sprintQuery || item.name === sprintQuery
        )
      : null;

    const tasks = matchedSprint
      ? allProjectTasks.filter((task) => {
          if (task.sprint && task.sprint === matchedSprint.name) return true;
          if (!task.sprint && task.dueDate) {
            const due = new Date(task.dueDate);
            return due >= matchedSprint.startDate && due <= matchedSprint.endDate;
          }
          return false;
        })
      : sprintQuery
        ? allProjectTasks.filter((task) => task.sprint === sprintQuery)
        : allProjectTasks;

    const today = startOfDay(new Date());
    const isTaskDone = (task) => Boolean(task.isCompleted || task.column === 'Done');
    const getCompletionDate = (task) =>
      startOfDay(task.completedAt || task.updatedAt || task.createdAt || today);

    let timelineStart = startOfDay(project.startDate || project.createdAt || today);
    let targetEndDate = project.targetEndDate ? startOfDay(project.targetEndDate) : null;
    let deadlineSource = targetEndDate ? 'project' : 'estimated';

    if (matchedSprint) {
      timelineStart = startOfDay(matchedSprint.startDate);
      targetEndDate = startOfDay(matchedSprint.endDate);
      deadlineSource = 'sprint';
    } else if (!targetEndDate) {
      const taskDueDates = tasks
        .filter((task) => task.dueDate)
        .map((task) => startOfDay(task.dueDate).getTime());

      if (taskDueDates.length > 0) {
        targetEndDate = new Date(Math.max(...taskDueDates));
        deadlineSource = 'tasks';
      } else {
        targetEndDate = addDays(timelineStart, 14);
        deadlineSource = 'estimated';
      }
    }

    if (tasks.length > 0) {
      const earliestTask = startOfDay(tasks[0].createdAt || timelineStart);
      if (earliestTask < timelineStart && !matchedSprint) {
        timelineStart = earliestTask;
      }
    }
    if (targetEndDate <= timelineStart) {
      targetEndDate = addDays(timelineStart, 7);
    }

    const totalTasks = tasks.length;
    const completedTasksList = tasks.filter(isTaskDone);
    const openTasksList = tasks.filter((task) => !isTaskDone(task));

    const completedCount = completedTasksList.length;
    const remainingCount = openTasksList.length;
    const inProgressCount = openTasksList.filter((t) => t.column === 'In Progress').length;
    const inReviewCount = openTasksList.filter((t) => t.column === 'In Review').length;
    const todoCount = remainingCount - inProgressCount - inReviewCount;
    const overdueCount = openTasksList.filter(
      (t) => t.dueDate && startOfDay(t.dueDate) < today
    ).length;
    const completionRate = totalTasks ? Math.round((completedCount / totalTasks) * 100) : 0;

    const totalWindowDays = Math.max(1, Math.round((targetEndDate - timelineStart) / DAY_MS));
    const elapsedDays = Math.max(1, Math.round((today - timelineStart) / DAY_MS) + 1);
    const daysRemainingToDeadline = Math.round((targetEndDate - today) / DAY_MS);

    const velocityPerDay = completedCount > 0 ? completedCount / elapsedDays : 0;
    const velocityPerWeek = Number((velocityPerDay * 7).toFixed(2));
    const requiredVelocityPerDay =
      remainingCount > 0
        ? remainingCount / Math.max(1, daysRemainingToDeadline)
        : 0;

    let predictedFinishDate = null;
    let daysVariance = null;
    let willFinishOnTime = null;

    if (totalTasks > 0 && remainingCount === 0) {
      const lastDoneTs = Math.max(
        ...completedTasksList.map((task) => getCompletionDate(task).getTime())
      );
      predictedFinishDate = new Date(lastDoneTs);
      daysVariance = Math.round((targetEndDate - predictedFinishDate) / DAY_MS);
      willFinishOnTime = predictedFinishDate <= targetEndDate;
    } else if (remainingCount > 0 && velocityPerDay > 0) {
      const estimatedDaysNeeded = Math.ceil(remainingCount / velocityPerDay);
      predictedFinishDate = addDays(today, estimatedDaysNeeded);
      daysVariance = Math.round((targetEndDate - predictedFinishDate) / DAY_MS);
      willFinishOnTime = predictedFinishDate <= targetEndDate;
    }

    const workloadMap = new Map();
    for (const member of project.members || []) {
      const id = member._id.toString();
      workloadMap.set(id, {
        userId: id,
        name: member.name || 'Team Member',
        email: member.email || '',
        role: project.getMemberRole(id) || 'member',
        total: 0,
        completed: 0,
        inProgress: 0,
        todo: 0,
        open: 0,
        overdue: 0,
      });
    }

    const unassignedBucket = {
      userId: 'unassigned',
      name: 'Unassigned',
      email: '',
      role: 'unassigned',
      total: 0,
      completed: 0,
      inProgress: 0,
      todo: 0,
      open: 0,
      overdue: 0,
    };

    for (const task of tasks) {
      const done = isTaskDone(task);
      const isOverdue = !done && Boolean(task.dueDate && startOfDay(task.dueDate) < today);
      const assignees = Array.isArray(task.assignedTo) ? task.assignedTo : [];

      if (assignees.length === 0) {
        unassignedBucket.total += 1;
        if (done) {
          unassignedBucket.completed += 1;
        } else {
          unassignedBucket.open += 1;
          if (task.column === 'In Progress' || task.column === 'In Review') {
            unassignedBucket.inProgress += 1;
          } else {
            unassignedBucket.todo += 1;
          }
          if (isOverdue) unassignedBucket.overdue += 1;
        }
        continue;
      }

      for (const assignee of assignees) {
        const id = assignee._id ? assignee._id.toString() : assignee.toString();
        if (!workloadMap.has(id)) {
          workloadMap.set(id, {
            userId: id,
            name: assignee.name || 'Member',
            email: assignee.email || '',
            role: 'member',
            total: 0,
            completed: 0,
            inProgress: 0,
            todo: 0,
            open: 0,
            overdue: 0,
          });
        }
        const entry = workloadMap.get(id);
        entry.total += 1;
        if (done) {
          entry.completed += 1;
        } else {
          entry.open += 1;
          if (task.column === 'In Progress' || task.column === 'In Review') {
            entry.inProgress += 1;
          } else {
            entry.todo += 1;
          }
          if (isOverdue) entry.overdue += 1;
        }
      }
    }

    const memberWorkload = Array.from(workloadMap.values()).map((entry) => {
      const loadShare = remainingCount > 0 ? Math.round((entry.open / remainingCount) * 100) : 0;
      const isOverloaded =
        project.members.length > 1 && entry.open >= 3 && loadShare >= 50;
      return { ...entry, loadShare, isOverloaded };
    });

    if (unassignedBucket.total > 0) {
      const loadShare =
        remainingCount > 0 ? Math.round((unassignedBucket.open / remainingCount) * 100) : 0;
      memberWorkload.push({ ...unassignedBucket, loadShare, isOverloaded: false });
    }

    memberWorkload.sort((a, b) => b.open - a.open || b.total - a.total);

    let status = 'on_track';
    let healthScore = 100;
    const reasons = [];
    const overloadedMembers = memberWorkload.filter((m) => m.isOverloaded);

    if (totalTasks === 0) {
      status = 'no_tasks';
      healthScore = 100;
      reasons.push('Add tasks to this project or sprint to calculate velocity and finish forecasts.');
    } else if (remainingCount === 0) {
      status = 'completed';
      healthScore = 100;
      reasons.push(
        willFinishOnTime
          ? 'All tasks are complete within the target timeline.'
          : `All tasks are complete (${Math.abs(daysVariance)} days past target deadline).`
      );
    } else {
      const overdueRatio = overdueCount / totalTasks;
      const timelineProgress = Math.min(1, elapsedDays / totalWindowDays);

      if (daysRemainingToDeadline < 0) {
        status = 'delayed';
        healthScore -= 45;
        reasons.push(
          `Target deadline passed ${Math.abs(daysRemainingToDeadline)} day(s) ago with ${remainingCount} open task(s).`
        );
      } else if (velocityPerDay === 0) {
        if (timelineProgress >= 0.3) {
          status = 'delayed';
          healthScore -= 40;
          reasons.push('No tasks have been completed yet and over 30% of the timeline has elapsed.');
        } else {
          status = 'at_risk';
          healthScore -= 20;
          reasons.push('No completed tasks yet — finish at least one task to establish team velocity.');
        }
      } else if (daysVariance < 0) {
        const slipDays = Math.abs(daysVariance);
        const slipRatio = slipDays / totalWindowDays;
        if (slipRatio > 0.2 || slipDays > 7) {
          status = 'delayed';
          healthScore -= Math.min(45, Math.round(slipRatio * 80) + 15);
        } else {
          status = 'at_risk';
          healthScore -= Math.min(25, Math.round(slipRatio * 60) + 10);
        }
        reasons.push(
          `At ${velocityPerWeek} tasks/week, projected completion slips by ${slipDays} day(s) past ${formatShortDate(targetEndDate)}.`
        );
      } else {
        reasons.push(
          `Current pace (${velocityPerWeek} tasks/week) is projected to finish ${
            daysVariance === 0 ? 'right on' : `${daysVariance} day(s) ahead of`
          } schedule.`
        );
      }

      if (overdueCount > 0) {
        healthScore -= Math.min(25, Math.round(overdueRatio * 50) + 5);
        reasons.push(`${overdueCount} open task(s) are past their due date.`);
        if (status === 'on_track' && overdueRatio >= 0.15) {
          status = 'at_risk';
        }
      }

      if (overloadedMembers.length > 0) {
        healthScore -= 12;
        const top = overloadedMembers[0];
        reasons.push(
          `${top.name} holds ${top.loadShare}% of open tasks (${top.open}/${remainingCount}) — consider rebalancing.`
        );
        if (status === 'on_track') {
          status = 'at_risk';
        }
      }

      if (unassignedBucket.open > 0) {
        healthScore -= 5;
        reasons.push(`${unassignedBucket.open} open task(s) are unassigned.`);
      }

      healthScore = Math.max(5, Math.min(100, healthScore));
    }

    const burndownSeries = [];
    if (totalTasks > 0) {
      const maxProjectionDate = addDays(
        targetEndDate,
        Math.max(14, Math.min(45, Math.round(totalWindowDays * 0.75)))
      );
      const effectiveForecastEnd =
        predictedFinishDate && predictedFinishDate > targetEndDate
          ? new Date(Math.min(predictedFinishDate.getTime(), maxProjectionDate.getTime()))
          : targetEndDate;

      const chartEnd = new Date(
        Math.max(targetEndDate.getTime(), today.getTime(), effectiveForecastEnd.getTime())
      );
      const chartSpanDays = Math.max(1, Math.round((chartEnd - timelineStart) / DAY_MS));
      const stepDays = Math.max(1, Math.ceil(chartSpanDays / 16));

      const dateSet = new Set();
      for (let offset = 0; offset <= chartSpanDays; offset += stepDays) {
        dateSet.add(addDays(timelineStart, offset).getTime());
      }
      dateSet.add(timelineStart.getTime());
      dateSet.add(targetEndDate.getTime());
      dateSet.add(chartEnd.getTime());
      if (today >= timelineStart && today <= chartEnd) {
        dateSet.add(today.getTime());
      }
      if (
        predictedFinishDate &&
        predictedFinishDate >= timelineStart &&
        predictedFinishDate <= chartEnd
      ) {
        dateSet.add(predictedFinishDate.getTime());
      }

      const sortedDates = Array.from(dateSet)
        .sort((a, b) => a - b)
        .map((ts) => new Date(ts));

      for (const pointDate of sortedDates) {
        let idealRemaining = null;
        if (pointDate <= targetEndDate) {
          const daysFromStart = Math.max(0, (pointDate - timelineStart) / DAY_MS);
          idealRemaining = Number(
            Math.max(0, totalTasks * (1 - daysFromStart / totalWindowDays)).toFixed(1)
          );
        }

        let actualRemaining = null;
        if (pointDate <= today) {
          const doneByDate = completedTasksList.filter(
            (task) => getCompletionDate(task) <= pointDate
          ).length;
          actualRemaining = Math.max(0, totalTasks - doneByDate);
        }

        let projectedRemaining = null;
        if (pointDate >= today && remainingCount > 0) {
          const daysAfterToday = Math.max(0, (pointDate - today) / DAY_MS);
          if (velocityPerDay > 0) {
            projectedRemaining = Number(
              Math.max(0, remainingCount - velocityPerDay * daysAfterToday).toFixed(1)
            );
          } else {
            projectedRemaining = remainingCount;
          }
        }

        burndownSeries.push({
          date: pointDate.toISOString(),
          label: formatShortDate(pointDate),
          idealRemaining,
          actualRemaining,
          projectedRemaining,
          isToday: pointDate.getTime() === today.getTime(),
          isDeadline: pointDate.getTime() === targetEndDate.getTime(),
        });
      }
    }

    return res.status(200).json({
      projectId: project._id,
      projectTitle: project.title,
      currentUserRole:
        req.userRole === 'admin' ? 'admin' : project.getMemberRole(req.user),
      activeSprint: matchedSprint
        ? {
            _id: matchedSprint._id,
            name: matchedSprint.name,
            startDate: matchedSprint.startDate,
            endDate: matchedSprint.endDate,
            status: matchedSprint.status,
          }
        : null,
      sprints: project.sprints || [],
      timeline: {
        startDate: timelineStart.toISOString(),
        targetEndDate: targetEndDate.toISOString(),
        deadlineSource,
        elapsedDays,
        totalWindowDays,
        daysRemainingToDeadline,
      },
      summary: {
        totalTasks,
        completedCount,
        remainingCount,
        inProgressCount,
        inReviewCount,
        todoCount,
        overdueCount,
        completionRate,
      },
      forecast: {
        status,
        healthScore,
        willFinishOnTime,
        predictedFinishDate: predictedFinishDate ? predictedFinishDate.toISOString() : null,
        daysVariance,
        velocityPerDay: Number(velocityPerDay.toFixed(2)),
        velocityPerWeek,
        requiredVelocityPerWeek: Number((requiredVelocityPerDay * 7).toFixed(2)),
        reasons,
      },
      burndownSeries,
      memberWorkload,
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Error calculating project health',
      error: error.message,
    });
  }
};

// @desc    Add a registered user to a project's team (Owner, Lead, or Global Admin)
// @route   POST /api/projects/:id/members
export const addProjectMember = async (req, res) => {
  try {
    const project = req.project;

    if (project.isArchived) {
      return res.status(400).json({ message: ARCHIVED_READ_ONLY_MESSAGE });
    }

    if (typeof req.body.email !== 'string' || !req.body.email.trim()) {
      return res.status(400).json({ message: 'A member email is required' });
    }

    const member = await User.findOne({
      email: req.body.email.trim().toLowerCase(),
    }).select('_id name email');

    if (!member) {
      return res.status(404).json({ message: 'No registered user found with that email' });
    }

    const alreadyMember = project.members.some(
      (projectMember) => projectMember.toString() === member._id.toString()
    );

    if (!alreadyMember) {
      project.members.push(member._id);

      const requestedRole = req.body.role;
      const canAssignLead = req.projectRole === 'owner' || req.projectRole === 'admin';
      const assignedRole =
        canAssignLead && requestedRole === 'lead' ? 'lead' : 'member';

      project.memberRoles.set(member._id.toString(), assignedRole);
      await project.save();

      await logActivity({
        project: project._id,
        actor: req.user,
        action: 'member_added',
        targetType: 'member',
        targetId: member._id,
        summary: `added ${member.name || member.email} as ${assignedRole}`,
        metadata: { memberId: member._id, role: assignedRole },
      });

      const actorName = req.userName || 'A teammate';
      await notifyUsers({
        recipientIds: [member._id],
        actorId: req.user,
        projectId: project._id,
        type: 'member_added',
        title: 'Added to project',
        message: `${actorName} added you to "${project.title}" as ${assignedRole}.`,
      });
    }

    await project.populate([
      { path: 'owner', select: 'name email role' },
      { path: 'members', select: 'name email role' },
    ]);

    return res
      .status(alreadyMember ? 200 : 201)
      .json(formatProject(project, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error adding project member', error: error.message });
  }
};

// @desc    Update a member's per-project role (Owner or Global Admin)
// @route   PATCH /api/projects/:id/members/:userId/role
export const updateMemberRole = async (req, res) => {
  try {
    const { role } = req.body;
    const { userId } = req.params;
    const project = req.project;

    if (project.isArchived) {
      return res.status(400).json({ message: ARCHIVED_READ_ONLY_MESSAGE });
    }

    if (!['lead', 'member'].includes(role)) {
      return res.status(400).json({ message: 'Project role must be lead or member' });
    }

    if (project.owner.toString() === userId.toString()) {
      return res.status(400).json({ message: 'Cannot change the role of the project owner' });
    }

    const isMember = project.members.some((m) => m.toString() === userId.toString());
    if (!isMember) {
      return res.status(404).json({ message: 'User is not a member of this project' });
    }

    project.memberRoles.set(userId.toString(), role);
    await project.save();

    await project.populate([
      { path: 'owner', select: 'name email role' },
      { path: 'members', select: 'name email role' },
    ]);

    const targetMember = project.members.find(
      (m) => m._id.toString() === userId.toString()
    );

    await logActivity({
      project: project._id,
      actor: req.user,
      action: 'member_role_updated',
      targetType: 'member',
      targetId: userId,
      summary: `changed ${targetMember?.name || 'a member'}'s role to ${role}`,
      metadata: { memberId: userId, role },
    });

    const actorName = req.userName || 'A teammate';
    await notifyUsers({
      recipientIds: [userId],
      actorId: req.user,
      projectId: project._id,
      type: 'project_updated',
      title: 'Project role updated',
      message: `${actorName} changed your role to ${role} in "${project.title}".`,
    });

    return res.status(200).json(formatProject(project, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error updating member role', error: error.message });
  }
};

// @desc    Update a project (Owner, Lead, or Global Admin)
// @route   PUT /api/projects/:id
export const updateProject = async (req, res) => {
  try {
    if (req.project?.isArchived) {
      return res.status(400).json({ message: ARCHIVED_READ_ONLY_MESSAGE });
    }

    const updates = {};
    const changedLabels = [];

    if (req.body.title !== undefined) {
      updates.title = req.body.title;
      changedLabels.push('title');
    }
    if (req.body.description !== undefined) {
      updates.description = req.body.description;
      changedLabels.push('description');
    }
    if (req.body.columns !== undefined) {
      updates.columns = req.body.columns;
      changedLabels.push('columns');
    }
    if (req.body.startDate !== undefined) {
      updates.startDate = req.body.startDate ? new Date(req.body.startDate) : null;
      changedLabels.push('start date');
    }
    if (req.body.targetEndDate !== undefined) {
      updates.targetEndDate = req.body.targetEndDate ? new Date(req.body.targetEndDate) : null;
      changedLabels.push('target deadline');
    }
    if (req.body.sprints !== undefined) {
      updates.sprints = sanitizeSprints(req.body.sprints);
      changedLabels.push('sprints');
    }

    const updatedProject = await Project.findByIdAndUpdate(
      req.params.id,
      updates,
      { returnDocument: 'after', runValidators: true }
    )
      .populate('owner', 'name email role')
      .populate('members', 'name email role');

    if (changedLabels.length > 0) {
      await logActivity({
        project: updatedProject._id,
        actor: req.user,
        action: 'project_updated',
        targetType: 'project',
        targetId: updatedProject._id,
        summary: `updated project ${changedLabels.join(', ')}`,
        metadata: { changedFields: changedLabels },
      });

      const actorName = req.userName || 'A teammate';
      await notifyUsers({
        recipientIds: getProjectTeamIds(updatedProject),
        actorId: req.user,
        projectId: updatedProject._id,
        type: 'project_updated',
        title: 'Project updated',
        message: `${actorName} updated ${changedLabels.join(', ')} in "${updatedProject.title}".`,
      });
    }

    return res.status(200).json(formatProject(updatedProject, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error updating project', error: error.message });
  }
};

// @desc    Delete a project, its tasks, activity logs, and notifications (Owner or Global Admin)
// @route   DELETE /api/projects/:id
export const deleteProject = async (req, res) => {
  try {
    const project = req.project || (await Project.findById(req.params.id));
    const teamIds = getProjectTeamIds(project);
    const projectTitle = project?.title || 'a project';

    await Promise.all([
      Task.deleteMany({ project: req.params.id }),
      ActivityLog.deleteMany({ project: req.params.id }),
      Notification.deleteMany({ project: req.params.id }),
    ]);
    await Project.findByIdAndDelete(req.params.id);

    if (teamIds.length) {
      const actorName = req.userName || 'A teammate';
      await notifyUsers({
        recipientIds: teamIds,
        actorId: req.user,
        projectId: null,
        type: 'project_updated',
        title: 'Project deleted',
        message: `${actorName} deleted project "${projectTitle}".`,
      });
    }

    return res.status(200).json({ message: 'Project deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Error deleting project', error: error.message });
  }
};