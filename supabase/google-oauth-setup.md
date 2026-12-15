# Google sign-in for Avis Google (step 3)

Status: installed and published on 15 December 2026, at the owner's request. The first real connection and reading of businesses worked the same day. When a Google setting is missing, both dashboards show "Configuration requise".

**Step 4 (businesses of the account)** was installed on 15 December 2026: migration `20261218090000`, the six functions, `GOOGLE_REDIRECT_URI`, `GOOGLE_CRON_SECRET` and the two Vault entries of the hourly check. The website is published.

The credentials are still saved as `Client ID` and `Client secret`. The functions accept these names as a fallback. Once the secrets exist as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, delete the two others and the fallback in `config()`.

Google Cloud project: `stumup`, number `182613437691`. The client ID must start with this number. The Super Admin panel shows both the number and the redirect URI in use.

## Addresses

| Use | Production | Test |
|---|---|---|
| **Authorized redirect URI** (Google) and `GOOGLE_REDIRECT_URI` | `https://stamup.app/loyalty/google/callback/` | `http://localhost:5173/loyalty/google/callback/` |
| Function called by that page | `https://juoyoqcmpqkcwsdtanhv.supabase.co/functions/v1/google-oauth-callback` | `https://obedbyrpqxcagfenecbz.supabase.co/functions/v1/google-oauth-callback` |

Copy the redirect URI exactly, including the last `/`. Do not give the Supabase address to Google. There are two reasons for using a page on `stamup.app`:

- **Security.** The page sends Google's answer with the shop's Stamup session, so the server can check that the person who comes back is the one who started. A direct return to Supabase has no session.
- **Google's review.** Google asks for proof that you own the domain. You own `stamup.app`, not `supabase.co`.

## 1. Google Cloud, step by step

Create two separate projects, `Stamup` and `Stamup Test`. Revoking an access at Google ends it for the whole project, so tests must not share the production one.

