import mongoose from 'mongoose';

const sprintSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['planned', 'active', 'completed'],
      default: 'active',
    },
  },
  { _id: true }
);

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    // Per-project role overrides keyed by userId string ('lead' | 'member')
    memberRoles: {
      type: Map,
      of: {
        type: String,
        enum: ['lead', 'member'],
        default: 'member',
      },
      default: {},
    },
    // Default Kanban columns for this project
    columns: {
      type: [String],
      default: ['To Do', 'In Progress', 'In Review', 'Done'],
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    targetEndDate: {
      type: Date,
      default: null,
    },
    sprints: {
      type: [sprintSchema],
      default: [],
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    archivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

// Resolves a user's effective role in this project: 'owner' | 'lead' | 'member' | null
projectSchema.methods.getMemberRole = function (userId) {
  if (!userId) return null;

  const uid = userId.toString();
  const ownerId = this.owner?._id ? this.owner._id.toString() : this.owner.toString();

  if (ownerId === uid) return 'owner';

  const isMember = this.members.some(
    (m) => (m?._id ? m._id.toString() : m.toString()) === uid
  );
  if (!isMember) return null;

  return this.memberRoles?.get(uid) || 'member';
};

export default mongoose.model('Project', projectSchema);