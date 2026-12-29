# Meridian

Meridian reads aviation training certificate photos in the browser and creates an editable expiry table for 22 standard course categories. GitHub Pages hosts the public interface; Supabase provides email/password authentication and the private database.

## Connect a Supabase project

Use a dedicated Supabase project for Meridian. The signup trigger runs on that project's Auth table and will require Meridian's invite code for every new user created in the project.

1. Open the Supabase SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql).
2. Generate a long random invite code in the SQL Editor with `select encode(extensions.gen_random_bytes(32), 'hex') as team_invite_code;`. Keep the result private.
3. In the SQL Editor, set the stored hash by replacing the placeholder below with that code. Do not put the real code in this repository:

   ```sql
   update private.meridian_signup_settings
   set invite_code_sha256 = encode(extensions.digest('PASTE_PRIVATE_INVITE_CODE_HERE', 'sha256'), 'hex')
   where singleton = true;
   ```

4. In Supabase Authentication settings, enable email/password sign-up and configure the confirmation email. The signup form asks for the invite code; the database checks it, removes it from user metadata, and rejects a fifth account. Pending email confirmations count toward the four seats.
5. Add the eventual GitHub Pages address to Supabase Authentication URL Configuration as a Site URL or redirect URL. The address is `https://<github-owner>.github.io/<repository-name>/` for a project site.
6. `config.js` contains the project's URL and publishable key. The publishable key is designed for browser use and is public; never put a `service_role` or secret key in the website.

## Publish with GitHub Pages

Create a GitHub repository for these files and push the `main` branch. Enable Pages at **Settings → Pages → Build and deployment → GitHub Actions**. The included workflow copies the static site, including `config.js`, into the Pages artifact after each push to `main`.

The repository must be public if you want a public GitHub Pages site on a GitHub plan that restricts Pages visibility. GitHub Pages publishes the site source as a public website; `config.js` contains only the public project URL and publishable key. The repository contains no invite code or private table data.

## Run the site locally

Configure Supabase first, then use a local static server from the repository folder, for example `py -m http.server 8000`, and open `http://localhost:8000`. Add the local address to Supabase Authentication URL Configuration if email confirmation is enabled. Opening `index.html` directly as a file can prevent browser modules and Supabase requests from working.

## Security and record handling

- Supabase Auth manages password storage and sessions. The database serializes signup checks, validates the private invite-code hash, and enforces the four-account cap.
- Row Level Security is enabled on `training_records`. Every read, edit, and delete is limited to the signed-in user's own rows. Anonymous users have no table privileges.
- Photos are processed on the member's device. Only the extracted 22-course table, warning text, and photo filenames are saved in Supabase. Photo bytes are not sent to Supabase.
- The pinned OCR engine and Supabase browser client load from public CDNs. The image itself stays in the browser, but first use requires an internet connection to download the OCR code and language data.
- Fuzzy course matching handles common abbreviations, spelling variations, and OCR mistakes. Uncertain matches, missing dates, ambiguous numeric dates, and conflicting expiry dates are flagged for review. Verify every extracted date against its original certificate.
- “Export Excel” downloads a UTF-8 CSV file that opens in Microsoft Excel.

