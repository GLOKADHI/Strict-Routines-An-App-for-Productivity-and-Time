# StrictRecords APK — One-time App Owner Registration

## User experience

1. On first launch, the APK calls `GET /api/mobile/admin-bootstrap`.
2. If owner registration is open, it shows a one-time registration screen.
3. The owner can sign in with an existing Firebase Email/Password account, create one and verify it, or sign in with Google.
4. The signed-in Firebase account must have a verified email.
5. The server requires that exact email to match `OWNER_BOOTSTRAP_EMAIL` in Vercel. The Android client cannot choose or override the authorized email.
6. The server atomically claims the single Firestore owner record and assigns the `strictrecordsRole=OWNER` custom claim.
7. After a successful response, the APK marks the local UI state as complete, hides the registration entry and old local PIN admin entry, and offers the Admin Web Portal.
8. On reinstall or cleared app storage, the APK checks Firestore status again. A completed owner registration does not reopen.

The APK does not provide proof-review, points-editing or device-control admin features after this change. Those tasks remain in the Admin Web Portal.

## Firebase project setup

Firebase project: `strict-records-6d0ab`

Register an **Android app** in Firebase with package name:

`com.strictrecords.app`

Add both SHA-1 and SHA-256 signing certificate fingerprints:
- Debug keystore fingerprint for local/debug APKs.
- Production release keystore fingerprint for the distributed APK.

Enable:
- Authentication → Email/Password
- Authentication → Google
- Cloud Firestore

The Web App ID is not the same as the Android App ID. Use the Android App ID shown under the newly registered Android application.

## Android Gradle configuration

Add these properties to your user-level `~/.gradle/gradle.properties` or CI environment. Do not commit keystore credentials.

```properties
STRICTRECORDS_FIREBASE_API_KEY=your_firebase_api_key
STRICTRECORDS_FIREBASE_PROJECT_ID=strict-records-6d0ab
STRICTRECORDS_FIREBASE_SENDER_ID=451667689652
STRICTRECORDS_FIREBASE_ANDROID_APP_ID=1:451667689652:android:YOUR_ANDROID_APP_ID
STRICTRECORDS_GOOGLE_WEB_CLIENT_ID=YOUR_WEB_OAUTH_CLIENT_ID.apps.googleusercontent.com
STRICTRECORDS_ADMIN_API_BASE_URL=https://strictrecords-admin.vercel.app
```

The Google Web OAuth Client ID is used to request an ID token for Firebase credential sign-in. The Android package SHA fingerprints must be registered with the same Google/Firebase project.

## Vercel server environment

Set these server-only environment variables for Production and Preview:

- `FIREBASE_PROJECT_ID=strict-records-6d0ab`
- `FIREBASE_CLIENT_EMAIL=<Firebase service-account client_email>`
- `FIREBASE_PRIVATE_KEY=<Firebase service-account private_key>`
- `OWNER_BOOTSTRAP_EMAIL=<exact email permitted to claim the app owner>`
- `ADMIN_PORTAL_URL=https://strictrecords-admin.vercel.app`

Use a Firebase Admin service account for the same Firebase project. Store its private key only in Vercel encrypted environment variables. Do not commit it or put it in the APK.

The endpoint is protected by Firebase ID-token verification and exact email matching. A user-supplied email field alone never grants owner access.

## Cloud Firestore

The Vercel server function stores:
- `strictrecordsAppAdmin/owner` — the single immutable owner registration record.
- `strictrecordsAppAdminAudit` — append-only owner-registration audit events.

Deny client SDK reads/writes to these collections in Firestore security rules. Firebase Admin SDK server functions bypass client rules.

## Deployment protection

The APK must be able to reach `https://strictrecords-admin.vercel.app/api/mobile/admin-bootstrap` without a Vercel team SSO login page. Do not embed a Vercel protection-bypass token in the APK. If production deployment protection blocks API requests, use an unprotected production custom domain or move this API to an authenticated Firebase Cloud Function/Cloud Run service.

## Expected result

Before registration: a one-time owner setup screen/card appears.

After registration: the APK hides owner registration and the local admin-console entry. The Profile settings offer a link to the Admin Web Portal. The web portal recognizes the Firebase `OWNER` custom claim after the next token refresh/sign-in.
