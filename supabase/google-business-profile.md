# Google Business Profile: database and security (step 2)

Status: tested locally, **not deployed**. No Google account is connected and no Google call exists yet.

| File | Role |
|---|---|
| `migrations/20261216090000_google_business_profile.sql` | Tables, security, functions, daily cleanup |
| `rollback/20261216090000_google_business_profile.down.sql` | Undoes the migration; never runs by itself |
| `../test/db/` | 21 tests on a local copy of the database: `npm install`, then `npm run test:db` |

## Tables created

The names follow the existing `client_google_reviews_metrics`.

| Proposed name | Table | Content |
|---|---|---|
| `google_business_connections` | `client_google_connections` | One Google account per shop, status, agreement to share, reference to the token |
| `google_business_locations` | `client_google_locations` | Businesses of the account, selected ones, main one, service area |
| `google_business_reviews` | `client_google_reviews` | Rating, text, dates, owner's reply and its status |
| `google_business_metrics` | `client_google_metrics_daily` | Impressions, calls, website clicks and directions per day |
| `google_reputation_snapshots` | `client_google_reputation_snapshots` | Rating and total given by Google each day |
| `google_sync_logs` | `client_google_sync_logs` | Synchronization result and error code |

## Existing objects

No existing table, column, rule or function is changed.

| Object | Use |
|---|---|
| `client_feature_access` | `google_reviews` stays the only paid switch. A trigger is added to note when it is turned off |
| `client_google_reviews_metrics` | Manual monthly figures, kept separate |
| `client_credit_requests` | Receives activation requests, at 0 credit |
| `loyalty_audit_logs` | Records changes of locations and sharing |
| `client_has_feature()`, `is_platform_admin()` | Used by every rule |

## How both dashboards share the data

Both read the same tables and call the same functions. The database decides what each account receives.

| | Shop owner | Team member | Super Admin | Visitor |
|---|---|---|---|---|
| Connection state, businesses, synchronization | Own shop, module on | No | All shops | No |
| Reviews, statistics, rating | Own shop, module on | No | Only shops that agreed, module on | No |
| Google token | No | No | No | No |
| Write to these tables | No | No | No | No |

| Function | For | Use |
|---|---|---|
| `google_reputation_summary(client, location)` | Both | Rating and figures, with `source`: `google`, `manual` or `none` |
| `google_reviews_page(...)` | Both | Filtered reviews, page by page |
| `save_my_google_locations(selected, primary)` | Shop | Choose businesses |
| `save_my_google_sharing(true/false)` | Shop | Agree or stop sharing with Stamup |
| `client_request_google_module()` | Shop without the module | "Demander l'activation" |
| `admin_google_overview()` | Super Admin | One line per shop, without reviews or figures |
| `google_server_*` | Edge Functions only | Save a connection, read the token, save Google data, disconnect |

For the screens:
- Read named columns from `client_google_connections`. `select *` is refused because it would include the token reference.
- For the next page of reviews, send the `review_created_at` and `id` of the last review received.
- The Super Admin passes the shop's id as `p_client_id`.

**Source of the figures.** Once Google is connected, its data is used, even if the first synchronization has not finished: the figures are then empty, never replaced by manual ones or by 0.

## Retention

| Data | Kept |
|---|---|
| Reviews, rating, daily figures, business details | 29 days after Google last supplied them, then deleted by a daily job |
| Module turned off | Hidden at once, deleted by the daily cleanup after 7 days |
| Token after the module is turned off | Deleted when the server disconnects the shop, or by the daily cleanup after 14 days |
| Disconnection, or another Google account | Deleted at once |
| Synchronization logs | 90 days; codes only, no review text |

Google allows 30 days of storage and forbids aggregating stored content. For this reason the response rate is calculated when read and is not a column of the snapshots. Longer history will be read live from Google in a later step.

The 7-day delay replaces the immediate deletion planned in step 1: a switch clicked by mistake no longer disconnects the shop.

## Before production

1. **Compare the live database with the migrations.** It could not be read during this step. Check the recorded migrations with `supabase migration list`, and the policies on `client_feature_access`, `client_credit_requests` and `butcher_profiles`.
2. Back up the database.
3. Confirm that `pg_cron` and Vault are active. Existing jobs already use both.
4. Apply the migration on a separate Supabase test project first. The local tests use stand-ins for Vault, `pg_cron` and sign-in, and Postgres 19 instead of the Supabase version.
5. Run `supabase db push --dry-run`: only `20261216090000` should be listed.
6. Apply, then check that the `google-business-retention` job exists and that an ordinary shop account reads zero rows.

No secret is needed for this step. Google's client ID and secret belong to the OAuth step.

## Known limits

- "Ouvrir l'espace" signs the Super Admin in as the shop, so the database cannot tell them apart. The screens must disable connection and sharing in that mode.
- Revoking the token at Google needs an Edge Function, planned with OAuth.
- The same Google business can be connected by two Stamup shops. Each has its own separate copy.
