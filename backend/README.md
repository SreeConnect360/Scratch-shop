# ReeVibes Backend (Standalone Render Deployment via Docker)

This folder contains a copy of the ReeVibes Spring Boot backend service, prepared for standalone deployment on **Render** using Docker.

## Render Deployment Settings

Configure the following settings in your Render dashboard when creating a new **Web Service**:

1. **Runtime / Language**: Select `Docker` from the dropdown list.
2. **Branch**: `main` (or whichever branch you push to)
3. **Region**: Choose the region closest to you.

Render will automatically read the `Dockerfile` inside this directory to build and run your Spring Boot application on port `8081`.

## Environment Variables to Add in Render

Add the following environment variables in your Render Web Service settings (**Environment** tab):

| Key | Value / Description |
|---|---|
| `DB_URL` | `jdbc:postgresql://aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require&prepareThreshold=0` |
| `DB_USERNAME` | `reevibes_server.rofhcjedmviwzysipmav`, once it has a password (see Security below) |
| `DB_PASSWORD` | Supabase database password (required, no default) |
| `RAZORPAY_KEY_ID` | Razorpay key id (required, no default) |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret (required, no default) |
| `RAZORPAY_WEBHOOK_SECRET` | Secret set on the Razorpay webhook (required, no default) |
| `SHIPROCKET_EMAIL` | Shiprocket API user email (required, no default) |
| `SHIPROCKET_PASSWORD` | Shiprocket API user password (required, no default) |
| `SHIPROCKET_WEBHOOK_TOKEN` | Token entered in Shiprocket's webhook settings (required, no default) |
| `SPRING_JPA_HIBERNATE_DDL_AUTO` | `none` |
| `GMAIL_CLIENT_ID` | Your Google OAuth Client ID |
| `GMAIL_CLIENT_SECRET` | Your Google OAuth Client Secret |
| `GMAIL_REFRESH_TOKEN` | Your Google OAuth Refresh Token |
| `APP_CORS_ORIGINS` | Optional. Websites that may call this API, separated by commas. The default is reevibes.com and this computer |
| `TURNSTILE_SECRET` | Optional. Turns on the captcha for the forms that send a code. Publish the website with `VITE_TURNSTILE_SITE_KEY` first |

## Security

**Database user.** The server should not sign in as `postgres`, which can delete everything. The migration
`20261228120000_security_hardening.sql` creates `reevibes_server`, which can only read and write the shop's rows.
Give it a long random password in the Supabase SQL editor, then set `DB_USERNAME` and `DB_PASSWORD` in Render:

```sql
alter role reevibes_server login password 'a-long-random-password';
```

Every migration that adds a table must also add a `server_all` rule for this user, as that file does.

**Admin log.** Sign-ins and changes by admins are kept for a year. Read them in the Supabase SQL editor:

```sql
select created_at, admin_email, action, target, status, address from private.admin_log order by id desc limit 100;
```

**Keep-awake job.** The scheduled job must call `/health`. That address has no request limit.
