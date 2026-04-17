import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Container,
  Divider,
  Stack,
  TextField,
  Typography
} from '@mui/material';
import FacebookOutlinedIcon from '@mui/icons-material/FacebookOutlined';
import GoogleIcon from '@mui/icons-material/Google';
import { api } from './api';

const PAGE = {
  AUTH: 'auth',
  OTP_VERIFY: 'otp_verify',
  FORGOT: 'forgot'
};

export default function App() {
  const [page, setPage] = useState(PAGE.AUTH);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState({ type: 'info', text: 'Fill the form and continue.' });

  const [signupForm, setSignupForm] = useState({
    username: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: ''
  });

  const [loginForm, setLoginForm] = useState({
    email: '',
    password: ''
  });

  const [otpForm, setOtpForm] = useState({
    userId: '',
    otp: ''
  });

  const [forgotForm, setForgotForm] = useState({
    email: '',
    userId: '',
    otp: '',
    resetToken: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [accessToken, setAccessToken] = useState('');
  const [otpResendAvailableAt, setOtpResendAvailableAt] = useState(0);
  const [forgotResendAvailableAt, setForgotResendAvailableAt] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  function formatRemaining(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const sec = String(totalSec % 60).padStart(2, '0');
    return `${min}:${sec}`;
  }

  const otpResendRemaining = Math.max(0, otpResendAvailableAt - nowMs);
  const canResendRegisterOtp = otpResendRemaining <= 0;
  const forgotResendRemaining = Math.max(0, forgotResendAvailableAt - nowMs);
  const canResendForgotOtp = forgotResendRemaining <= 0;

  function notify(type, text) {
    setAlert({ type, text });
  }

  async function run(fn) {
    setLoading(true);
    try {
      await fn();
    } catch (error) {
      notify('error', error.message || 'Request failed');
    } finally {
      setLoading(false);
    }
  }

  function onSignup(field, value) {
    setSignupForm((prev) => ({ ...prev, [field]: value }));
  }

  function onLogin(field, value) {
    setLoginForm((prev) => ({ ...prev, [field]: value }));
  }

  function onOtp(field, value) {
    setOtpForm((prev) => ({ ...prev, [field]: value }));
  }

  function onForgot(field, value) {
    setForgotForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSignup() {
    await run(async () => {
      const data = await api.register(signupForm);
      const userId = data.userId || '';
      setOtpForm((prev) => ({ ...prev, userId }));
      setOtpResendAvailableAt(Date.now() + 5 * 60 * 1000);
      notify('success', 'Signup successful. OTP sent to your email. Verify now.');
      setPage(PAGE.OTP_VERIFY);
    });
  }

  async function handleVerifyOtp() {
    await run(async () => {
      await api.verifyOtp(otpForm);
      notify('success', 'Email verified. You can login now.');
      setPage(PAGE.AUTH);
    });
  }

  async function handleResendRegisterOtp() {
    await run(async () => {
      await api.resendOtp({ userId: otpForm.userId, type: 'register' });
      setOtpResendAvailableAt(Date.now() + 5 * 60 * 1000);
      notify('success', 'New OTP sent. Check your email.');
    });
  }

  async function handleLogin() {
    await run(async () => {
      const data = await api.login(loginForm);
      setAccessToken(data.accessToken || '');
      notify('success', `Login successful. Welcome ${data.user?.username || ''}`);
    });
  }

  async function handleLogout() {
    await run(async () => {
      if (!accessToken) {
        notify('warning', 'No access token found. Login first.');
        return;
      }

      await api.logout(accessToken);
      setAccessToken('');
      notify('success', 'Logged out successfully.');
    });
  }

  async function handleSendForgotOtp() {
    await run(async () => {
      const data = await api.forgotPassword({ email: forgotForm.email });

      if (!data.userId) {
        setForgotForm((prev) => ({
          ...prev,
          userId: '',
          otp: '',
          resetToken: ''
        }));
        notify('warning', 'Email not found or OTP not issued for this address. Check email and try again.');
        return;
      }

      setForgotForm((prev) => ({
        ...prev,
        userId: data.userId,
        otp: '',
        resetToken: ''
      }));
      setForgotResendAvailableAt(Date.now() + 5 * 60 * 1000);
      notify('success', `OTP sent. Use this userId for verify step: ${data.userId}`);
    });
  }

  async function handleResendForgotOtp() {
    await run(async () => {
      const userId = String(forgotForm.userId || '').trim();
      if (!userId) {
        notify('error', 'User ID is required to resend forgot OTP.');
        return;
      }

      await api.resendOtp({ userId, type: 'forgot-password' });
      setForgotResendAvailableAt(Date.now() + 5 * 60 * 1000);
      notify('success', 'Forgot-password OTP resent.');
    });
  }

  async function handleVerifyForgotOtp() {
    await run(async () => {
      const userId = String(forgotForm.userId || '').trim();
      const otp = String(forgotForm.otp || '').trim();

      if (!userId) {
        notify('error', 'User ID is required. First click Send OTP.');
        return;
      }

      if (!/^\d{6}$/.test(otp)) {
        notify('error', 'OTP must be exactly 6 digits.');
        return;
      }

      const data = await api.verifyForgotOtp({ userId, otp });
      setForgotForm((prev) => ({ ...prev, resetToken: data.resetToken || '' }));
      notify('success', 'OTP verified for reset. You can now set new password.');
    });
  }

  async function handleResetPassword() {
    await run(async () => {
      const resetToken = String(forgotForm.resetToken || '').trim();
      const newPassword = String(forgotForm.newPassword || '');
      const confirmPassword = String(forgotForm.confirmPassword || '');

      if (!resetToken || resetToken.length < 10) {
        notify('error', 'Reset token is required and must be at least 10 characters.');
        return;
      }

      if (!newPassword || newPassword.length < 8) {
        notify('error', 'New password must be at least 8 characters.');
        return;
      }

      if (newPassword !== confirmPassword) {
        notify('error', 'New password and confirm password must match.');
        return;
      }

      await api.resetPassword({
        resetToken,
        newPassword,
        confirmPassword
      });
      notify('success', 'Password reset complete. Please login.');
      setPage(PAGE.AUTH);
    });
  }

  async function handleGetProfile() {
    await run(async () => {
      if (!accessToken) {
        notify('warning', 'Login first to get profile.');
        return;
      }

      const data = await api.me(accessToken);
      notify('success', `Current user: ${data.user?.email || 'unknown'}`);
    });
  }

  function renderAuthPage() {
    return (
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={3}
        justifyContent="center"
        alignItems="stretch"
        className="w-full"
      >
        <Card sx={{ width: { xs: '100%', md: 420 }, borderRadius: 3 }}>
          <CardContent>
            <Typography variant="h5" fontWeight={700} textAlign="center" mb={2}>
              Login
            </Typography>

            <Stack spacing={1.5}>
              <TextField
                label="Email"
                fullWidth
                value={loginForm.email}
                onChange={(e) => onLogin('email', e.target.value)}
              />
              <TextField
                label="Password"
                type="password"
                fullWidth
                value={loginForm.password}
                onChange={(e) => onLogin('password', e.target.value)}
              />

              <Box textAlign="right">
                <Button size="small" onClick={() => setPage(PAGE.FORGOT)}>
                  Forgot password?
                </Button>
              </Box>

              <Button variant="contained" onClick={handleLogin} disabled={loading}>
                {loading ? <CircularProgress size={20} color="inherit" /> : 'Login'}
              </Button>

              <Divider>Or</Divider>

              <Button variant="outlined" startIcon={<FacebookOutlinedIcon />} disabled>
                Login with Facebook
              </Button>
              <Button variant="outlined" startIcon={<GoogleIcon />} disabled>
                Login with Google
              </Button>
            </Stack>
          </CardContent>
        </Card>

        <Card sx={{ width: { xs: '100%', md: 420 }, borderRadius: 3 }}>
          <CardContent>
            <Typography variant="h5" fontWeight={700} textAlign="center" mb={2}>
              Signup
            </Typography>

            <Stack spacing={1.5}>
              <TextField
                label="Username"
                fullWidth
                value={signupForm.username}
                onChange={(e) => onSignup('username', e.target.value)}
              />
              <TextField
                label="Email"
                fullWidth
                value={signupForm.email}
                onChange={(e) => onSignup('email', e.target.value)}
              />
              <TextField
                label="Phone Number"
                fullWidth
                value={signupForm.phoneNumber}
                onChange={(e) => onSignup('phoneNumber', e.target.value)}
              />
              <TextField
                label="Create password"
                type="password"
                fullWidth
                value={signupForm.password}
                onChange={(e) => onSignup('password', e.target.value)}
              />
              <TextField
                label="Confirm password"
                type="password"
                fullWidth
                value={signupForm.confirmPassword}
                onChange={(e) => onSignup('confirmPassword', e.target.value)}
              />

              <Button variant="contained" onClick={handleSignup} disabled={loading}>
                {loading ? <CircularProgress size={20} color="inherit" /> : 'Signup'}
              </Button>

              <Divider>Or</Divider>

              <Button variant="outlined" startIcon={<FacebookOutlinedIcon />} disabled>
                Signup with Facebook
              </Button>
              <Button variant="outlined" startIcon={<GoogleIcon />} disabled>
                Signup with Google
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    );
  }

  function renderOtpPage() {
    return (
      <Card sx={{ width: '100%', maxWidth: 520, borderRadius: 3 }}>
        <CardContent>
          <Typography variant="h5" fontWeight={700} textAlign="center" mb={2}>
            Verify OTP
          </Typography>
          <Typography color="text.secondary" textAlign="center" mb={2}>
            Enter the OTP received in your email after signup.
          </Typography>

          <Stack spacing={1.5}>
            <TextField
              label="User ID"
              fullWidth
              value={otpForm.userId}
              onChange={(e) => onOtp('userId', e.target.value)}
            />
            <TextField
              label="OTP"
              fullWidth
              value={otpForm.otp}
              onChange={(e) => onOtp('otp', e.target.value)}
            />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <Button variant="contained" onClick={handleVerifyOtp} disabled={loading} fullWidth>
                {loading ? <CircularProgress size={20} color="inherit" /> : 'Verify OTP'}
              </Button>
              <Button
                variant="outlined"
                onClick={handleResendRegisterOtp}
                disabled={loading || !canResendRegisterOtp}
                fullWidth
              >
                {canResendRegisterOtp ? 'Resend OTP' : `Resend in ${formatRemaining(otpResendRemaining)}`}
              </Button>
            </Stack>

            <Button onClick={() => setPage(PAGE.AUTH)}>Back to Login/Signup</Button>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  function renderForgotPage() {
    return (
      <Card sx={{ width: '100%', maxWidth: 620, borderRadius: 3 }}>
        <CardContent>
          <Typography variant="h5" fontWeight={700} textAlign="center" mb={2}>
            Forgot Password
          </Typography>

          <Stack spacing={1.5}>
            <Typography variant="subtitle2">Step 1: Send OTP</Typography>
            <TextField
              label="Email"
              fullWidth
              value={forgotForm.email}
              onChange={(e) => onForgot('email', e.target.value)}
            />
            <Button variant="outlined" onClick={handleSendForgotOtp} disabled={loading}>
              Send OTP
            </Button>
            <Button
              variant="outlined"
              onClick={handleResendForgotOtp}
              disabled={loading || !canResendForgotOtp}
            >
              {canResendForgotOtp ? 'Resend Forgot OTP' : `Resend in ${formatRemaining(forgotResendRemaining)}`}
            </Button>

            <Divider />

            <Typography variant="subtitle2">Step 2: Verify OTP</Typography>
            <TextField
              label="User ID"
              fullWidth
              value={forgotForm.userId}
              onChange={(e) => onForgot('userId', e.target.value)}
            />
            <TextField
              label="OTP"
              fullWidth
              value={forgotForm.otp}
              onChange={(e) => onForgot('otp', e.target.value)}
            />
            <Button variant="outlined" onClick={handleVerifyForgotOtp} disabled={loading}>
              Verify Forgot OTP
            </Button>

            <Divider />

            <Typography variant="subtitle2">Step 3: Reset Password</Typography>
            <TextField
              label="Reset Token"
              fullWidth
              value={forgotForm.resetToken}
              onChange={(e) => onForgot('resetToken', e.target.value)}
            />
            <TextField
              label="New Password"
              type="password"
              fullWidth
              value={forgotForm.newPassword}
              onChange={(e) => onForgot('newPassword', e.target.value)}
            />
            <TextField
              label="Confirm New Password"
              type="password"
              fullWidth
              value={forgotForm.confirmPassword}
              onChange={(e) => onForgot('confirmPassword', e.target.value)}
            />

            <Button variant="contained" onClick={handleResetPassword} disabled={loading}>
              {loading ? <CircularProgress size={20} color="inherit" /> : 'Reset Password'}
            </Button>

            <Button onClick={() => setPage(PAGE.AUTH)}>Back to Login/Signup</Button>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  return (
    <Box className="min-h-screen bg-[#3b69e0] py-8 px-4 sm:px-8">
      <Container maxWidth="lg">
        <Stack spacing={2} alignItems="center">
          <Typography variant="h4" fontWeight={700} color="#fff" textAlign="center">
            Authentication Portal
          </Typography>

          <Alert severity={alert.type} sx={{ width: '100%', maxWidth: 980 }}>
            {alert.text}
          </Alert>

          {page === PAGE.AUTH && renderAuthPage()}
          {page === PAGE.OTP_VERIFY && renderOtpPage()}
          {page === PAGE.FORGOT && renderForgotPage()}

          <Card sx={{ width: '100%', maxWidth: 980, borderRadius: 3 }}>
            <CardContent>
              <Typography variant="subtitle2" mb={1}>
                Quick session actions
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Button variant="outlined" onClick={handleGetProfile} disabled={loading || !accessToken}>
                  GET /api/auth/me
                </Button>
                <Button variant="outlined" onClick={handleLogout} disabled={loading || !accessToken}>
                  POST /api/auth/logout
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      </Container>
    </Box>
  );
}
