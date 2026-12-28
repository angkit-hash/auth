import { Resend } from 'resend';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let resendClient;

function getResendClient() {
  if (!env.RESEND_API_KEY) return null;
  resendClient ??= new Resend(env.RESEND_API_KEY);
  return resendClient;
}

export async function sendOtpEmail(email, otp, purpose) {
  const resend = getResendClient();
  if (!resend) {
    if (env.NODE_ENV === 'development') {
      logger.warn('Development-only OTP output; no email was sent', { recipient: email, otp });
      return;
    }
    throw new Error('Email delivery is not configured.');
  }

  const ttl = env.OTP_TTL_MINUTES;
  const isPasswordReset = purpose === 'password_reset';
  const isRegistration = purpose === 'registration';
  const subject = isPasswordReset ? 'Your Northstar password reset code' : isRegistration ? 'Verify your Northstar email address' : 'Your Northstar sign-in code';
  const heading = isPasswordReset ? 'Reset your password' : isRegistration ? 'Verify your email address' : 'Verify your sign-in';
  const instruction = isPasswordReset
    ? 'Use this one-time code to reset your Northstar account password.'
    : isRegistration ? 'Use this one-time code to verify your email address and activate your Northstar account.'
    : 'Use this one-time code to finish signing in to Northstar.';
  const text = `${instruction}\n\nYour code is ${otp}. It expires in ${ttl} minutes. Never share this code with anyone.`;
  const html = `
    <div style="background:#f6f8fb;padding:32px 16px;font-family:Arial,sans-serif;color:#172033">
      <div style="max-width:480px;margin:auto;background:#fff;border:1px solid #e6eaf0;border-radius:16px;padding:32px">
        <p style="font-size:11px;letter-spacing:2px;font-weight:700;color:#64748b">NORTHSTAR IDENTITY</p>
        <h1 style="font-size:24px;margin:24px 0 8px">${heading}</h1>
        <p style="font-size:14px;line-height:1.6;color:#475569">${instruction}</p>
        <div style="margin:24px 0;padding:20px;background:#f1f5f9;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:9px">${otp}</div>
        <p style="font-size:13px;color:#475569">This code expires in ${ttl} minutes. Never share it with anyone.</p>
        <p style="margin-top:28px;font-size:11px;color:#94a3b8">If you did not request this code, you can safely ignore this email.</p>
      </div>
    </div>`;

  const { data, error } = await resend.emails.send({
    from: env.RESEND_FROM,
    to: [email],
    subject,
    text,
    html,
  });
  if (error) {
    logger.error('Resend delivery failed', { name: error.name, message: error.message });
    throw new Error('Email delivery failed.');
  }
  return data;
}
