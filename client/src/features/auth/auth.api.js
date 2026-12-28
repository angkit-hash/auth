import { apiRequest } from '../../lib/api-client.js';

export const authApi = Object.freeze({
  register: (credentials) => apiRequest('/api/auth/register', { method: 'POST', body: credentials }),
  resendRegistrationOtp: (email) => apiRequest('/api/auth/resend-registration-otp', { method: 'POST', body: { email } }),
  verifyRegistrationOtp: (challenge) => apiRequest('/api/auth/verify-registration-otp', { method: 'POST', body: challenge }),
  login: (credentials) => apiRequest('/api/auth/login', { method: 'POST', body: credentials }),
  verifyLoginOtp: (challenge) => apiRequest('/api/auth/verify-otp', { method: 'POST', body: challenge }),
  requestPasswordReset: (email) => apiRequest('/api/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (challenge) => apiRequest('/api/auth/reset-password', { method: 'POST', body: challenge }),
});
