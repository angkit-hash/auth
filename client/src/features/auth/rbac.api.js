import { apiRequest } from '../../lib/api-client.js';

export const getMyAccess = (token) => apiRequest('/api/rbac/me', { token });
export const getRoles = (token) => apiRequest('/api/rbac/roles', { token });
export const getUsers = (token) => apiRequest('/api/rbac/users', { token });
export const createRole = (token, role) => apiRequest('/api/rbac/roles', { method: 'POST', body: role, token });
export const updateRole = (token, roleId, changes) => apiRequest(`/api/rbac/roles/${encodeURIComponent(roleId)}`, { method: 'PATCH', body: changes, token });
export const assignUserRoles = (token, userId, roles) => apiRequest(`/api/rbac/users/${encodeURIComponent(userId)}/roles`, { method: 'PUT', body: { roles }, token });
