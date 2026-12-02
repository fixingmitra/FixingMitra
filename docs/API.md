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
| GET / PUT | `/customer/profile` | Read or update name and email |
| GET | `/customer/favorites?page=1&limit=20` | List favorites |
| POST | `/customer/favorites` | Add `{ "vendorId": "..." }` |
| DELETE | `/customer/favorites/:vendorId` | Remove favorite |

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
