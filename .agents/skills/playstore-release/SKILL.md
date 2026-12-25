---
name: playstore-release
description: >-
  Step-by-step runbook for preparing, signing, verifying, and publishing the NKD CRM Android application (Capacitor shell in frontend/android) to the Google Play Store as a signed Android App Bundle (.aab). Use when asked to build a Play Store release, set up Android upload keystore signing, bump versionCode/versionName, configure Play Store privacy/data-safety compliance, or publish an update to Google Play Console.
---

# NKD CRM — Google Play Store Release Runbook

Use this skill whenever preparing **NKD CRM** (`com.radhixtechnologies.nkdcrm`) for Google Play Console submission or release updates.

## Architecture Overview (Verified in Repo)

* **Primary Play Store Target (Capacitor v7):** `frontend/android/`
  * Application ID / Namespace: `com.radhixtechnologies.nkdcrm` (`frontend/capacitor.config.json`, `frontend/android/app/build.gradle`)
  * SDK Levels: `minSdkVersion = 23`, `compileSdkVersion = 35`, `targetSdkVersion = 35` (`frontend/android/variables.gradle`)
  * API Routing: `frontend/src/services/api.js` automatically detects `Capacitor.isNativePlatform()` and routes API requests to `https://nkdpowersolutions.in/api`.
* **Legacy / Secondary Track:** `mobile_app/` (Flutter, `com.radhixtechnologies.nkd_crm`). Do **not** publish both under different package names without user decision; use `frontend/android/` when shipping the full Web/React CRM feature set.

---

## Step 1: Gitignore & Signing Keystore Setup (One-Time Per App)

> **CRITICAL:** Never commit `.jks`, `.keystore`, or `keystore.properties` to Git. If you lose your Upload Keystore, Google Play Console rejects future updates unless you request an upload key reset.

1. Ensure `frontend/android/.gitignore` ignores keystore secrets:
   ```gitignore
   *.jks
   *.keystore
   keystore.properties
   ```
2. Generate the Play Store Upload Keystore (`RSA 2048`, valid `10000` days) outside the repo or in `frontend/android/app/nkd-crm-upload.jks`:
   ```powershell
   keytool -genkey -v -keystore frontend/android/app/nkd-crm-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias nkd-crm-upload
   ```
3. Store passwords in `frontend/android/keystore.properties` (never committed):
   ```properties
   storeFile=nkd-crm-upload.jks
   storePassword=<YOUR_STORE_PASSWORD>
   keyAlias=nkd-crm-upload
   keyPassword=<YOUR_KEY_PASSWORD>
   ```
4. Back up `nkd-crm-upload.jks` and `keystore.properties` in an encrypted vault / password manager immediately.

---

## Step 2: Configure Release Signing & Hardening

1. **Signing Config (`frontend/android/app/build.gradle`):**
   Load `keystore.properties` (when present) and attach `signingConfig signingConfigs.release` to `buildTypes.release`. Also enable `minifyEnabled false` (or test ProGuard rules thoroughly if enabling R8/ProGuard) and keep `testInstrumentationRunner`.
2. **Version Bump (`frontend/android/app/build.gradle`):**
   Google Play rejects any `.aab` whose `versionCode` is not strictly higher than the previous upload:
   * Current baseline: `versionCode 5`, `versionName "1.4"`
   * Increment `versionCode` by `+1` (e.g. `6`) and update `versionName` (e.g. `"1.5.0"`) for every Play Store upload.
3. **HTTPS / Cleartext Policy (`AndroidManifest.xml` & `capacitor.config.json`):**
   * Production backend uses HTTPS (`https://nkdpowersolutions.in`).
   * Before Play Store release, set `android:usesCleartextTraffic="false"` in `frontend/android/app/src/main/AndroidManifest.xml` and remove `"cleartext": true` from `frontend/capacitor.config.json` to avoid Play Console network security warnings.
