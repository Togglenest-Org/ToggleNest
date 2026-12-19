import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, CheckCircle2, ClipboardList, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import notificationService from '../../services/notificationService';

const formatTimeAgo = (iso) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

const TYPE_ICON = {
  task_completed: { icon: CheckCircle2, style: 'bg-emerald-50 text-emerald-600' },
  task_assigned: { icon: ClipboardList, style: 'bg-indigo-50 text-indigo-600' },
  member_added: { icon: UserPlus, style: 'bg-amber-50 text-amber-600' },
};

const getInitialPermission = () => {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
};

export default function NotificationCenter() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const containerRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [permission, setPermission] = useState(getInitialPermission);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;

    const loadInitial = async () => {
      try {
        const data = await notificationService.list(token);
        if (active) {
          setItems(data.items || []);
          setUnreadCount(data.unreadCount || 0);
        }
      } catch {
        // Keep navbar quiet if notifications fail to load
      }
    };

    loadInitial();

    const unsubscribe = notificationService.subscribe(token, (incoming) => {
      if (!active) return;

      setItems((current) => {
        if (current.some((item) => item._id === incoming._id)) return current;
        return [incoming, ...current].slice(0, 30);
      });
      setUnreadCount((count) => count + 1);

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        new window.Notification(incoming.title, {
          body: incoming.message,
          tag: incoming._id,
        });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [token]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  if (!token) return null;

  const handleEnableBrowserPush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const result = await window.Notification.requestPermission();
    setPermission(result);
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    try {
      await notificationService.markAllRead(token);
      setItems((current) => current.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore transient errors
    }
  };

  const handleItemClick = async (item) => {
    if (!item.isRead) {
      try {
        await notificationService.markRead(item._id, token);
        setItems((current) =>
          current.map((entry) =>
            entry._id === item._id ? { ...entry, isRead: true } : entry,
          ),
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        // Continue navigating even if read update fails
      }
    }

    setOpen(false);
    if (item.project) {
      navigate(`/kanban?projectId=${item.project}`);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-9 w-9 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-600 transition hover:bg-neutral-50 hover:text-neutral-900"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
            <h3 className="text-sm font-semibold text-neutral-900">Notifications</h3>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            ) : null}
          </div>

          {permission === 'default' ? (
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
              <span>Turn on desktop push alerts?</span>
              <button
                type="button"
                onClick={handleEnableBrowserPush}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-700"
              >
                <BellRing className="h-3 w-3" />
                Enable
              </button>
            </div>
          ) : null}

          <div className="max-h-80 divide-y divide-neutral-100 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-neutral-500">
                You&apos;re all caught up.
              </p>
            ) : (
              items.map((item) => {
                const meta = TYPE_ICON[item.type] || {
                  icon: Bell,
                  style: 'bg-neutral-100 text-neutral-600',
                };
                const Icon = meta.icon;

                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-neutral-50 ${
                      item.isRead ? 'bg-white' : 'bg-indigo-50/30'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.style}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-neutral-900">
                          {item.title}
                        </p>
                        {!item.isRead ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-neutral-600">{item.message}</p>
                      <p className="mt-1 text-[11px] text-neutral-400">
                        {formatTimeAgo(item.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}