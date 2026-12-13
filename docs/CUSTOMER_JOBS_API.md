# Customer job browsing APIs

Base URL: `/api/v1`. All endpoints require a customer access token (`Authorization: Bearer <accessToken>`) and a `user` role.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/customer/jobs/nearby?page=1&limit=20` | List active, unexpired jobs from active verified vendors within 40 km of the customer's active saved address |
| GET | `/customer/jobs/search?title=Electrician&postType=full-time` | Search active, unexpired jobs by title and/or post type ID, slug, or exact name |
| GET | `/customer/jobs/:jobId` | Get full details for one active, unexpired job |

The nearby response includes image URL, post name, description, vendor business name, salary fields and formatted salary range, populated post type, vendor mobile and WhatsApp numbers, favorite status, `validTill`, and distance in km. Existing records with `validUntil` remain supported.

All browsing endpoints filter for `isActive: true`, a future validity date, and non-deleted jobs. Missing customer location returns `404 ADDRESS_NOT_FOUND`; an inactive, expired, deleted, or unknown job detail returns `404 NOT_FOUND`.
