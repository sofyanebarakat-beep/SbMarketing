# Stamup Business — Google Play Console Upload Guide

This Android app (`fr.sbmarketing.stamup.merchant`) is a **merchant-only** app for shop owners using [https://stamup.app/](https://stamup.app/). It opens directly into `/connexion/` → `/dashboard/`, blocks `/admin/`, and opens external links in the system browser.

---

## 1. Create Your Signing Keystore (One-Time)

Google Play requires a signed `.aab` (Android App Bundle). Run this once on any machine with Java (`keytool`) — or install JDK on Mac with `brew install openjdk`:

```bash
keytool -genkeypair -v -storetype PKCS12 \
  -keystore stamup-release.keystore \
  -alias stamup \
  -keyalg RSA -keysize 2048 -validity 10000
```

Keep `stamup-release.keystore` backed up safely (never commit it to Git).

Then encode it to Base64:
```bash
base64 -i stamup-release.keystore | pbcopy
```

Add these **4 GitHub Repository Secrets** in `SbMarketing` → **Settings → Secrets and variables → Actions → New repository secret**:
- `ANDROID_KEYSTORE_BASE64`: the Base64 string copied above
- `ANDROID_KEYSTORE_PASSWORD`: your keystore password
- `ANDROID_KEY_ALIAS`: `stamup`
- `ANDROID_KEY_PASSWORD`: your key password (same as the keystore password if you used the same one)

---

## 2. Download the `.aab` File (Ready for Google Play)

1. Open GitHub → **Actions** → **Build Stamup Business Android (Google Play)**.
2. Click **Run workflow** (or push any change in `mobile/stamup-merchant/`).
3. Download the artifact **`stamup-business-google-play-aab`** (`app-release.aab`).
   - You can also download `stamup-business-test-apk` (`app-debug.apk`) to install and test directly on an Android phone.

---

## 3. Google Play Console — Exact Fields to Fill In

### App Details
- **App name:** `Stamup Business`
- **Package ID:** `fr.sbmarketing.stamup.merchant`
- **Default language:** French (France) — `fr-FR` (optional secondary: English `en-US`)
- **App or game:** App
- **Free or paid:** Free
- **Category:** Business (Professionnel)
- **Contact email:** `contact@sbmarketing.fr`
- **Website:** `https://stamup.app/`

### Store Listing — French (`fr-FR`)
- **Short description (78 / 80 chars):**
  > Gérez votre carte de fidélité digitale Stamup : visites, clients et récompenses.
- **Full description:**
  > Stamup Business est l’espace dédié aux commerçants partenaires Stamup (par SB Marketing).
  >
  > Pilotez votre programme de fidélité digitale directement depuis votre téléphone Android :
  > • Validez les visites de vos clients en un geste
  > • Remettez les récompenses débloquées en caisse
  > • Consultez la liste de vos clients fidèles et leur progression
  > • Personnalisez votre offre, votre nombre de tampons et votre logo
  > • Envoyez des notifications push et offres promotionnelles à vos clients
  > • Téléchargez vos affiches et QR codes prêts à imprimer
  > • Surveillez la protection anti-fraude et enregistrez la position de votre commerce
  >
  > Cette application est réservée aux commerçants disposant d’un compte Stamup.
  > Pour créer votre accès commerçant, rendez-vous sur https://stamup.app/

### Store Listing — English (`en-US`, optional)
- **Short description (76 / 80 chars):**
  > Manage your Stamup digital loyalty card: visits, customers, rewards & push.
- **Full description:**
  > Stamup Business is the companion app for Stamup partner merchants (by SB Marketing).
  >
  > Manage your digital stamp card directly from your Android phone:
  > • Approve customer visits and redeem unlocked rewards at the till
  > • Track your loyal customers and stamp balances in real time
  > • Edit your loyalty offer, stamp count, terms and business logo
  > • Send push notifications and promotions to opted-in customers
  > • Access your printable QR code posters and anti-fraud settings
  >
  > Every stamp grows your business. Merchant account required (https://stamup.app/).

### Graphics (Ready to Upload)
- **App icon (512 × 512 PNG):** `mobile/stamup-merchant/play-store-assets/app-icon-512.png`
- **Feature graphic (1024 × 500 PNG):** `mobile/stamup-merchant/play-store-assets/feature-graphic-1024x500.png`
- **Phone screenshots (at least 2 required, 16:9 or 9:16):** Install `app-debug.apk` on your phone (or open `https://stamup.app/dashboard/` in Chrome mobile view 412×915) and take 3–4 screenshots: Login screen, Overview dashboard, Loyalty card editor, Customers/Visits list.

---

## 4. App Content & Policy Forms (Play Console → Policy → App content)

- **Privacy Policy URL:**
  `https://www.sbmarketing.fr/politique-de-confidentialite/#carte-fidelite`
- **Account deletion URL:**
  `https://www.sbmarketing.fr/acces-aux-donnees/`
- **Ads:** No, my app does not contain ads.
- **App Access (IMPORTANT — Required because the app requires login):**
  Select **"All or some functionality is restricted"** → Add instructions with a demo merchant email & password so Google's reviewer can sign in and test `/dashboard/`.
- **Target Audience:** 18 and over (Business merchants).
- **Content Rating (IARC):** Complete the short questionnaire (No violence, no user-generated public chat, no gambling → rated **PEGI 3 / Everyone**).
- **Data Safety:**
  - Collects data? **Yes**
  - Encrypted in transit? **Yes** (HTTPS / TLS)
  - Users can request data deletion? **Yes** (`https://www.sbmarketing.fr/acces-aux-donnees/`)
  - Data types collected:
    - **Personal info → Email address** (App functionality, Account management — required for merchant login)
    - **Location → Precise location** (Optional — only when merchant taps "Enregistrer la position" in Settings to enable on-site anti-fraud verification)
  - Data shared with third parties? **No** (Supabase is your service provider/processor, not third-party sharing).

---

## 5. Upload & Publish

1. In Google Play Console, go to **Testing → Closed testing** (required for new personal Play Console accounts: 12 testers opted in for 14 days) or **Production** (for organization accounts).
2. Click **Create new release** → upload `app-release.aab`.
3. Add release notes (e.g. `Première version de Stamup Business pour les commerçants.`).
4. Click **Next → Save → Send for review**.

---

## 6. Apple App Store (iOS) Build & Upload

The iOS native project is in `mobile/stamup-merchant/ios/` (using Swift Package Manager — no CocoaPods required) with Bundle ID `fr.sbmarketing.stamup.merchant`, Display Name `Stamup`, opaque 1024×1024 Butterfly Bloom App Icon, and safe-area / keyboard support.

1. Make sure you have **Xcode** installed on your Mac and an active **Apple Developer Program** membership (\$99/year).
2. Sync the latest web assets into the iOS project:
   ```bash
   cd mobile/stamup-merchant
   npm run sync:ios
   npm run open:ios
   ```
3. In Xcode:
   - Select the **App** target → **Signing & Capabilities** → select your Apple Developer **Team** (Automatically manage signing).
   - Set **Any iOS Device (arm64)** as the build destination.
   - Click **Product → Archive** → **Distribute App → App Store Connect → Upload**.
4. In **App Store Connect**, complete the listing using the same Privacy Policy (`https://www.sbmarketing.fr/politique-de-confidentialite/#carte-fidelite`), descriptions, and demo merchant reviewer credentials from Sections 3–4 above.
