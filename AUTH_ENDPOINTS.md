# Auth API Endpoint Specification

This document defines all required authentication and role-management endpoints.

## Base Rules

- Base path: `/api`
- Content type: `application/json`
- Roles: `super_admin`, `admin`, `user`
- OTP purposes: `signup_verification`, `forgot_password`
- OTPs are one-time, purpose-bound, and expire after TTL.

## Role Access Matrix

| Endpoint | Public | User | Admin | Super Admin |
|---|---|---|---|---|
| POST /auth/signup | Yes | Yes | Yes | Yes |
| POST /auth/login | Yes | Yes | Yes | Yes |
| POST /auth/logout | No | Yes | Yes | Yes |
| POST /auth/verify-otp | Yes | Yes | Yes | Yes |
| POST /auth/resend-otp | Yes | Yes | Yes | Yes |
| POST /auth/forgot-password | Yes | Yes | Yes | Yes |
| POST /auth/reset-password | Yes | Yes | Yes | Yes |
| POST /auth/admin/create | No | No | No | Yes |
| DELETE /auth/user/:userId | No | No | No | Yes |
| DELETE /auth/admin/:adminId | No | No | No | Yes |

---

## 1) POST /api/auth/signup

### Purpose
Create a new user in `pending`/inactive state and send signup OTP email.

### Auth
Public

### Request Body
```json
{
  "email": "user@example.com",
  "password": "StrongPassword@123",
  "fullName": "Sample User"
}
```

### Server Behavior
- Create auth identity and local user profile with role `user`.
- Mark account as not yet verified.
- Generate OTP with purpose `signup_verification`.
- Send OTP through SMTP email provider.

### Success Response (201)
```json
{
  "success": true,
  "message": "Signup initiated. Verify OTP sent to email.",
  "data": {
    "email": "user@example.com",
    "otpPurpose": "signup_verification"
  }
}
```

### Errors
- `400` invalid input
- `409` email already exists
- `429` OTP/rate limit exceeded

---

## 2) POST /api/auth/login

### Purpose
Authenticate verified user and issue JWT access + refresh tokens.

### Auth
Public

### Request Body
```json
{
  "email": "user@example.com",
  "password": "StrongPassword@123"
}
```

### Server Behavior
- Validate credentials.
- Block login if account is not verified/active.
- Issue access token and refresh token.
- Store hashed refresh token for rotation/revocation.

