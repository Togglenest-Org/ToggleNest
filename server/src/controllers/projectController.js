import Project from '../models/Project.js';
import Task from '../models/Task.js';
import User from '../models/User.js';

const formatProject = (project, userId, userRole) => ({
  ...project.toObject({ flattenMaps: true }),
  currentUserRole: userRole === 'admin' ? 'admin' : project.getMemberRole(userId),
});

// @desc    Create a new project (Global admin or manager)
// @route   POST /api/projects
export const createProject = async (req, res) => {
  try {
    const { title, description } = req.body;

    const project = await Project.create({
      title,
      description,
      owner: req.user,
      members: [req.user],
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

// @desc    Get all projects for the logged-in user (Global admins see all)
// @route   GET /api/projects
export const getProjects = async (req, res) => {
  try {
    const filter = req.userRole === 'admin' ? {} : { members: req.user };

    const projects = await Project.find(filter)
      .populate('owner', 'name email role')
      .populate('members', 'name email role')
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
      .populate('members', 'name email role');

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    return res.status(200).json(formatProject(project, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error fetching project', error: error.message });
  }
};

// @desc    Add a registered user to a project's team (Owner, Lead, or Global Admin)
// @route   POST /api/projects/:id/members
export const addProjectMember = async (req, res) => {
  try {
    const project = req.project; // Loaded and verified by requireProjectRole

    if (typeof req.body.email !== 'string' || !req.body.email.trim()) {
      return res.status(400).json({ message: 'A member email is required' });
    }

    const member = await User.findOne({
      email: req.body.email.trim().toLowerCase(),
    }).select('_id');

    if (!member) {
      return res.status(404).json({ message: 'No registered user found with that email' });
    }

    const alreadyMember = project.members.some(
      (projectMember) => projectMember.toString() === member._id.toString()
    );

    if (!alreadyMember) {
      project.members.push(member._id);

      // Owners and global admins may optionally assign 'lead' on invite; leads add as 'member'
      const requestedRole = req.body.role;
      const canAssignLead = req.projectRole === 'owner' || req.projectRole === 'admin';
      const assignedRole =
        canAssignLead && requestedRole === 'lead' ? 'lead' : 'member';

      project.memberRoles.set(member._id.toString(), assignedRole);
      await project.save();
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

    return res.status(200).json(formatProject(project, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error updating member role', error: error.message });
  }
};

// @desc    Update a project (Owner, Lead, or Global Admin)
// @route   PUT /api/projects/:id
export const updateProject = async (req, res) => {
  try {
    const updates = {};
    if (req.body.title !== undefined) updates.title = req.body.title;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.columns !== undefined) updates.columns = req.body.columns;

    const updatedProject = await Project.findByIdAndUpdate(
      req.params.id,
      updates,
      { returnDocument: 'after', runValidators: true }
    )
      .populate('owner', 'name email role')
      .populate('members', 'name email role');

    return res.status(200).json(formatProject(updatedProject, req.user, req.userRole));
  } catch (error) {
    return res.status(500).json({ message: 'Error updating project', error: error.message });
  }
};

// @desc    Delete a project and its tasks (Owner or Global Admin)
// @route   DELETE /api/projects/:id
export const deleteProject = async (req, res) => {
  try {
    await Task.deleteMany({ project: req.params.id });
    await Project.findByIdAndDelete(req.params.id);
    return res.status(200).json({ message: 'Project deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Error deleting project', error: error.message });
  }
};