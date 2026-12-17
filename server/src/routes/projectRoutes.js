import express from 'express';
import {
  addProjectMember,
  createProject,
  deleteProject,
  getProjectById,
  getProjects,
  updateProject,
} from '../controllers/projectController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Apply the protect middleware to ALL project routes
router.use(protect); 

router.route('/')
  .post(createProject)
  .get(getProjects);

router.route('/:id')
  .get(getProjectById)
  .put(updateProject)    // <-- Added this for frontend updates
  .delete(deleteProject); // <-- Added this for frontend deletions

router.post('/:id/members', addProjectMember);

export default router;