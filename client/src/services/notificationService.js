const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const authHeaders = (token) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
});

const notificationService = {
  async list(token, limit = 25) {
    const res = await fetch(`${API_BASE}/notifications?limit=${limit}`, {
      headers: authHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load notifications');
    return data;
  },

  async markRead(id, token) {
    const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
      method: 'PATCH',
      headers: authHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to mark notification read');
    return data;
  },

  async markAllRead(token) {
    const res = await fetch(`${API_BASE}/notifications/read-all`, {
      method: 'PATCH',
      headers: authHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to mark all notifications read');
    return data;
  },

  subscribe(token, onNotification) {
    const controller = new AbortController();
    let stopped = false;

    const connect = async () => {
      while (!stopped) {
        try {
          const res = await fetch(`${API_BASE}/notifications/stream`, {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'text/event-stream',
            },
            signal: controller.signal,
          });

          if (!res.ok || !res.body) {
            throw new Error(`Stream status ${res.status}`);
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (!stopped) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split('\n\n');
            buffer = chunks.pop() || '';

            for (const chunk of chunks) {
              const dataLine = chunk
                .split('\n')
                .find((line) => line.startsWith('data:'));
              if (!dataLine) continue;

              try {
                const payload = JSON.parse(dataLine.slice(5).trim());
                onNotification(payload);
              } catch {
                // Ignore non-JSON heartbeat frames
              }
            }
          }
        } catch {
          if (stopped) return;
          await new Promise((resolve) => setTimeout(resolve, 4000));
        }
      }
    };

    connect();

    return () => {
      stopped = true;
      controller.abort();
    };
  },
};

export default notificationService;