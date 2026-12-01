# AceEdu-MVP local replacement instructions

This archive is a complete project snapshot, not a small overlay patch.

1. Stop the local development server.
2. Make a backup copy of your current `AceEdu-MVP-1` folder.
3. Extract the updated `AceEdu-MVP-main` folder.
4. Copy your existing `.env` file into the extracted project root. The `.env` file is intentionally not included in the archive because it contains private credentials.
5. Open a terminal in the extracted project folder and run:

```powershell
npm ci
npm run build
npm run test:server
```

6. Start the project with `npm run dev`.

Do not overwrite your `.env` with `.env.example`. Keep the real Supabase URL, server-side service-role key, session secret, and other local deployment settings private.

## Supabase migrations

The README lists the core AceEdu migrations shipped with this project in timestamp order. Compare that list with the migration history of your existing Supabase project before applying anything. Do not reapply migrations that have already run. The optional `20261021120000_eis_legacy_schema.sql` is for the standalone legacy EIS copy only.

## Notes

- The ZIP contains source files only; dependencies are restored by `npm ci`.
- This local replacement does not push to GitHub or deploy to a hosted service.
- Keep the previous project backup until the updated copy has been tested against your Supabase project.
