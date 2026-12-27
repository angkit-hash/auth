import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Eye, EyeOff, Fingerprint, KeyRound, LockKeyhole, Mail, ShieldCheck, Sparkles, UserRound, Zap } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export default function App() {
  const [mode, setMode] = useState('login');
  const [step, setStep] = useState('credentials');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [resetChallengeId, setResetChallengeId] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState(null);

  const request = async (path, body) => {
    const response = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  };

  async function handleSubmit(e) {
    e.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      if (mode === 'register') {
        const data = await request('/api/auth/register', { username, email, password });
        setNotice(data.message); setMode('login'); setPassword('');
      } else if (mode === 'forgot' && step === 'credentials') {
        const data = await request('/api/auth/forgot-password', { email });
        setResetChallengeId(data.challengeId || ''); setNotice(data.message); if (data.challengeId) setStep('reset');
      } else if (mode === 'forgot' && step === 'reset') {
        const data = await request('/api/auth/reset-password', { challengeId: resetChallengeId, otp: resetOtp, newPassword });
        setNotice(data.message); setMode('login'); setStep('credentials'); setResetOtp(''); setNewPassword(''); setPassword('');
      } else if (step === 'credentials') {
        const data = await request('/api/auth/login', { username, password });
        setChallengeId(data.challengeId); setNotice(data.message); setStep('otp');
      } else {
        const data = await request('/api/auth/verify-otp', { challengeId, otp });
        sessionStorage.setItem('auth_token', data.token); setUser(data.user); setStep('done');
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function reset() { setMode('login'); setStep('credentials'); setOtp(''); setResetOtp(''); setNewPassword(''); setPassword(''); setNotice(''); setError(''); setUser(null); sessionStorage.removeItem('auth_token'); }

  return <main className="shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <nav className="topbar"><a className="brand" href="#home"><span className="brand-mark"><Fingerprint size={21}/></span><span>NORTHSTAR<span className="brand-dot">.</span></span></a><div className="top-right"><span className="secure-indicator"><span/> SYSTEM SECURE</span><span className="top-divider"/><span className="version">IDENTITY PORTAL <b>01.0</b></span></div></nav>
    <section className="main-grid">
      <div className="story">
        <div className="eyebrow"><span className="eyebrow-line"/> PRIVATE BY DESIGN <span className="eyebrow-star">✳</span></div>
        <h1>Your space.<br/><span>Your rules.</span></h1>
        <p className="story-copy">A quieter, safer way to access what matters. Your identity is protected by an extra layer of verification.</p>
        <div className="feature-list">
          <div className="feature"><span className="feature-icon"><ShieldCheck size={18}/></span><div><strong>Two-step protection</strong><small>Your password plus a one-time code.</small></div><Check size={16} className="feature-check"/></div>
          <div className="feature"><span className="feature-icon"><LockKeyhole size={18}/></span><div><strong>Private by default</strong><small>Your credentials are securely hashed.</small></div><Check size={16} className="feature-check"/></div>
          <div className="feature"><span className="feature-icon"><Zap size={18}/></span><div><strong>Just the essentials</strong><small>Simple access, without the noise.</small></div><Check size={16} className="feature-check"/></div>
        </div>
        <div className="story-foot"><span className="orbit">✳</span><span>BUILT FOR A MORE SECURE TOMORROW</span></div>
      </div>
      <div className="auth-wrap">
        <div className="auth-card">
          <div className="card-top"><div className="card-symbol"><Fingerprint size={23}/></div><span className="card-label">{step === 'otp' ? 'IDENTITY CHECK' : step === 'reset' ? 'PASSWORD RECOVERY' : step === 'done' ? 'ACCESS GRANTED' : mode === 'register' ? 'CREATE YOUR ACCOUNT' : mode === 'forgot' ? 'ACCOUNT RECOVERY' : 'MEMBER ACCESS'}</span><span className="live-dot"/></div>
          {step === 'done' ? <div className="success-state"><div className="success-icon"><CheckCircle2 size={34}/></div><div className="micro-label">VERIFICATION COMPLETE</div><h2>You're in<span>.</span></h2><p>Welcome back, <b>{user?.username}</b>. Your identity has been verified.</p><div className="account-row"><span>ACCOUNT</span><b>{user?.email}</b></div><button className="primary-btn" onClick={reset}>Sign out <ArrowRight size={17}/></button></div> : <>
            <div className="card-heading"><h2>{step === 'otp' ? 'Check your inbox.' : step === 'reset' ? 'Choose a new password.' : mode === 'register' ? 'Create your access.' : mode === 'forgot' ? 'Recover your account.' : 'Welcome back.'}</h2><p>{step === 'otp' ? 'Enter the six-digit code we sent to your email address.' : step === 'reset' ? 'Enter the code from your email and set a new password.' : mode === 'register' ? 'Set up your account in just a moment.' : mode === 'forgot' ? 'Enter the email address linked to your account.' : 'Enter your credentials to continue to your workspace.'}</p></div>
            {step === 'reset' ? <form onSubmit={handleSubmit} className="auth-form"><div className="otp-badge"><Mail size={17}/><span>PASSWORD RESET CODE</span></div><label htmlFor="resetOtp">SIX-DIGIT EMAIL CODE</label><input id="resetOtp" className="otp-input" value={resetOtp} onChange={e => setResetOtp(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="— — — — — —" inputMode="numeric" autoComplete="one-time-code" required/><div className="hint">Six digits · Expires in 5 minutes</div><label htmlFor="newPassword">NEW PASSWORD</label><div className="input-wrap"><KeyRound size={17}/><input id="newPassword" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="At least 10 characters" autoComplete="new-password" required minLength={10}/></div>{error && <div className="alert error">{error}</div>}{notice && <div className="alert success">{notice}</div>}<button className="primary-btn" disabled={busy || resetOtp.length !== 6 || newPassword.length < 10}>{busy ? 'Updating…' : 'Reset password'} <ArrowRight size={17}/></button><button type="button" className="back-btn" onClick={() => {setMode('login');setStep('credentials');setError('');setNotice('');}}> <ArrowLeft size={15}/> Back to sign in</button></form> : step === 'otp' ? <form onSubmit={handleSubmit} className="auth-form"><div className="otp-badge"><Mail size={17}/><span>EMAIL VERIFICATION</span></div><label htmlFor="otp">ONE-TIME PASSWORD</label><input id="otp" className="otp-input" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="— — — — — —" inputMode="numeric" autoComplete="one-time-code" required/><div className="hint">Six digits · Expires in 5 minutes</div><button className="primary-btn" disabled={busy || otp.length !== 6}>{busy ? 'Verifying…' : 'Verify & continue'} <ArrowRight size={17}/></button><button type="button" className="back-btn" onClick={() => {setStep('credentials');setOtp('');setError('');setNotice('');}}><ArrowLeft size={15}/> Back to sign in</button></form> : <form onSubmit={handleSubmit} className="auth-form">
              {mode === 'forgot' ? <><label htmlFor="email">EMAIL ADDRESS</label><div className="input-wrap"><Mail size={17}/><input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></div></> : <><label htmlFor="username">USERNAME</label><div className="input-wrap"><UserRound size={17}/><input id="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Your username" autoComplete="username" required minLength={3}/></div>{mode === 'register' && <><label htmlFor="email">EMAIL ADDRESS</label><div className="input-wrap"><Mail size={17}/><input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></div></>}</>}
              {mode !== 'forgot' && <><div className="label-row"><label htmlFor="password">PASSWORD</label>{mode === 'login' && <span>SECURE ACCESS</span>}</div><div className="input-wrap"><KeyRound size={17}/><input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'register' ? 'At least 10 characters' : 'Enter your password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 10 : 1}/><button className="eye-btn" type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password visibility">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></>}
              {error && <div className="alert error">{error}</div>}{notice && <div className="alert success"><CheckCircle2 size={15}/>{notice}</div>}
              <button className="primary-btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset code' : 'Continue securely'} <ArrowRight size={17}/></button>
              {mode === 'login' && <div className="switch-mode forgot-link"><button type="button" onClick={() => {setMode('forgot');setEmail('');setError('');setNotice('');}}>Forgot password?</button></div>}<div className="switch-mode">{mode === 'register' ? 'Already have an account?' : mode === 'forgot' ? 'Remembered your password?' : 'New to Northstar?'} <button type="button" onClick={() => {setMode(mode === 'register' || mode === 'forgot' ? 'login' : 'register');setStep('credentials');setError('');setNotice('');}}>{mode === 'register' || mode === 'forgot' ? 'Sign in' : 'Create account'}</button></div>
            </form>}
          </>}
          {error && step === 'otp' && <div className="alert error otp-error">{error}</div>}
          <div className="card-bottom"><span><LockKeyhole size={13}/> 256-BIT ENCRYPTED SESSION</span><span>POWERED BY NORTHSTAR <Sparkles size={12}/></span></div>
        </div>
        <div className="under-card"><span>NEED HELP?</span><a href="mailto:support@example.com">CONTACT SUPPORT <ArrowRight size={12}/></a></div>
      </div>
    </section>
    <footer className="footer"><span>© 2026 NORTHSTAR IDENTITY</span><div><span>PRIVACY</span><span>TERMS</span><span>STATUS <i/></span></div><span>DESIGNED FOR TRUST <b>✳</b></span></footer>
  </main>;
}
