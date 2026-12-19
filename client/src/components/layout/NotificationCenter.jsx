import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import projectService from '../../services/projectService';

export default function NotificationCenter() {
  const { token, user } = useAuth();
  const [notification, setNotification] = useState(null);

  useEffect(() => {
    if (!token || !user?._id) return undefined;

    let active = true;
    let hideTimer;

    const storageKey = `togglenest-seen-board-notifications-${user._id}`;

    const checkNotifications = async () => {
      try {
        const projects = await projectService.list(token);

        const activityResults = await Promise.all(
          projects.map(async (project) => {
            try {
              const result = await projectService.getActivity(
                project._id,
                token,
                { limit: 50, targetType: 'member' },
              );

              return (result.items || []).map((item) => ({
                ...item,
                projectTitle: project.title,
              }));
            } catch {
              return [];
            }
          }),
        );

        if (!active) return;

        const seen = new Set(
          JSON.parse(localStorage.getItem(storageKey) || '[]'),
        );

        const newEvents = activityResults
          .flat()
          .filter((item) => {
            const actorId = item.actor?._id || item.actor;
            return (
              item.action === 'member_added' &&
              String(item.targetId) === String(user._id) &&
              String(actorId) !== String(user._id) &&
              !seen.has(String(item._id))
            );
          })
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime(),
          );

        if (newEvents.length) {
          const updatedSeen = [
            ...seen,
            ...newEvents.map((item) => String(item._id)),
          ];

          localStorage.setItem(
            storageKey,
            JSON.stringify(updatedSeen),
          );

          setNotification(newEvents[0]);

          window.clearTimeout(hideTimer);
          hideTimer = window.setTimeout(() => {
            if (active) setNotification(null);
          }, 5000);
        }
      } catch (error) {
        console.error('Notification error:', error);
      }
    };

    checkNotifications();

    const interval = window.setInterval(checkNotifications, 15000);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.clearTimeout(hideTimer);
    };
  }, [token, user?._id]);

  if (!notification) return null;

  return (
    <div className="fixed right-4 top-20 z-[100] w-[calc(100%-2rem)] max-w-sm animate-fade-in rounded-xl border border-neutral-200 bg-white p-4 shadow-xl">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <Bell className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-neutral-900">
            New board notification
          </p>

          <p className="mt-1 text-sm text-neutral-600">
            You have been added to the board{' '}
            <strong>{notification.projectTitle}</strong>.
          </p>

          <p className="mt-1 text-xs text-neutral-400">
            {notification.summary}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNotification(null)}
          className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
          aria-label="Close notification"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}