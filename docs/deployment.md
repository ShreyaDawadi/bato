# Putting Bato online

| Part | Service | Cost (December 2026) |
|---|---|---|
| Website | Vercel Hobby (only for non-commercial use) | free |
| API | Render, Singapore | $7 a month, or free with a one-minute wake-up |
| Database | Neon Free, Singapore | free up to 1 GB |
| Emails | Resend Free | free up to 100 a day |
| Web address | any registrar | about $11 a year |

The AI service stays offline for now. `/status` then shows "degraded", and "Ask Bato" on the
homepage says that it is taking a break; the search with two stops works without it.

Do the steps in this order. Keep every password and address in a password manager,
never in this repository: it is public.

## 1. Web address and emails

1. Buy a domain, here called `bato.example`.
2. In Resend, add the domain, enter the DNS records it shows at your registrar, and
   wait until it says "Verified". Create an API key that may only send.

## 2. Database

1. In Neon, create a project: **PostgreSQL 16**, region **Singapore**.
2. Copy the **direct** connection string (turn "Connection pooling" off).
3. Fill it from your computer, with the string between single quotes:

   ```bash
   npm run db:backup
   RESTORE_URL='postgresql://...' npm run db:restore -- ~/bato-backups/<the new file>
   ```

   This copies your corrected stops and routes, and the accounts on your computer.
4. In Neon's SQL editor, remove the invented data and any test accounts:

   ```sql
   DELETE FROM routes WHERE verification_status = 'demo';
   DELETE FROM stops WHERE verification_status = 'demo';
   SELECT id, email, role FROM users;
   ```

## 3. API

1. Make the secret that the website and the API share: `openssl rand -hex 32`
2. In Render, choose **New → Blueprint** and this repository. `render.yaml` has the
   settings; Render asks for the rest:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon's direct connection string |
   | `APP_URL`, `CORS_ORIGINS` | `https://bato.example`, without a slash at the end |
   | `SMTP_URL` | `smtps://resend:<API key>@smtp.resend.com:2465` |
   | `EMAIL_FROM` | `Bato <no-reply@bato.example>` |
   | `PROXY_SECRET` | the secret from step 1 |

   Port 2465 also works on Render's free plan, which blocks 465 and 587.
3. Open `https://<name>.onrender.com/api/v1/health`. The database must be `ok`;
   `degraded` is right, because the AI service is offline.

## 4. Website

1. In Vercel, import this repository with **Root Directory** `frontend`.
2. Set these for Production before the first deployment:

   | Name | Value |
   |---|---|
   | `BACKEND_INTERNAL_URL` | `https://<name>.onrender.com`, without a slash at the end |
   | `PROXY_SECRET` | the same secret as on Render |

   `BACKEND_INTERNAL_URL` is built in: after changing it, deploy again.
3. Set the function region to **Singapore** in the project's settings.
4. Add the domain and enter the DNS records Vercel shows.

## 5. Check

- [ ] A search between two stops finds a journey.
- [ ] Signing up works, and the email arrives with a link to your domain.
- [ ] `/admin` works for your account and not for another one.
- [ ] Type a wrong password 11 times: "Too many attempts". From another connection, such
      as a phone without Wi-Fi, the same account still gets "wrong password". If not, the
      secrets differ or the visitor's address does not arrive; Render's log may say so.
- [ ] A shared link shows the preview picture.

## Afterwards

- **Updates:** a change on `main` goes online by itself, the API after GitHub's tests
  pass. New migrations run when the API starts, so make a backup before adding one.
- **Backups:** Neon's free plan only goes back 6 hours. Run this every week, and before
  every migration:

  ```bash
  BACKUP_URL='postgresql://...' npm run db:backup
  ```

  The files are in `~/bato-backups` and contain email addresses, so keep them private.
  To use one, restore it into a new, empty Neon project and change `DATABASE_URL`.
- **Free hours:** Neon's free database has 100 compute hours a month and sleeps after
  5 quiet minutes. Do not let a monitoring service open `/api/v1/health` or a search all
  day; use `/api/v1/health/live`.
