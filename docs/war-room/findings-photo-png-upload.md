# War Room Manual Testing Findings

## PP-1262 — Profile photo PNG/JPG replace (`war-room/photo-png-upload`)

### 1. Avatar not updated & response still shows old `.pdf` `fileName` / `fileKey` after 200 OK
- **Observed:**
  - Replacing a `PROFILE-PHOTO` document returns `200 OK` and displays the success toast (`"Document replaced successfully"`).
  - However, the avatar in the UI is not updated.
  - The API response still returns the old `.pdf` `fileName` and `fileKey` (`mimeType` is updated to `"image/png"`, `fileSize` is `11582`), rather than an updated filename/key.
- **Response payload:**
```json
{
    "success": true,
    "message": "Document replaced successfully",
    "data": {
        "id": "0041163c-c129-4cf3-9576-202b126fddab",
        "candidateId": "be9612a1-8d3c-4162-b3b6-e568ef8688c3",
        "visaImmigrationId": null,
        "documentType": "PROFILE-PHOTO",
        "fileName": "sample-76ca6a.pdf",
        "fileKey": "sonar/sandbox/dummy/533668f2bb8adfc99a3fb44abd76f668.pdf",
        "fileSize": 11582,
        "mimeType": "image/png",
        "uploadedAt": "2026-09-01T13:58:48.047Z",
        "isApproved": true,
        "isRejected": false,
        "isHold": false,
        "notes": null,
        "approvedBy": "aa5b337d-443a-4699-90f3-f35ff00d88cb",
        "approvedAt": "2026-09-01T13:58:48.002Z"
    }
}
```


### 2. Retest failed — `fileName` updated (`R.png`), but `fileKey` still refers to dummy key and avatar is not updated
- **Observed:**
  - `war-room/photo-png-upload` retest failed.
  - The API returns `200 OK` and displays the success toast (`"Document replaced successfully"`), and `fileName` is now updated to `"R.png"` (`mimeType`: `"image/png"`, `fileSize`: `947458`).
  - However, the avatar in the UI is still not updated, and `fileKey` still refers to the dummy key (`"sonar/sandbox/dummy/533668f2bb8adfc99a3fb44abd76f668.png"`).
  - Additionally, viewing/downloading fails with `403` (`{"success":false,"message":"You are not allowed to access this document"}`) because `validateDocumentAccess` (`backend/src/middlewares/documentAccess.middleware.ts`) derives the document type from the `fileKey` filename rather than `PROFILE-PHOTO`.
- **Response payload:**
```json
{
    "success": true,
    "message": "Document replaced successfully",
    "data": {
        "id": "0041163c-c129-4cf3-9576-202b126fddab",
        "candidateId": "be9612a1-8d3c-4162-b3b6-e568ef8688c3",
        "visaImmigrationId": null,
        "documentType": "PROFILE-PHOTO",
        "fileName": "R.png",
        "fileKey": "sonar/sandbox/dummy/533668f2bb8adfc99a3fb44abd76f668.png",
        "fileSize": 947458,
        "mimeType": "image/png",
        "uploadedAt": "2026-09-01T13:58:48.047Z",
        "isApproved": true,
        "isRejected": false,
        "isHold": false,
        "notes": null,
        "approvedBy": "aa5b337d-443a-4699-90f3-f35ff00d88cb",
        "approvedAt": "2026-09-01T13:58:48.002Z"
    }
}
```
