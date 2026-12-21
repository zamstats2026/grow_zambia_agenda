# Grow Zambia Agenda — your own updating platform

This is the complete website source, including its original data and map boundaries. You own the hosting account, administrator password and database. No connection to ChatGPT or the previous hosted dashboard is required.

## 1. Try it on your Windows computer first

1. Install Node.js 22.13 or later from https://nodejs.org/ (use a supported LTS version).
2. Extract the ZIP to a normal folder, e.g. Documents/Grow_Zambia.
3. Double-click START_WINDOWS.bat. On the first run it opens the .env settings in Notepad. Set ADMIN_PASSWORD to a new private password of at least 12 characters. Keep or change ADMIN_EMAIL (pre-filled with zamstats26@gmail.com). Save and close Notepad.
4. Run START_WINDOWS.bat again. Leave the command window open.
5. Open http://127.0.0.1:3000/ for the viewer.
6. Open http://127.0.0.1:3000/admin for the updating officer. Sign in using the email and password you set.
7. Stop the server with Ctrl+C in its command window. The records remain in data/grow-zambia.sqlite3. The local URL works only on the running computer.

Mac/Linux: copy .env.example to .env, edit it privately, then run npm start in the project directory.

## 2. Publish it on your own internet hosting account

Recommended example: GitHub + Render. A Node server with a persistent writable disk is required; a static-only website host cannot run the updating platform. You decide whether to pay for hosting. This package does not create or purchase hosting.

### A. Upload source to GitHub

1. Sign in at https://github.com. Choose New repository.
2. Name it grow-zambia-agenda; choose Private.
3. Create the repository. On its page choose Add file > Upload files. For an empty repository, choose the link to upload an existing file.
4. Upload the extracted project's contents (not the ZIP), including the public folder, server.mjs, package.json, package-lock.json, README.md and .env.example. Keep the public folder structure. Include .gitignore. Do NOT upload the private .env file or data/ folder. GitHub Desktop is an alternative if the browser upload does not preserve folders.
5. Commit the files. The repository contains the software, not the live database.

### B. Connect the repository to Render

1. Sign in at https://dashboard.render.com. Choose New > Web Service, connect GitHub and select grow-zambia-agenda.
2. Choose Node as runtime. Use a supported Node.js version 22.13 or later, preferably 24 LTS (set NODE_VERSION=24 if needed).
3. Build command: npm ci
4. Start command: npm start
5. Choose a service plan that supports a persistent disk. Review costs before creating the service.
6. Under the service's Environment settings add the following variables (never commit the password to GitHub):

| Variable | Value |
|---|---|
| ADMIN_EMAIL | Your chosen admin email, e.g. zamstats26@gmail.com |
| ADMIN_PASSWORD | Your own private password (12+ characters) |
| GROW_HOST | 0.0.0.0 |
| GROW_SECURE_COOKIE | 1 |
| GROW_DB | /var/data/grow-zambia.sqlite3 |
| PUBLIC_ORIGIN | The exact HTTPS address Render assigns, e.g. https://YOUR-SERVICE.onrender.com (no /admin or trailing slash) |

Render sets PORT automatically. If the exact public URL is not available until creation, set PUBLIC_ORIGIN initially to the expected HTTPS service address, then correct it to the actual assigned URL and redeploy before signing in.

7. Attach a persistent disk with mount path /var/data. On Render a persistent disk requires a paid service. This is essential: normal temporary storage can lose updates during a restart/redeploy.
8. Deploy. Wait for a successful deployment and the service URL. Open the public URL and the same URL with /admin appended. If you cannot sign in, verify PUBLIC_ORIGIN exactly matches your public address and cookies are enabled.

Official documentation:
- https://render.com/docs/git-provider
- https://render.com/docs/configure-environment-variables
- https://render.com/docs/disks

### C. Share with colleagues

Open /admin and copy the Dashboard sharing link. Share only the public URL ending in /. Users can view without a password; they cannot publish. Keep administrator credentials private. Any published information is accessible to users of the public link, so publish only data authorised for public release.

## 3. Update data (each reporting period)

1. Sign in at /admin.
2. Select the indicator and fill all reporting details. Set the date consistently, e.g. last day of the reported month. Use the same reporting basis when comparing across time.
3. For maize, soya beans and wheat, click Download full district template. Enter values in Excel. These templates contain every district and the crop's available measures; enter verified values only. For sugar, beef exports, electricity, tourism and copper download the national trend template. These indicators do not have geographic maps. Beef trader rows can be added using level=trader (trader name in district column).
4. Save as CSV UTF-8. Use a comma-separated file; do not add titles above the header or thousands separators in numeric cells. Blank = missing; zero = confirmed zero.
5. Upload the CSV or paste the data into the box. Click Validate & preview. For crops, review the count of provinces and districts and check the national total/reconciliation warnings.
6. Click Publish validated release. The new figures will appear to users within 15 seconds when viewing the latest reporting release.
7. Add another period by repeating these steps. The graph uses comparable periods. On a non-crop indicator, choose the matching reporting basis in the viewer; e.g. Month for monthly observations. Copper and beef have the original supplied monthly series as well.
8. For corrections, load the original or a previous database release, keep the reporting date and basis, correct and republish. Newest version wins for a matching period, and older versions remain in the release list.

Each release contains all data for one indicator and one reporting period. It does NOT silently combine old and new geographic data. Include the full set of figures available for the period, including unchanged figures if making a correction. Where a district is not reported it is shown as unavailable. Reported national/provincial totals take precedence; incomplete computed sums are clearly marked. Only crop indicators use geographical data.

## 4. Back up and maintain

- The live database is SQLite. Back it up regularly using an SQLite online backup tool, or stop the server before copying the entire database directory; retain backups privately. Copying a live .sqlite3 file alone may miss writes in the WAL file. On Render also review its disk snapshot and backup arrangements. Never store the DB in the GitHub repository.
- Keep the hosting service on one instance with its persistent disk; this SQLite deployment is not designed for multiple server replicas.
- To change the administrator password, change the private environment variable and restart/redeploy; old login sessions stop working.
- Your previous starting figures are included unchanged from the existing dashboard, except that selected-operation/factory-only sugar and copper figures are not shown as national trends. Sugar has no national value in the original dataset; electricity and tourism each start with one national observation. Upload additional verified historic data if needed.
- Test the app locally before sharing. Run npm test for automated server/database tests. No actual test data are included in the delivered package.

## Project files

server.mjs — web server, login and database API
public/viewer.html, viewer.js — public dashboard
public/admin.html, admin.js — updating officer interface
public/common.js — validation, calculations and measures
public/baseline.json — original figures, boundaries and monthly history
public/guide.html — user guide shown in dashboard
public/ui.css — website design
test.mjs — automatic server tests
.env.example — administrator settings template (no real password)
START_WINDOWS.bat — Windows local startup
