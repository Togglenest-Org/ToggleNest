import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Generate a JWT token containing user ID and role
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// @desc    Register a new user
// @route   POST /api/auth/register
export const registerUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!name?.trim() || !normalizedEmail || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Allow 'member' or 'manager' on self-signup; block public 'admin' escalation
    const allowedSignupRoles = ['manager', 'member'];
    const assignedRole = allowedSignupRoles.includes(role) ? role : 'member';

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: assignedRole,
    });

    return res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      token: generateToken(user._id, user.role),
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Authenticate a user
// @route   POST /api/auth/login
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!normalizedEmail || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: normalizedEmail });

    if (user && (await bcrypt.compare(password, user.password))) {
      const userRole = user.role || 'member';
      return res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        role: userRole,
        avatar: user.avatar,
        token: generateToken(user._id, userRole),
      });
    }

    return res.status(401).json({ message: 'Invalid email or password' });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Get current authenticated user and live role
// @route   GET /api/auth/me
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.status(200).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role || 'member',
      avatar: user.avatar,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Update the authenticated user's profile
// @route   PUT /api/auth/profile
export const updateUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim()) {
        return res.status(400).json({ message: 'Name is required' });
      }
      user.name = req.body.name.trim();
    }

    if (req.body.email !== undefined) {
      if (typeof req.body.email !== 'string' || !req.body.email.trim()) {
        return res.status(400).json({ message: 'Email is required' });
      }
      user.email = req.body.email.trim().toLowerCase();
    }

    if (req.body.avatar !== undefined) {
      const avatar = req.body.avatar;
      const validImageData =
        avatar === '' ||
        (typeof avatar === 'string' &&
          avatar.length <= 3 * 1024 * 1024 &&
          /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar));

      if (!validImageData) {
        return res.status(400).json({ message: 'Profile photo must be a valid image under 2 MB' });
      }
      user.avatar = avatar;
    }

    await user.save();

    return res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role || 'member',
      avatar: user.avatar,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Email is already in use' });
    }
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    List all users (Admin only)
// @route   GET /api/auth/users
export const getUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select('_id name email role avatar createdAt')
      .sort({ createdAt: -1 });
    return res.status(200).json(users);
  } catch (error) {
    return res.status(500).json({ message: 'Error fetching users', error: error.message });
  }
};

// @desc    Update a user's global role (Admin only)
// @route   PATCH /api/auth/users/:userId/role
export const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    const validRoles = ['admin', 'manager', 'member'];

    if (!validRoles.includes(role)) {
      return res.status(400).json({ message: `Role must be one of: ${validRoles.join(', ')}` });
    }

    if (req.params.userId === req.user && role !== 'admin') {
      return res.status(400).json({ message: 'Admins cannot demote their own account' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.userId,
      { role },
      { returnDocument: 'after', runValidators: true }
    ).select('_id name email role avatar');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.status(200).json(user);
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    return res.status(500).json({ message: 'Error updating user role', error: error.message });
  }
};

// @desc    Generate a password reset token (15-min expiry)
// @route   POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  try {
    const normalizedEmail =
      typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!normalizedEmail) {
      return res.status(400).json({ message: 'Please provide your account email' });
    }

    const user = await User.findOne({ email: normalizedEmail });

    // Uniform response prevents callers from checking which emails are registered
    if (!user) {
      return res.status(200).json({
        message: 'If an account with that email exists, a reset link has been generated.',
      });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetUrl = `${clientUrl}/reset-password/${rawToken}`;

    console.log(`[Password Reset] ${user.email} -> ${resetUrl}`);

    const response = {
      message: 'If an account with that email exists, a reset link has been generated.',
    };

    if (process.env.NODE_ENV !== 'production') {
      response.devResetUrl = resetUrl;
      response.devResetToken = rawToken;
    }

    return res.status(200).json(response);
  } catch (error) {
    return res.status(500).json({ message: 'Error generating reset link', error: error.message });
  }
};

// @desc    Reset password using a valid reset token
// @route   POST /api/auth/reset-password/:token
export const resetPassword = async (req, res) => {
  try {
    const { password } = req.body;

    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const hashedToken = crypto
      .createHash('sha256')
      .update(req.params.token)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Reset link is invalid or has expired' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await user.save();

    return res.status(200).json({
      message: 'Password updated successfully. You can now sign in.',
    });
  } catch (error) {
    return res.status(500).json({ message: 'Error resetting password', error: error.message });
  }
};