### Success Response (200)
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "accessToken": "<jwt>",
    "refreshToken": "<jwt>",
    "tokenType": "Bearer",
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "role": "user"
    }
  }
}
```

### Errors
- `400` invalid input
- `401` invalid credentials
- `403` account not verified or disabled

---

## 3) POST /api/auth/logout

### Purpose
Logout current session and invalidate refresh token.

### Auth
Authenticated (`Bearer <accessToken>`)

### Request Body
```json
{
  "refreshToken": "<jwt>"
}
```

### Server Behavior
- Verify caller identity.
- Revoke/delete stored refresh token hash.
- Optionally revoke all sessions for current user.

### Success Response (200)
```json
{
  "success": true,
  "message": "Logout successful"
}
```

### Errors
- `401` unauthorized
- `400` invalid token payload

---

## 4) POST /api/auth/verify-otp

### Purpose
Verify OTP for either signup activation or forgot-password authorization.

### Auth
Public

### Request Body
```json
{
  "email": "user@example.com",
  "otp": "123456",
  "purpose": "signup_verification"
}
```

### Allowed Purpose Values
- `signup_verification`
- `forgot_password`

### Server Behavior
- Validate OTP by email + purpose.
- Enforce purpose isolation:
  - signup OTP can only activate signup.
  - forgot-password OTP can only authorize password reset.
- Mark OTP as consumed after success.

### Success Responses

For signup verification (200):
```json
{
  "success": true,
  "message": "Account verified successfully",
  "data": {
    "email": "user@example.com",
    "verified": true
  }
}
```

For forgot-password verification (200):
```json
{
  "success": true,
  "message": "OTP verified. You can reset password now.",
  "data": {
    "resetToken": "<short_lived_reset_token>",
    "expiresIn": 600
  }
}
```

### Errors
- `400` invalid input
- `401` invalid OTP
- `410` OTP expired
- `409` OTP purpose mismatch
- `429` max attempts exceeded

---

## 5) POST /api/auth/resend-otp

### Purpose
Send a fresh OTP for a specific purpose.

### Auth
Public

### Request Body
```json
{
  "email": "user@example.com",
  "purpose": "signup_verification"
}
```

### Server Behavior
- Validate user and requested OTP purpose.
- Enforce resend cooldown and max resend count.
- Invalidate previous unconsumed OTP for same purpose.
- Send new OTP via SMTP.

### Success Response (200)
```json
{
  "success": true,
  "message": "OTP resent successfully",
  "data": {
    "email": "user@example.com",
    "purpose": "signup_verification"
  }
}
```

### Errors
- `400` invalid input
- `404` account not found (or generic response based on policy)
- `429` resend cooldown/rate limit exceeded

---

## 6) POST /api/auth/forgot-password

### Purpose
Initiate password reset by sending OTP email.

### Auth
Public

### Request Body
```json
{
  "email": "user@example.com"
}
```

### Server Behavior
- If email exists, generate OTP with purpose `forgot_password`.
- Send OTP via SMTP.
- Return generic success message to avoid user enumeration.

### Success Response (200)
```json
{
  "success": true,
  "message": "If the account exists, an OTP has been sent to the email."
}
```

### Errors
- `400` invalid input
- `429` rate limited

---

## 7) POST /api/auth/reset-password

### Purpose
Reset password after successful forgot-password OTP verification.

### Auth
Public (requires reset authorization token from `verify-otp` with `forgot_password`)

### Request Body
```json
{
  "email": "user@example.com",
  "newPassword": "NewStrongPassword@123",
  "resetToken": "<short_lived_reset_token>"
}
```

### Server Behavior
- Validate reset token linked to email and purpose `forgot_password`.
- Update password in identity provider.
- Invalidate reset token and related OTP state.
- Revoke existing refresh tokens/sessions.

### Success Response (200)
```json
{
  "success": true,
  "message": "Password reset successful"
}
```

### Errors
- `400` invalid input
- `401` invalid/expired reset token
- `409` OTP purpose/state mismatch

---

## 8) POST /api/auth/admin/create

### Purpose
Create an admin account. Only super admin can perform this action.

### Auth
Super admin only (`Bearer <accessToken>` with role `super_admin`)

### Request Body
```json
{
  "email": "newadmin@example.com",
  "password": "AdminPassword@123",
  "fullName": "New Admin"
}
```

### Server Behavior
- Validate caller is `super_admin`.
- Create auth user and profile with role `admin`.
- Send onboarding email via SMTP.

### Success Response (201)
```json
{
  "success": true,
  "message": "Admin created successfully",
  "data": {
    "id": "uuid",
    "email": "newadmin@example.com",
    "role": "admin"
  }
}
```

### Errors
- `401` unauthorized
- `403` forbidden (not super admin)
- `409` email already exists

---

## 9) DELETE /api/auth/user/:userId

### Purpose
Delete a user account. Only super admin can perform this action.

### Auth
Super admin only (`Bearer <accessToken>` with role `super_admin`)

### Path Params
- `userId` (uuid)

### Server Behavior
- Validate caller is `super_admin`.
- Ensure target account role is `user`.
- Delete profile and linked auth identity.

### Success Response (200)
```json
{
  "success": true,
  "message": "User deleted successfully"
}
```

### Errors
- `401` unauthorized
- `403` forbidden
- `404` user not found
- `409` role mismatch (target is not `user`)

---

## 10) DELETE /api/auth/admin/:adminId

### Purpose
Delete an admin account. Only super admin can perform this action.

### Auth
Super admin only (`Bearer <accessToken>` with role `super_admin`)

### Path Params
- `adminId` (uuid)

### Server Behavior
- Validate caller is `super_admin`.
- Ensure target account role is `admin`.
- Prevent deletion of seeded super admin account.
- Delete profile and linked auth identity.

### Success Response (200)
```json
{
  "success": true,
  "message": "Admin deleted successfully"
}
```

### Errors
- `401` unauthorized
- `403` forbidden
- `404` admin not found
- `409` cannot delete protected account

---

## OTP Separation Rule (Critical)

- Signup OTP and forgot-password OTP are always separate records.
- `purpose=signup_verification` OTP can only activate account.
- `purpose=forgot_password` OTP can only authorize password reset.
- A verified forgot-password OTP must produce a short-lived reset token, and only then `reset-password` is allowed.
