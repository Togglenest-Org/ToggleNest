import express from 'express';
<<<<<<< HEAD
import {
  addProjectMember,
  createProject,
  deleteProject,
  getProjectById,
  getProjects,
  updateProject,
} from '../controllers/projectController.js';
=======
// Added updateProject and deleteProject to the import
import { createProject, getProjects, getProjectById, updateProject, deleteProject } from '../controllers/projectController.js';
>>>>>>> b66912f99a808f9302cef129f81e6c231d548308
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
<<<<<<< HEAD

router.post('/:id/members', addProjectMember);
=======
>>>>>>> b66912f99a808f9302cef129f81e6c231d548308

export default router;