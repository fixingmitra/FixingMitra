# API guide

Base URL: `http://localhost:3000/api/v1`. JSON responses follow `{ success, data, timestamp }`; errors use `{ success: false, error: { code, message } }`.

## Authentication

1. `POST /auth/login` with `{ "phone": "9876543210", "countryCode": "+91" }` requests an OTP.
2. `POST /auth/verify-otp` with `{ "phone": "9876543210", "otp": "123456" }` returns access and refresh tokens. The development OTP is controlled by `DEV_OTP_CODE`.
3. Add `Authorization: Bearer <accessToken>` to protected requests.
4. `PATCH /auth/role` with `{ "role": "user" }`, `{ "role": "serviceProvider" }`, or `{ "role": "shopOwner" }` selects the account role once.
5. `POST /auth/refresh-token` with `{ "refreshToken": "..." }` rotates the refresh token. `POST /auth/logout` invalidates it.

Mock OTP delivery is development-only; a real SMS adapter must be implemented before production.

## Customers

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/customer/profile` | Read the authenticated customer's full profile |
| PUT | `/customer/profile` | Update provided profile fields and/or upload a profile photo |
| POST | `/customer/email-verification/request-otp` | Send a verification OTP to the authenticated customer's saved email |
| POST | `/customer/email-verification/verify-otp` | Verify the authenticated customer's saved email with an OTP |
| GET | `/customer/favorites?page=1&limit=20` | List favorites |
| POST | `/customer/favorites` | Add `{ "vendorId": "..." }` |
| DELETE | `/customer/favorites/:vendorId` | Remove favorite |

### Customer profile

All customer profile and email verification endpoints require `Authorization: Bearer <accessToken>` and operate only on the authenticated customer. `GET /customer/profile` returns `id`, `phone`, `mobileNumber`, `countryCode`, `name`, `email`, `isEmailVerified`, `gender`, `profilePhoto`, `dateOfBirth`, `role`, `isActive`, `createdAt`, and `updatedAt`. `mobileNumber` mirrors `phone` and is read-only. `profilePhoto` is a URL under `/api/v1/media/:fileId`, or `null` when no photo has been uploaded. `dateOfBirth` uses `YYYY-MM-DD`. `isEmailVerified` is `false` until that account's saved email is verified.

`PUT /customer/profile` accepts only changed fields. Send JSON when changing text fields, or `multipart/form-data` when uploading an image (the file field is `profilePhoto`; other changed fields can be included as text fields in that same request). Do not send an image URL. `phone` and `countryCode` cannot be changed through this endpoint.

Example JSON request:

```json
{
  "name": "Mohit Sharma",
  "email": "mohit@example.com",
  "gender": "Male",
  "dateOfBirth": "1998-05-14"
}
```

Example success response (`200 OK`):

```json
{
  "success": true,
  "data": {
    "id": "665f1a2b3c4d5e6f78901234",
    "phone": "9876543210",
    "countryCode": "+91",
    "name": "Mohit Sharma",
    "email": "mohit@example.com",
    "isEmailVerified": false,
    "gender": "Male",
    "profilePhoto": "/api/v1/media/665f1a2b3c4d5e6f78901235",
    "dateOfBirth": "1998-05-14",
    "role": "user",
    "isActive": true,
    "createdAt": "2026-12-11T10:00:00.000Z",
    "updatedAt": "2026-12-11T10:15:00.000Z"
  },
  "timestamp": "2026-12-11T10:15:00.000Z"
}
```

Validation: `name` must be 1–100 characters; `email` must be a valid email (or an empty string to clear it); `gender` must be `Male`, `Female`, or `Other` (or empty/null to clear it); `dateOfBirth` must be a real date in `YYYY-MM-DD` format, not in the future (or empty/null to clear it). Photos must be JPEG, PNG, or WebP and respect `MAX_UPLOAD_MB`. At least one allowed field or a photo is required. Unsupported fields such as `phone`, `countryCode`, or a text `profilePhoto` URL are rejected. Validation and upload errors return `400` with `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "..." }, "timestamp": "..." }`; missing/invalid authentication returns `401`; unexpected failures return `500`.

#### Request email verification OTP

Suggested route: `POST /customer/email-verification/request-otp`.

Request JSON:

```json
{ "email": "mohit@example.com" }
```

The email must match the authenticated customer's email saved in their profile. The endpoint generates a cryptographically random 6-digit OTP, stores only its bcrypt hash, and sends the code by email. The professional email explains that the OTP verifies the email address, states its validity period, tells the recipient to ignore it if they did not request verification, and includes no sensitive account information. Sending a code does not verify the email.

Success response (`200 OK`):

```json
{
  "success": true,
  "data": {
    "message": "Email verification code sent",
    "email": "mohit@example.com",
    "expiresAt": "2026-12-11T10:20:00.000Z"
  },
  "timestamp": "2026-12-11T10:15:00.000Z"
}
```

Possible errors: `400 VALIDATION_ERROR` for an invalid email or extra fields; `400 EMAIL_MISMATCH` if the requested email is not the current account email; `409 EMAIL_ALREADY_VERIFIED` if it is already verified; `409 EMAIL_IN_USE` if another account owns the email; `401 UNAUTHORIZED` if auth is missing or invalid; `429 RATE_LIMITED` after three code requests in 15 minutes or if the general API limit is reached; `503 SERVICE_UNAVAILABLE` or `503 EMAIL_DELIVERY_FAILED` if email delivery is not configured or fails; `500 INTERNAL_ERROR` for unexpected failures.

#### Verify email OTP

Suggested route: `POST /customer/email-verification/verify-otp`.

Request JSON:

```json
{
  "email": "mohit@example.com",
  "otp": "042817"
}
```

The email must still match the authenticated customer's saved email. The OTP must be a six-digit string, unexpired, unused, and within the five-attempt limit. A successful verification consumes the OTP and sets `isEmailVerified` to `true` for the authenticated account only.

Success response (`200 OK`):

```json
{
  "success": true,
  "data": {
    "message": "Email verified successfully",
    "email": "mohit@example.com",
    "isEmailVerified": true
  },
  "timestamp": "2026-12-11T10:16:00.000Z"
}
```

Possible errors: `400 VALIDATION_ERROR` for missing/invalid fields; `400 EMAIL_MISMATCH` if the email is not the authenticated user's current email; `400 INVALID_OTP` for an incorrect code; `401 OTP_EXPIRED` if no live code exists, it expired, or it was already used; `401 UNAUTHORIZED` for missing/invalid authentication; `409 EMAIL_ALREADY_VERIFIED` if already verified; `409 EMAIL_CHANGED` if the account email changed during verification; `429 RATE_LIMITED` after five wrong attempts, ten verification requests in 15 minutes, or the general API limit; `500 INTERNAL_ERROR` for unexpected failures.

When a customer's email is changed through `PUT /customer/profile`, `isEmailVerified` resets to `false`. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` to deliver email OTPs through Nodemailer. Use `SMTP_SECURE=false` with common STARTTLS ports such as `587`, and `SMTP_SECURE=true` with implicit TLS port `465`. In local development without SMTP settings, the generated code is written to the server log; never enable that fallback in production.

