import Project from '../models/Project.js';
import User from '../models/User.js';

// @desc    Create a new project
// @route   POST /api/projects
export const createProject = async (req, res) => {
  try {
    const { title, description } = req.body;

    const project = await Project.create({
      title,
      description,
      owner: req.user, // Got this from the protect middleware!
      members: [req.user], // Owner is automatically a member
    });

    res.status(201).json(project);
  } catch (error) {
    res.status(500).json({ message: 'Error creating project', error: error.message });
  }
};

// @desc    Get all projects for the logged-in user
// @route   GET /api/projects
export const getProjects = async (req, res) => {
  try {
    // Find projects where the user is a member
    const projects = await Project.find({ members: req.user })
      .populate('owner', 'name email') // Replaces the owner ID with their actual name/email
      .populate('members', 'name email')
      .sort({ updatedAt: -1 });

    res.status(200).json(projects);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching projects', error: error.message });
  }
};

// @desc    Get a single project by ID
// @route   GET /api/projects/:id
export const getProjectById = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email')
      .populate('members', 'name email');

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Security check: ensure user is a member of this project
    if (!project.members.some((member) => member._id.toString() === req.user.toString())) {
      return res.status(403).json({ message: 'Not authorized to view this project' });
    }

    res.status(200).json(project);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching project', error: error.message });
  }
};

<<<<<<< HEAD
// @desc    Add a registered user to a project's team
// @route   POST /api/projects/:id/members
export const addProjectMember = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (project.owner.toString() !== req.user.toString()) {
      return res.status(403).json({ message: 'Only the project owner can add team members' });
    }

    if (typeof req.body.email !== 'string' || !req.body.email.trim()) {
      return res.status(400).json({ message: 'A member email is required' });
    }

    const member = await User.findOne({ email: req.body.email.trim().toLowerCase() }).select('_id');
    if (!member) {
      return res.status(404).json({ message: 'No registered user found with that email' });
    }

    const alreadyMember = project.members.some(
      (projectMember) => projectMember.toString() === member._id.toString(),
    );
    if (!alreadyMember) {
      project.members.push(member._id);
      await project.save();
    }

    await project.populate([
      { path: 'owner', select: 'name email' },
      { path: 'members', select: 'name email' },
    ]);

    return res.status(alreadyMember ? 200 : 201).json(project);
  } catch (error) {
    return res.status(500).json({ message: 'Error adding project member', error: error.message });
  }
};

=======
>>>>>>> b66912f99a808f9302cef129f81e6c231d548308
// @desc    Update a project
// @route   PUT (or PATCH) /api/projects/:id
export const updateProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });
    
    // Security: Only the owner can update the project
    if (project.owner.toString() !== req.user.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this project' });
    }

    const updatedProject = await Project.findByIdAndUpdate(req.params.id, req.body,{ returnDocument: 'after' });
    res.status(200).json(updatedProject);
  } catch (error) {
    res.status(500).json({ message: 'Error updating project', error: error.message });
  }
};

// @desc    Delete a project
// @route   DELETE /api/projects/:id
export const deleteProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    // Security: Only the owner can delete the project
    if (project.owner.toString() !== req.user.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this project' });
    }

    await Project.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'Project deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting project', error: error.message });
  }
};