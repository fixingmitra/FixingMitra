# Deployment environment configuration

The repository contains a Node.js API at the repository root and a Vite frontend in `frontend/`. It does not include Render or Vercel deployment manifests. The mapping below assumes the API is deployed to Render and the frontend to Vercel.

## Render: backend API

In Render, open the backend Web Service, select **Environment**, and add the variables below. Set them on the backend only. Do not put SMTP credentials or server secrets in Vercel.

| Variable | Purpose | Required for |
| --- | --- | --- |
| `SMTP_HOST` | SMTP server hostname, e.g. Gmail's `smtp.gmail.com` | Sending verification emails |
| `SMTP_PORT` | SMTP port, commonly `587` | Sending verification emails |
| `SMTP_SECURE` | `false` for STARTTLS on port 587; `true` for implicit TLS on port 465 | Sending verification emails |
| `SMTP_USER` | SMTP account username | SMTP authentication |
| `SMTP_PASS` | SMTP password or provider app password | SMTP authentication; secret |
| `EMAIL_FROM` | Sender name and address, such as `FixingMitra <sender@example.com>` | Verification email sender |
| `OTP_TTL_MINUTES` | Expiry duration used by OTP flows, including email verification | OTP validity |
| `OTP_PROVIDER` | Phone-login OTP provider selector | Production phone login |
| `MONGODB_URI` | MongoDB connection string for user profiles and OTP records | API runtime; secret |
| `JWT_ACCESS_SECRET` | Signs access tokens | Authenticated customer API; secret |
| `JWT_REFRESH_SECRET` | Signs refresh tokens | Authentication; secret |
| `AADHAAR_ENCRYPTION_KEY` | Encrypts vendor identity data; must be 64 hex characters | API startup; secret |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | Browser requests from Vercel |
| `NODE_ENV` | Set to `production` on Render | Production runtime |
| `ACCESS_TOKEN_TTL` | Access token lifetime; defaults to `15m` | Optional API runtime setting |
| `REFRESH_TOKEN_TTL` | Refresh token lifetime; defaults to `30d` | Optional API runtime setting |

Set `CORS_ORIGINS` to the exact Vercel production origin, with no path, for example `https://your-frontend.vercel.app`. Include localhost origins only if they are still needed. Render supplies `PORT` for the service; the API reads it automatically.

For Gmail SMTP, turn on 2-Step Verification and create a dedicated Google App Password. Put the Gmail address in `SMTP_USER`, the App Password in `SMTP_PASS`, and use the same Gmail address in `EMAIL_FROM`. For port 587 set `SMTP_SECURE=false`; for port 465 set `SMTP_SECURE=true`. Keep secrets in Render's Environment settings and rotate any secret that has been exposed.

The current API only implements mock phone OTP delivery for development. Production rejects `OTP_PROVIDER=mock`, but the `sms` provider is not implemented yet, so production sign-in needs an SMS integration before the Vercel UI can authenticate users. Email OTP delivery is implemented separately through SMTP.

## Vercel: frontend

In Vercel, open the frontend project, select **Settings → Environment Variables**, and add:

| Variable | Purpose | Required for |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Public base URL the browser uses to call the backend, including `/api/v1` | Frontend API requests |

Set it to the Render service URL, for example `https://your-api.onrender.com/api/v1`. This is a public URL, not a secret. Apply it to the needed environments (Production, Preview, Development), then redeploy so Vite builds with the new value.

There are safe templates in the root `.env.example` for backend/local configuration and in `frontend/.env.example` for the Vite frontend. Do not copy backend secret variables to Vercel. In production, real phone OTP delivery also needs an SMS provider; the repository currently only supports the mock phone OTP flow in development.