1. **Project:** open [console.cloud.google.com](https://console.cloud.google.com), then New project.
2. **API access request** (production project): fill in the [Business Profile API form](https://support.google.com/business/contact/api_default), choosing "Application for Basic API Access". You need the project number, the website, and the e-mail of an owner or manager of a Business Profile verified for at least 60 days.
3. **Branding** (Google Auth Platform → Branding): name `Stamup`, support e-mail, logo, home page `https://stamup.app`, privacy policy and terms links, authorized domain `stamup.app`, developer e-mail.
4. **Audience:** External. Keep "Testing" at first and add the Google addresses used for the tests as test users.
5. **Data Access:** add `openid`, `.../auth/userinfo.email` and `https://www.googleapis.com/auth/business.manage`.
6. **Clients** → Create client → Web application: add the redirect URI above. "Authorized JavaScript origins" stays empty. Copy the client ID and the secret straight into Supabase (section 2).
7. **APIs & Services → Library:** once access is approved, enable My Business Account Management, My Business Business Information, Business Profile Performance and Google My Business API.
8. **Quotas:** APIs & Services → each API → Quotas. 0 requests per minute means not approved yet; 300 means approved. Do not ask for more before real use requires it.

The connection itself can be tested before the API approval. Reading reviews cannot.

### Before opening to clients

| Item | Why |
|---|---|
| Publish the app (Audience → Publish) | In "Testing", each authorization expires after 7 days |
| Google verification | Without it, shops see a warning page, and 100 people at most can connect. It needs a demonstration video, the domain verified in Search Console, and the pages below |
| Privacy policy | Must say what Stamup reads from Google, why, how long (30 days at most) and how to remove access. The current page does not |
| Terms of service page | `stamup.app` does not have one |

## 2. Supabase settings

Dashboard → Edge Functions → Secrets. Never put these values in the code: both repositories are public.

| Secret | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | Ends with `.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | From the same client |
| `GOOGLE_REDIRECT_URI` | The address from the table above |
| `GOOGLE_CRON_SECRET` | A random value of at least 20 characters, for example from `openssl rand -hex 32` |

For the hourly check, run once in the SQL editor. Without these two lines the job does nothing.

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1', 'google_functions_url');
select vault.create_secret('<same value as GOOGLE_CRON_SECRET>', 'google_cron_secret');
```

## 3. Installing on the test project

The project `obedbyrpqxcagfenecbz` must be visible to the Supabase account used by the CLI.

```sh
supabase link --project-ref obedbyrpqxcagfenecbz
supabase db push
```

**Immediately afterwards**, run this in the test project's SQL editor. Older migrations schedule jobs that call the production functions by their address:

```sql
select cron.unschedule(jobid) from cron.job where jobname not like 'google-%';
```

Then deploy the functions:

```sh
supabase functions deploy google-oauth-start google-oauth-callback google-token-refresh google-connection-status google-disconnect --project-ref obedbyrpqxcagfenecbz
```

On the website side, change the URL and key in `docs/js/supabase-config.js` **on your computer only, without committing**, then run `npm run dev` and open `http://localhost:5173/loyalty/`.

## 4. Installing in production (after your approval)

**Step 4 (done), in this order:** migration `20261218090000` → `supabase functions deploy google-oauth-start google-oauth-callback google-token-refresh google-connection-status google-disconnect google-locations` → website. Functions deployed before the migration answer `server_error` for connected shops. Undo: `rollback/20261218090000_google_locations.down.sql`, after putting the previous functions back.

Steps 2 and 3, already done:

Steps 1 to 3 are done, except the secrets. Both migrations were applied as one transaction and recorded by hand: do not use `supabase db push`, because `20261215120000` is live but was never recorded, so it would run again. If the CLI hangs at "Initialising login role", the network blocks the database port: version 3 works over HTTPS with `supabase db query --remote`.

1. Follow "Before production" in `google-business-profile.md`.
2. `supabase link --project-ref juoyoqcmpqkcwsdtanhv`, then `supabase db push --dry-run`: only `20261216090000` and `20261217090000` should be listed.
3. Apply, deploy the five functions, add the secrets.
4. Publish the website **last**. Otherwise the panel shows "Indisponible" instead of "Configuration requise".

Undo: `rollback/20261217090000_google_oauth.down.sql`, then the one of step 2.

## How it works

| Function | Called by | Does |
|---|---|---|
| `google-oauth-start` | "Connecter" or "Reconnecter" | Prepares `state` and PKCE, returns Google's address |
| `google-oauth-callback` | The return page | Checks `state`, exchanges the code, saves the connection |
| `google-connection-status` | Both dashboards | State of the shop's connection. For the Super Admin: names of the missing settings |
| `google-token-refresh` | Hourly job, or a shop for itself | Asks Google for a new access token to check that the access works |
| `google-locations` | After connecting, "Actualiser", or the Super Admin's "Synchroniser" | Reads the businesses of the account, then the reviews, rating and statistics of the main one. At most every 15 minutes, 1 minute after a failure |
| `google-statistics` | The chart in Avis Google | Reads 18 months of daily statistics live from Google. Never saved: storage is limited to 30 days |
| `google-disconnect` | "Déconnecter", in both dashboards | Revokes at Google, then deletes connection, data and token |

All the rules are in `functions/_shared/google-oauth.ts`. `accessToken()` gets a new access token each time one is needed.

- **Every call checks** the Stamup session, that the account owns a shop (team members are refused), and `client_feature_access.google_reviews`. For a shop, it always comes from the session, never from the request. Only the Super Admin can name a shop.
- **The Super Admin** can refresh, disconnect or connect a shop. "Connecter avec mon compte" uses Stamup's Google account, which must be a manager of the shop's profile. "Demander au client" copies a message for the shop. The Super Admin cannot replace a working connection made by the shop (`connected_by_shop`); the shop can always replace Stamup's.
- **Connected by Stamup** (`connected_by_stamup`, since `20261220090000`): that Google account manages several shops, so the shop sees neither the other businesses nor the account's address. No business is chosen automatically. Only the Super Admin chooses, with `admin_save_google_location()`.
- **Choice of the business**: since `20261221090000` the Super Admin can choose for every connected shop, in "Connexions Google" or after "Ouvrir l'espace". A business followed for another shop is refused.
- **Refusals by Google** are saved as a code, and the connection stays: `api_approval_pending` (quota 0), `api_disabled`, `permission_denied`, `google_rate_limited`, `google_unavailable`. `scope_missing` asks the shop to connect again.
- **Reviews and statistics** (since `20261222090000`): two Google services, each with its own log line (`reviews_full`, `metrics`), so one can fail without the other. Read after a choice, with "Actualiser", and once a day by the hourly job. On 15 December 2026 the statistics worked with the real Google; the reviews answered `api_disabled` until "Google My Business API" (`mybusiness.googleapis.com`) is enabled in Google Cloud.
- **New reviews** (since `20261225090000`): the hourly job also reads the 50 latest reviews of each connected shop. A new review gives one alert in Stamup and one e-mail (`RESEND_API_KEY`), without the review's content. Automatic replies are off by default: Google requires the user's prior, specific and express consent. Only the shop can switch them on, for one business, with its own texts, for new 4–5 star reviews. Each review gets one attempt at most, and an existing reply is never replaced.
- **`state`**: random, stored as a hash, linked to the shop, valid 10 minutes, used once. The PKCE verifier stays in a table that no API role can read.
- **Tokens**: the refresh token is only in Supabase Vault. Access tokens are never saved. No answer or log contains one, including for the Super Admin.
- **Same Google account in two shops**: disconnecting one does not revoke at Google, because that would cut the other.
- **Google unreachable during a disconnection**: everything is deleted at Stamup, and the shop is told where to remove the access itself.
- **An access removed at Google** appears when the shop opens the page (checked once an hour at most) or through the hourly job, which checks each shop once a day.

## Limits

- "Ouvrir l'espace" signs the Super Admin in as the shop. Since `20261219090000`, the dashboard marks that session (`mark_admin_view()`) before reading anything: the database then hides reviews and statistics unless the shop agreed to share them, and refuses to change that agreement. A shop that belongs to the Super Admin's own account is not restricted (`20261223090000`). The mark comes from the Stamup dashboard, so it does not stop somebody with full access to the database. The connection buttons are only disabled on screen. The sharing choice does not limit what Stamup's Google account sees directly on Google.
- Google refuses its sign-in page inside mobile apps. In the Stamup app, the panel asks the shop to use a browser.

## Tests

`npm install`, then `npm run test:db`: 86 tests, 53 of them for sign-in and businesses in `test/db/google-oauth.test.mjs`.
