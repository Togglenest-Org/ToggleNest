import ActivityLog from '../models/ActivityLog.js';

export const logActivity = async ({
  project,
  actor,
  action,
  targetType = 'project',
  targetId = null,
  summary,
  metadata = {},
}) => {
  if (!project || !actor || !action || !summary) return null;

  try {
    return await ActivityLog.create({
      project,
      actor,
      action,
      targetType,
      targetId,
      summary,
      metadata,
    });
  } catch (error) {
    console.error('[ActivityLog] Failed to record activity:', error.message);
    return null;
  }
};