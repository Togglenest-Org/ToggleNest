import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

const request = async (promise) => {
  try {
    return (await promise).data;
  } catch (error) {
    return Promise.reject({
      message: error.response?.data?.message || error.message || 'Something went wrong. Please try again.',
      status: error.response?.status || 0,
    });
  }
};

const authConfig = (token, params) => ({
  headers: { Authorization: `Bearer ${token}` },
  ...(params ? { params } : {}),
});

const projectService = {
  list: (token, archived) =>
    request(
      api.get(
        '/projects',
        authConfig(token, archived ? { archived } : undefined),
      ),
    ),
  getHealth: (id, token, sprint) =>
    request(
      api.get(
        `/projects/${id}/health`,
        authConfig(token, sprint ? { sprint } : undefined),
      ),
    ),
  getActivity: (id, token, options = {}) => {
    const params = {};
    if (options.limit) params.limit = options.limit;
    if (options.targetType) params.targetType = options.targetType;
    return request(
      api.get(
        `/projects/${id}/activity`,
        authConfig(token, Object.keys(params).length ? params : undefined),
      ),
    );
  },
  create: (payload, token) => request(api.post('/projects', payload, authConfig(token))),
  addMember: (id, email, token, role) =>
    request(
      api.post(
        `/projects/${id}/members`,
        role ? { email, role } : { email },
        authConfig(token),
      ),
    ),
  updateMemberRole: (id, userId, role, token) =>
    request(
      api.patch(
        `/projects/${id}/members/${userId}/role`,
        { role },
        authConfig(token),
      ),
    ),
  setArchive: (id, isArchived, token) =>
    request(
      api.patch(
        `/projects/${id}/archive`,
        { isArchived },
        authConfig(token),
      ),
    ),
  update: (id, payload, token) => request(api.put(`/projects/${id}`, payload, authConfig(token))),
  remove: (id, token) => request(api.delete(`/projects/${id}`, authConfig(token))),
};

export default projectService;