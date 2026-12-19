import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Project from '../models/Project.js';

export const protect = async (req, res, next) => {
  if (!req.headers.authorization || !req.headers.authorization.startsWith('Bearer')) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const token = req.headers.authorization.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select('_id role name');
    if (!user) {
      return res.status(401).json({ message: 'Not authorized, user not found' });
    }

    // Keep req.user as an ID string so existing controllers remain compatible
    req.user = user._id.toString();
    req.userRole = user.role || 'member';
    req.userName = user.name || 'A teammate';
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

// Global RBAC guard: e.g., requireRole('admin', 'manager')
export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!allowedRoles.includes(req.userRole)) {
    return res.status(403).json({
      message: `Access denied. Required role: ${allowedRoles.join(' or ')}`,
    });
  }
  return next();
};

// Project RBAC guard for routes where :id or :projectId is a Project ID
export const requireProjectRole = (...allowedProjectRoles) => async (req, res, next) => {
  try {
    const projectId = req.params.projectId || req.params.id;
    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (req.userRole === 'admin') {
      req.project = project;
      req.projectRole = 'admin';
      return next();
    }

    const projectRole = project.getMemberRole(req.user);

    if (!projectRole || !allowedProjectRoles.includes(projectRole)) {
      return res.status(403).json({
        message: `Project access denied. Required project role: ${allowedProjectRoles.join(' or ')}`,
      });
    }

    req.project = project;
    req.projectRole = projectRole;
    return next();
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid project ID' });
    }
    return res.status(500).json({ message: 'Error verifying project permissions', error: error.message });
  }
};