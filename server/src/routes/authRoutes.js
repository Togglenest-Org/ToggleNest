import express from 'express';
import {
  registerUser,
  loginUser,
  getMe,
  updateUserProfile,
  getUsers,
  updateUserRole,
  forgotPassword,
  resetPassword,
} from '../controllers/authController.js';
import { protect, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Public auth routes
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/:token', resetPassword);

// Authenticated user routes
router.get('/me', protect, getMe);
router.put('/profile', protect, updateUserProfile);

// Admin-only user role management
router.get('/users', protect, requireRole('admin'), getUsers);
router.patch('/users/:userId/role', protect, requireRole('admin'), updateUserRole);

export default router;