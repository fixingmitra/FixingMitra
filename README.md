# FixingMitra Backend 

REST API built with Node.js, Express, MongoDB Atlas, and Mongoose (Mongodb). It supports local business discovery and direct customer-to-business contact. It does not process orders, payments, or bookings.

## Run locally

1. Install Node.js 20 or newer and create a free MongoDB Atlas cluster.
2. Copy `.env.example` to `.env` and set `MONGODB_URI` and strong random secrets. In Atlas, allow your development IP and create a database user.
3. Run `npm install`, then `npm run dev`.
4. Check `GET http://localhost:3000/api/v1/health`.

## Local test UI

The optional Vite + React + Ant Design UI lives in `frontend/`. Set the backend `.env` value `CORS_ORIGINS=http://localhost:5173,http://localhost:3000`, restart the backend, then run `cd frontend`, `npm install`, and `npm run dev`. Open the URL printed by Vite. It walks through mock OTP login, role selection, customer discovery and contact tracking, vendor registration, admin verification, listing creation, and lead viewing. This admin key input is only for local testing.

In development, set `OTP_PROVIDER=mock`; `DEV_OTP_CODE` is accepted so the mobile flow can be integrated without a paid SMS service. This mode is rejected in production. Implement the provider interface in `src/services/otpService.js` for a real SMS vendor before production.

## API basics

All routes use `/api/v1`. Send access tokens as `Authorization: Bearer <token>`. Login with `POST /auth/login`, verify with `POST /auth/verify-otp`, and then choose a role with `PATCH /auth/role`. Public discovery endpoints do not require a token. Admin verification requires `x-admin-api-key` matching `ADMIN_API_KEY`.

Important routes include `/auth/*`, `/customer/profile`, `/customer/favorites`, `/vendor/register`, `/vendor/profile`, `/vendor/listings`, `/vendor/leads`, `/businesses`, `/listings`, `/contact-events`, `/categories`, `/reviews`, and `/admin/vendors/:vendorId/verify`.

See `docs/API.md` for endpoint examples and behavior.

For Render backend and Vercel frontend environment variables, see `docs/DEPLOYMENT.md`.

## Security notes

- Store secrets only in environment variables. Never commit `.env`.
- OTPs are hashed in the database. Real OTP delivery requires a provider integration.
- Aadhaar is encrypted at rest using AES-256-GCM and responses expose only the masked last four digits. Uploaded photos and identity documents are stored in the MongoDB Atlas GridFS bucket `fixingmitraMedia`; identity documents have private metadata and are streamed only through the admin-protected endpoint.
- Upload validation checks MIME type, file size, and endpoint file count. Public business/listing images are served through `GET /api/v1/media/:fileId`; private identity files are not available from that route.
- Add operational monitoring, backups, a real SMS provider, admin identity/authentication and audit logging, and legal review before production launch. Use a dedicated Atlas database user with the minimum required permissions.

## Code organization

Routes declare URLs, middleware handles shared authentication and validation, controllers coordinate requests, models describe MongoDB documents, and services contain reusable logic. Error responses are normalized by the final error middleware.
