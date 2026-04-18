# Auth API Endpoints

Base URL: /api/auth
Content-Type: application/json

## 1) POST /api/auth/register
Auth Required: No

Request Payload:
```json
{
  "username": "john_doe",
  "email": "john@example.com",
  "phoneNumber": "+919876543210",
  "password": "Pass@1234",
  "confirmPassword": "Pass@1234"
}
```

Success Response (201):
```json
{
  "success": true,
  "message": "OTP sent to your email"
}
```

## 2) POST /api/auth/verify-otp
Auth Required: No

Request Payload:
```json
{
  "email": "john@example.com",
  "otp": "847291"
}
```

Success Response (200):
```json
{
  "success": true,
  "message": "Email verified. Please login."
}
```

## 3) POST /api/auth/resend-otp
Auth Required: No

Request Payload:
```json
{
  "email": "john@example.com",
  "type": "register"
}
```

Note: type can be "register" or "forgot-password".

Success Response (200):
```json
{
  "success": true,
  "message": "New OTP sent"
}
```

## 4) POST /api/auth/login
Auth Required: No

Request Payload:
```json
{
  "email": "john@example.com",
  "password": "Pass@1234"
}
```

Success Response (200):
```json
{
  "success": true,
  "accessToken": "eyJhbGci...",
  "user": {
    "id": "uuid-here",
    "username": "john_doe",
    "email": "john@example.com"
  }
}
```

Cookie Behavior:
- refreshToken is set as httpOnly cookie.

## 5) POST /api/auth/refresh-token
Auth Required: No (uses refresh cookie)

Request Payload:
```json
{}
```

Success Response (200):
```json
{
  "accessToken": "eyJhbGci..."
}
```

Cookie Behavior:
- Reads refreshToken from cookie.
- Rotates refreshToken and sets a new httpOnly cookie.

## 6) POST /api/auth/logout
Auth Required: Yes (Bearer access token)

Request Payload:
```json
{}
```

Success Response (200):
```json
{
  "success": true,
  "message": "Logged out"
}
```

Cookie Behavior:
- Clears refreshToken cookie.

## 7) POST /api/auth/forgot-password
Auth Required: No

Request Payload:
```json
{
  "email": "john@example.com"
}
```

Success Response (200):
```json
{
  "success": true,
  "message": "OTP sent if email exists"
}
```

## 8) POST /api/auth/verify-forgot-otp
Auth Required: No

Request Payload:
```json
{
  "email": "john@example.com",
  "otp": "382910"
}
```

Success Response (200):
```json
{
  "success": true,
  "resetToken": "short-lived-token-here"
}
```

## 9) POST /api/auth/reset-password
Auth Required: No

Request Payload:
```json
{
  "resetToken": "short-lived-token-here",
  "newPassword": "NewPass@5678",
  "confirmPassword": "NewPass@5678"
}
```

Success Response (200):
```json
{
  "success": true,
  "message": "Password updated. Please login."
}
```

## 10) GET /api/auth/me
Auth Required: Yes (Bearer access token)

Request Payload:
- None

Success Response (200):
```json
{
  "success": true,
  "user": {
    "id": "uuid-here",
    "username": "john_doe",
    "email": "john@example.com"
  }
}
```

## Standard Error Response
For validation or service errors, API returns:
```json
{
  "success": false,
  "message": "Error message",
  "errors": null
}
```

## Security Rules Implemented

1. OTP wrong-attempt limit:
- Max 5 wrong OTP attempts.
- After limit is reached, OTP is invalidated and endpoint returns 429.

2. Login attempt lockout:
- Tracked by IP + email.
- 5 failed attempts in 15 minutes returns 429.
- Counter clears on successful login.

3. Password history check:
- Prevents reusing last 3 passwords during reset.
