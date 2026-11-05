# Moving file storage to Cloudflare R2 (plan for sign-off)

Status: **steps 1–3 done 2026-11-05**: bucket created; R2 storage and the copy script built and tested against it. Next: the cut-over. Chosen over Google Cloud Storage on 2026-11-04:
serving files is free on R2, and the site serves far more photo and video bytes than it stores.

## Today

Every uploaded file is a file on the Railway volume (`STORAGE_ROOT`), written and read only by
`apps/api/src/platform/storage/storage.service.ts`. Callers: listing photos, videos and
voice-overs, listing documents, project media, seller KYC, agent application documents.
The ceilings, from `docs/driver-app/ARCHITECTURE.md`: one API replica, one disk holding
everything (including damage-claim evidence), and a volume that videos will fill fast.

## What changes

**One file, behind the same methods.** `StorageService` keeps its interface (`save`, `read`,
`remove`, `startPieces`, `appendPiece`, `sizeOf`, `promote`). A second implementation writes to
an R2 bucket; `main.ts` picks it when the R2 variables are set, and keeps the disk version for
tests and for anyone running without them. No caller changes, no database change: the stored
keys (`listings/<uuid>.jpg`) become the object keys, unchanged.

| method | on R2 |
| --- | --- |
| `save` | `PutObject` with the content type |
| `read` | `GetObject`, passing the byte range through, so video seeking keeps working |
| `remove` | `DeleteObject` (already gone is fine, as today) |
| `startPieces` / `appendPiece` / `sizeOf` | each 3MB piece is its own object, `uploads/<uuid>/<n>`; a piece is accepted only if it is the next number, as today |
| `promote` | reads the pieces in order, writes one object, deletes the pieces |

`promote` holds one finished file in memory (50MB at most, a video). Fine at this size; if many
videos finish at once, switch to a streamed multipart upload (one more package).

**Still served through the API.** Files keep going out through the API's own routes, which check
who may see what (a draft's photos, KYC documents) and send `nosniff`. The bucket is **private**:
no public URL, no public access. Serving listing photos straight from Cloudflare's CDN is a later,
separate step, for public files only.

**Safety kept.** The key pattern check stays, so a key from anywhere else is still refused.

## New dependency

`@aws-sdk/client-s3` in `apps/api` (R2 speaks the S3 protocol). Approved 2026-11-04.

## Settings

| variable | value |
| --- | --- |
| `R2_ACCOUNT_ID` | from the Cloudflare dashboard |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | an R2 API token limited to this one bucket, Object Read & Write |
| `R2_BUCKET` | `buybuild-files` |
| `FILE_STORAGE` | `r2` to switch the API onto the bucket; absent keeps the volume |

Set on the Railway API service, and in `apps/api/.env` locally. Local development points at the
**same bucket**, because localhost already uses the production database: a photo uploaded
locally creates a production row, and its file must be where production looks.

## Steps

1. **You:** in Cloudflare, create the bucket `buybuild-files` (location hint: Asia-Pacific),
   leave public access off, and create an API token scoped to it. Put the four values in Railway
   and in `apps/api/.env`.
2. **Me:** build the R2 version and its tests, behind the variables, so nothing changes until
   they are set.
3. **Me:** a copy script that walks the volume and uploads every file under the same key,
   skipping any already in the bucket at the same size, so it can run more than once.
4. **Cut-over, together.** The four `R2_*` settings alone change nothing; `FILE_STORAGE=r2` is
   the switch, so the code can be deployed before the files move.
   1. Deploy this branch with the four settings in Railway and **no** `FILE_STORAGE`.
   2. On the API service: `railway ssh`, then
      `node dist/src/platform/storage/copy-to-r2.js --dry-run` (counts only), then without
      `--dry-run`. Expect `Failed: 0`.
   3. Set `FILE_STORAGE=r2` in Railway (it redeploys), then run the copy again to catch files
      uploaded in between.
   4. Check a listing photo, a video (with seeking), a voice-over and a KYC document in the
      admin screens. To go back: remove `FILE_STORAGE`; the volume still has everything.
5. **Keep the volume two weeks**, then remove it. After that the API can run a second replica.

## Cost

About $0.015 per GB a month stored, 10GB free; reads and downloads free. At today's size, about
nothing.

## Not in this plan

Uploading straight from the browser to R2 (would lift the 3MB piece size and the Vercel body
limit), serving public photos from the CDN, and image resizing. Each can follow.