## Vendors

`POST /vendor/register` accepts multipart form data after role selection. Required fields include `fullName`, `mobileNumber`, address fields, `businessName`, `mainCategory`, `businessDescription`, `aadhaarNumber`, `aadhaarConsent=true`, and both `aadhaarFrontImage` and `aadhaarBackImage`. Array fields accept JSON arrays or comma separated values. Optional image fields are `profilePhoto`, `businessLogo`, and `businessCoverImage`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET / PUT | `/vendor/profile` | Read or update own profile |
| PATCH | `/vendor/profile/availability` | Set `{ "isAvailable": true }` |
| GET | `/vendor/statistics` | Lead, view, and review totals |
| GET / POST | `/vendor/listings` | List own listings or create one (multipart `images`, up to 10) |
| PUT / PATCH / DELETE | `/vendor/listings/:listingId` | Update, toggle status, or soft delete |
| GET | `/vendor/leads?status=newLead&page=1&limit=20` | List own leads |
| GET / PATCH | `/vendor/leads/:leadId` | Read a lead or update its status at `/:leadId/status` |

Listing creation is available after vendor verification. Listing types are `product`, `service`, and `food`.

## Discovery and engagement

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/businesses?category=Electrician&latitude=18.56&longitude=73.77&radius=10` | Browse verified businesses |
| GET | `/businesses/nearby?latitude=18.56&longitude=73.77&radius=10&limit=20` | Nearby businesses |
| GET | `/businesses/search?q=electrician&page=1&limit=20` | Search businesses |
| GET | `/businesses/:vendorId` | Business profile, listings, reviews |
| POST | `/businesses/:vendorId/view` | Record a profile view |
| GET | `/listings?type=product&category=Fruits` | Browse active listings |
| GET | `/listings/:listingId` | Listing detail |
| POST | `/contact-events` | Record call, WhatsApp, profile, or listing contact and create a vendor lead |
| GET / POST | `/reviews` | List reviews or submit a customer review |
| GET | `/categories` | List configured category records |

For contact events, send `{ "vendorId": "...", "contactType": "call", "sourceScreen": "business_detail", "message": "..." }`. The `customerId` is derived from the access token when present; clients must not choose another customer's identity.

## Admin verification

Admin endpoints require `x-admin-api-key` matching `ADMIN_API_KEY`.

- `PATCH /admin/vendors/:vendorId/verify` with `{ "status": "approved", "notes": "..." }` (or `rejected`).
- `GET /admin/vendors/:vendorId/documents/front` or `/back` streams a private document and disables caching.

## Image storage

Multipart image uploads are written to MongoDB Atlas GridFS in the `fixingmitraMedia` bucket. API responses contain `/api/v1/media/:fileId` URLs for public business and listing images. The media route only streams files tagged as public images. Aadhaar documents are stored in the same Atlas bucket with private metadata and are accessible only through the admin-protected document route.

This lightweight API key gate is an initial development tool. Production admin access should use individual authenticated admin accounts with audit logging.
