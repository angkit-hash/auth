import { Resend } from 'resend';

export async function sendOtp(email, otp, purpose = 'login') {
  const apiKey = process.env.RESEND_API_KEY;

  // Local development fallback: show the code in the API terminal.
  // In production, fail closed rather than silently skipping email delivery.
  if (!apiKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('RESEND_API_KEY must be configured in production.');
    }
    console.log(`\\n[DEV OTP] ${email}: ${otp}\\n`);
    return;
  }

  const resend = new Resend(apiKey);
  const ttl = Number(process.env.OTP_TTL_MINUTES || 5);
  const from = process.env.RESEND_FROM || 'Your App <onboarding@resend.dev>';
  const isReset = purpose === 'password_reset';
  const subject = isReset ? 'Your password reset code' : 'Your sign-in verification code';
  const heading = isReset ? 'Reset your password' : 'Your sign-in code';
  const intro = isReset ? 'Use this one-time password to reset your account password.' : 'Use this one-time password to finish signing in.';
  const textBody = isReset ? `Your password reset code is ${otp}. It expires in ${ttl} minutes. If you did not request this, ignore this email.` : `Your sign-in code is ${otp}. It expires in ${ttl} minutes. Never share it with anyone.`;

  const { data, error } = await resend.emails.send({
    from,
    to: [email],
    subject,
    text: textBody,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#172033">
        <h2 style="margin-bottom:8px">${heading}</h2>
        <p>${intro}</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:18px;background:#f3f4f6;border-radius:12px;text-align:center">${otp}</div>
        <p>This code expires in ${ttl} minutes. Never share it with anyone.</p>
        <p style="color:#64748b;font-size:12px">If you did not request this code, you can safely ignore this email.</p>
      </div>`
  });

  if (error) {
    throw new Error(`Resend email delivery failed: ${error.message}`);
  }
  return data;
}
