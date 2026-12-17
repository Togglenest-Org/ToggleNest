import express from 'express';
import {
  addProjectMember,
  createProject,
  deleteProject,
  getProjectActivity,
  getProjectById,
  getProjectHealth,
  getProjects,
  toggleArchiveProject,
  updateMemberRole,
  updateProject,
} from '../controllers/projectController.js';
import { protect, requireProjectRole, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Apply authentication to ALL project routes
router.use(protect);

router.route('/')
  .post(requireRole('admin', 'manager'), createProject)
  .get(getProjects);

router.route('/:id')
  .get(requireProjectRole('owner', 'lead', 'member'), getProjectById)
  .put(requireProjectRole('owner', 'lead'), updateProject)
  .delete(requireProjectRole('owner'), deleteProject);

router.patch(
  '/:id/archive',
  requireProjectRole('owner'),
  toggleArchiveProject
);

router.get(
  '/:id/health',
  requireProjectRole('owner', 'lead', 'member'),
  getProjectHealth
);

router.get(
  '/:id/activity',
  requireProjectRole('owner', 'lead', 'member'),
  getProjectActivity
);

router.post(
  '/:id/members',
  requireProjectRole('owner', 'lead'),
  addProjectMember
);

router.patch(
  '/:id/members/:userId/role',
  requireProjectRole('owner'),
  updateMemberRole
);

export default router;