4. **Permissions Check (`frontend/android/app/src/main/AndroidManifest.xml`):**
   * Verified permissions: `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`.
   * Confirm **no** `ACCESS_BACKGROUND_LOCATION` or broad `READ_MEDIA_*` / `MANAGE_EXTERNAL_STORAGE` permissions are added unless explicitly needed and justified.

---

## Step 3: Build Web Assets, Sync Capacitor & Generate Signed `.aab`

Run from the repository root (`d:\React\NKD-CRM-main`):

1. Lint and build the production frontend bundle, then sync into `frontend/android/`:
   ```powershell
   npm --prefix frontend run lint
   npm --prefix frontend run android:sync
   ```
2. Build the signed Android App Bundle (`.aab`) using Gradle wrapper inside `frontend/android`:
   ```powershell
   Push-Location frontend\android
   .\gradlew.bat clean bundleRelease
   Pop-Location
   ```
3. Verify the output `.aab` path and signature:
   * Output artifact: `frontend\android\app\build\outputs\bundle\release\app-release.aab`
   ```powershell
   jarsigner -verify -verbose -certs frontend\android\app\build\outputs\bundle\release\app-release.aab
   ```
4. *(Optional Local Device Check)* Build a release APK (`.\gradlew.bat assembleRelease`) to smoke-test login, GPS geofence punch, camera/file upload, and PDF downloads on a physical Android phone before uploading `.aab`. Keep `NKD-CRM.apk` updated only if direct APK distribution via `/api/download/apk` is still required.

---

## Step 4: Play Console Store Listing & Compliance Checklist

Before submitting for Google Play Review, verify all mandatory declarations match NKD CRM's live behavior:

1. **Privacy Policy URL (Mandatory):**
   * Host an accessible public HTTPS privacy policy page (e.g., `https://nkdpowersolutions.in/privacy-policy`) linked in Play Console → *App content → Privacy policy*.
2. **Account Deletion Disclosure (Mandatory due to `/register` self-registration):**
   * Google Play requires apps with in-app account creation (`/register`) to provide an account deletion mechanism and a public web link for requesting account deletion. Ensure HR/Super Admin deletion process or an account deletion request page/endpoint is documented in Play Console → *Data safety → Delete account URL*.
3. **App Access / Demo Login for Reviewers (Mandatory):**
   * Play Console → *App content → App access*: Provide a restricted reviewer test credential (Email + Password that bypasses OTP setup, e.g., a pre-approved `EMPLOYEE` test account) so Google reviewers can test Attendance, Leave, DPR, and Profile flows without blocking on OTP.
4. **Data Safety & Permissions Mapping:**
   * **Location (Approximate & Precise):** Collected on user action only (foreground GPS geofence check-in/check-out). Not shared with third-party ad networks.
   * **Personal Info (Name, Email, Phone, Address, Employee ID):** Collected for HR, Attendance, Payroll, and Account Security. Encrypted in transit (`HTTPS`).
   * **Photos / Files:** Uploaded intentionally by user (KYC documents, DPR site photos, Expense bills).
5. **Play App Signing & Testing Track:**
   * Enroll in **Play App Signing** on first upload (Google manages the app signing key; your `.jks` acts as the upload key).
   * Note: Personal Play Console accounts created after Nov 2023 require **Closed Testing** (12+ testers opted in continuously for 14 days) before Production access; Organization accounts (D-U-N-S verified) can submit directly to Production.

---

## Validation After Any Release Prep Change

1. `npm --prefix frontend run lint` exits `0`.
2. `npm --prefix frontend run android:sync` updates `frontend/android/app/src/main/assets/public/` with zero missing assets.
3. `.\gradlew.bat bundleRelease` produces `app-release.aab` signed by the upload keystore (never debug-signed) with incremented `versionCode`.
4. `git status` shows **no** `.jks`, `.keystore`, `.aab`, or `keystore.properties` staged.
