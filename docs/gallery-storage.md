# Gallery storage

- Upload: site admin (`admin.html`, tab Galleria foto), never YC Hub app.
- Browser converts each photo to WebP (full max 1600 px, thumbnail max 640 px); canvas re-encoding strips EXIF/GPS.
- Dedicated storage: orphan Git branch `gallery-media` in this repository, initialized by the first admin upload. It contains only `albums/<album-id>/*.webp`.
- `gallery.json` on `main` contains album metadata, tags, cover, consent flag and moderation status (`draft`, `review`, `published`).
- Public `gallery.html` shows only `published` albums with `consent_verified: true`.
- Consent must be checked in admin before uploading or publishing. Draft/review photos are not listed publicly, but the media branch is public: do not upload photos without publication consent.
- Deleting an album removes its metadata first, then its media files from `gallery-media`.
