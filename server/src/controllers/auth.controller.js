import * as authService from '../services/auth.service.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema,
  resendRegistrationOtpSchema,
} from '../validators/auth.validators.js';

export const register = asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const result = await authService.register(input);
  res.status(201).json(result);
});

export const login = asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  res.json(await authService.login(input));
});

export const resendRegistrationOtp = asyncHandler(async (req, res) => {
  const input = resendRegistrationOtpSchema.parse(req.body);
  res.json(await authService.resendRegistrationOtp(input));
});

export const verifyRegistrationOtp = asyncHandler(async (req, res) => {
  const input = verifyOtpSchema.parse(req.body);
  res.json(await authService.verifyRegistrationOtp(input));
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const input = forgotPasswordSchema.parse(req.body);
  res.json(await authService.forgotPassword(input));
});

export const resetPassword = asyncHandler(async (req, res) => {
  const input = resetPasswordSchema.parse(req.body);
  res.json(await authService.resetPassword(input));
});

export const verifyLoginOtp = asyncHandler(async (req, res) => {
  const input = verifyOtpSchema.parse(req.body);
  res.json(await authService.verifyLoginOtp(input));
});

export const me = asyncHandler(async (req, res) => {
  res.json(await authService.getCurrentUser(req.auth.sub));
});
