import express from 'express';
import {
  addProjectMember,
  createProject,
  deleteProject,
  getProjectById,
  getProjects,
  updateMemberRole,
  updateProject,
} from '../controllers/projectController.js';
import { protect, requireProjectRole, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Apply authentication to ALL project routes
router.use(protect);

router.route('/')
  // Remove requireRole('admin', 'manager') if standard members should also create projects
  .post(requireRole('admin', 'manager'), createProject)
  .get(getProjects);

router.route('/:id')
  .get(requireProjectRole('owner', 'lead', 'member'), getProjectById)
  .put(requireProjectRole('owner', 'lead'), updateProject)
  .delete(requireProjectRole('owner'), deleteProject);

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