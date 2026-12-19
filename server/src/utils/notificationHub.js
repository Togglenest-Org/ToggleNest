import Notification from '../models/Notification.js';

// Map<userIdString, Set<ExpressResponse>>
const activeClients = new Map();

export const registerNotificationClient = (userId, res) => {
  const key = String(userId);
  if (!activeClients.has(key)) {
    activeClients.set(key, new Set());
  }
  activeClients.get(key).add(res);

  return () => {
    const clients = activeClients.get(key);
    if (!clients) return;
    clients.delete(res);
    if (clients.size === 0) {
      activeClients.delete(key);
    }
  };
};

const pushToUser = (userId, payload) => {
  const clients = activeClients.get(String(userId));
  if (!clients || clients.size === 0) return;

  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(frame);
    } catch {
      clients.delete(res);
    }
  }
};

export const getProjectTeamIds = (project) => {
  if (!project) return [];
  const ids = [project.owner, ...(project.members || [])]
    .map((member) => (member ? String(member._id || member) : ''))
    .filter(Boolean);
  return [...new Set(ids)];
};

/**
 * Persists notifications and pushes them in real time to connected recipients.
 * Never throws so a notification error will not break the primary API action.
 */
export const notifyUsers = async ({
  recipientIds = [],
  actorId = null,
  projectId = null,
  taskId = null,
  type,
  title,
  message,
}) => {
  try {
    const actorStr = actorId ? String(actorId) : '';
    const uniqueRecipients = [
      ...new Set(
        recipientIds
          .map((id) => (id ? String(id._id || id) : ''))
          .filter((id) => id && id !== actorStr),
      ),
    ];

    if (!uniqueRecipients.length) return [];

    const docs = uniqueRecipients.map((recipient) => ({
      recipient,
      actor: actorId || null,
      project: projectId || null,
      task: taskId || null,
      type,
      title,
      message,
    }));

    const created = await Notification.insertMany(docs);

    for (const doc of created) {
      pushToUser(doc.recipient, doc.toObject());
    }

    return created;
  } catch (error) {
    console.error('Notification dispatch failed:', error.message);
    return [];
  }
};