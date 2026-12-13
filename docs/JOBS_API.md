# Vendor jobs and job post types

Base path: `/api/v1`. Vendor routes require `Authorization: Bearer <accessToken>` for an account with the `serviceProvider` or `shopOwner` role. A vendor profile must be active and verified before creating or publishing a job. Admin routes require the configured `x-admin-api-key` header.

## Vendor endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/vendor/job-post-types` | List active job post types for selection |
| GET | `/vendor/jobs?page=1&limit=20` | List the authenticated vendor's jobs; optional `isActive` and `postType` filters |
| POST | `/vendor/jobs` | Create a job using multipart form data |
| PUT | `/vendor/jobs/:jobId` | Update a vendor-owned job; accepts JSON or multipart form data |
| DELETE | `/vendor/jobs/:jobId` | Soft-delete a vendor-owned job (returns `204`) |

Create requires `postName`, `description`, `postType` (an active post type ID), `validTill` (future date; `validUntil` is accepted for compatibility), and an `image` upload. Image uploads accept JPEG, PNG, and WebP, subject to `MAX_UPLOAD_MB`. Optional fields: `salaryMin`, `salaryMax`, `salaryCurrency`, and `isActive`. Salary limits are non-negative numbers and the minimum cannot exceed the maximum. Vendor business name, mobile, WhatsApp, and email are snapshotted from the authenticated vendor profile. New jobs default to active and not a favorite.

Update supports `postName`, `description`, `postType`, salary fields, `validTill` (or legacy `validUntil`), `isActive`, `isFavorite`, and an optional replacement `image`. Only the owning vendor can update or delete the job. Responses include the populated post type, public image URL, and a computed `salaryRange`.

## Admin post type endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/job-post-types` | List active post types; use `?active=all` to include inactive types |
| POST | `/admin/job-post-types` | Create a post type with `{ "name": "Full-time", "description": "..." }` |
| PATCH | `/admin/job-post-types/:postTypeId` | Update its name, description, or `isActive` |
| DELETE | `/admin/job-post-types/:postTypeId` | Deactivate a post type so it cannot be selected for new jobs |

Only admins can create or manage post types. Names are unique; slugs are generated from names. Deleting a post type deactivates it and preserves existing job references.
