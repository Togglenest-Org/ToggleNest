import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        'project_created',
        'project_updated',
        'project_archived',
        'project_restored',
        'member_added',
        'member_role_updated',
        'task_created',
        'task_moved',
        'task_completed',
        'task_reopened',
        'task_updated',
        'task_deleted',
      ],
    },
    targetType: {
      type: String,
      enum: ['project', 'task', 'member'],
      default: 'project',
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

activityLogSchema.index({ project: 1, createdAt: -1 });

export default mongoose.model('ActivityLog', activityLogSchema);