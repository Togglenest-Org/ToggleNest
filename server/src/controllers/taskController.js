import Task from '../models/Task.js';
import Project from '../models/Project.js';

const isProjectMember = (project, userId) =>
  project.members.some((member) => member.toString() === userId.toString());

// @desc    Create a new task
// @route   POST /api/tasks
export const createTask = async (req, res) => {
  try {
    const { title, description, column, priority, projectId } = req.body;

    // Verify the project exists
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Security: Check if user is a member of this project
    if (!isProjectMember(project, req.user)) {
      return res.status(403).json({ message: 'Not authorized to add tasks to this project' });
    }

    const assignedTo = req.body.assignedTo === undefined
      ? [req.user.toString()]
      : req.body.assignedTo;
    if (!Array.isArray(assignedTo)) {
      return res.status(400).json({ message: 'Assignees must be a list of project members' });
    }
    if (assignedTo.some((memberId) => !project.members.some(
      (member) => member.toString() === String(memberId),
    ))) {
      return res.status(400).json({ message: 'Tasks can only be assigned to project members' });
    }

    const task = await Task.create({
      title,
      description,
      column: column || 'To Do',
      priority: priority || 'medium',
      project: projectId,
      assignedTo,
    });

    await task.populate('assignedTo', 'name email');
    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ message: 'Error creating task', error: error.message });
  }
};

<<<<<<< HEAD
// @desc    Get all tasks in projects the logged-in user belongs to
// @route   GET /api/tasks
export const getAllTasks = async (req, res) => {
  try {
    const projects = await Project.find({ members: req.user }).select('_id');
    const tasks = await Task.find({ project: { $in: projects.map((project) => project._id) } })
=======
// @desc    Get ALL tasks for the logged-in user (for the global backlog)
// @route   GET /api/tasks
export const getAllTasks = async (req, res) => {
  try {
    // Find all tasks where this user is assigned
    const tasks = await Task.find({ assignedTo: req.user })
>>>>>>> b66912f99a808f9302cef129f81e6c231d548308
      .populate('project', 'title') // TasksPage needs this to display the project title!
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 });

    res.status(200).json(tasks);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching all tasks', error: error.message });
  }
};

// @desc    Get all tasks for a specific project
// @route   GET /api/tasks/:id
export const getTasks = async (req, res) => {
  try {
<<<<<<< HEAD
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    if (!isProjectMember(project, req.user)) {
      return res.status(403).json({ message: 'Not authorized to view this project' });
    }

=======
    // Fixed: req.params.id (lowercase 'i')
>>>>>>> b66912f99a808f9302cef129f81e6c231d548308
    const tasks = await Task.find({ project: req.params.id })
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 });

    res.status(200).json(tasks);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching tasks', error: error.message });
  }
};

// @desc    Update a task (e.g., Drag and Drop status change)
// @route   PATCH /api/tasks/:id
export const updateTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const project = await Project.findById(task.project);
    if (!project || !isProjectMember(project, req.user)) {
      return res.status(403).json({ message: 'Not authorized to update this task' });
    }

    if (req.body.assignedTo !== undefined) {
      if (!Array.isArray(req.body.assignedTo)) {
        return res.status(400).json({ message: 'Assignees must be a list of project members' });
      }
      if (req.body.assignedTo.some((memberId) => !project.members.some(
        (member) => member.toString() === String(memberId),
      ))) {
        return res.status(400).json({ message: 'Tasks can only be assigned to project members' });
      }
    }

    const updates = {};
    for (const field of ['title', 'description', 'column', 'priority', 'dueDate', 'tags', 'checklists', 'assignedTo']) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    const updatedTask = await Task.findByIdAndUpdate(
      req.params.id,
<<<<<<< HEAD
      updates,
      { returnDocument: 'after', runValidators: true },
    ).populate('assignedTo', 'name email');
=======
      req.body,
     { returnDocument: 'after' } // Returns the newly updated task
    );
>>>>>>> b66912f99a808f9302cef129f81e6c231d548308

    res.status(200).json(updatedTask);
  } catch (error) {
    res.status(500).json({ message: 'Error updating task', error: error.message });
  }
};

// @desc    Delete a task
// @route   DELETE /api/tasks/:id
export const deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

<<<<<<< HEAD
    const project = await Project.findById(task.project);
    if (!project || !isProjectMember(project, req.user)) {
      return res.status(403).json({ message: 'Not authorized to delete this task' });
    }

=======
>>>>>>> b66912f99a808f9302cef129f81e6c231d548308
    await Task.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'Task deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting task', error: error.message });
  }
};