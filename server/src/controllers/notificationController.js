import Notification from '../models/Notification.js';
import { registerNotificationClient } from '../utils/notificationHub.js';

export const listNotifications = async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 25));
    const [items, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      Notification.countDocuments({ recipient: req.user, isRead: false }),
    ]);

    return res.json({ items, unreadCount });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const streamNotifications = (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(': connected\n\n');

  const unregister = registerNotificationClient(req.user, res);
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      unregister();
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unregister();
    res.end();
  });
};

export const markNotificationRead = async (req, res) => {
  try {
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user },
      { isRead: true },
      { new: true },
    );
    if (!updated) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    return res.json(updated);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user, isRead: false },
      { isRead: true },
    );
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};