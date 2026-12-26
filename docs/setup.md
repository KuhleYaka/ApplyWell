# Set up ApplyWell for one person

You host the app. The user opens a link and signs in with Google. You never need their password.

## Your part

Turn on 2-Step Verification for your Google account first. Whoever controls that account controls the app.

1. Copy `app/Profile.example.gs` to `app/Profile.gs` and `app/Jobs.example.gs` to `app/Jobs.gs`. Fill in the person's details and first jobs.
2. Open script.google.com and choose **New project**. In Project Settings, tick **Show "appsscript.json" manifest file in editor**.
3. Copy in `appsscript.json`, `Code.gs`, `Profile.gs`, `Jobs.gs` and `App.html`. In the editor, name them `Code`, `Profile`, `Jobs` (script files) and `App` (HTML file).
4. Choose **Deploy > New deployment > Web app**. Set **Execute as** to *User accessing the web app* and **Who has access** to *Anyone with a Google account*. Only the two addresses in the profile can use it.
5. Open the `/exec` address with the account in `testerEmail`. You get test mode: every application comes to you and never to an employer. Add a test PDF, send one, turn on automatic applying, and check your inbox. Check again the next morning.

## The user's part

They open the link in Chrome or Safari, sign in, allow access and add their documents. Google warns that the app is not verified. They choose **Advanced** and continue. Tell them first that the app can read their email and send email as them, that it sees only the Drive files it made, and that they can remove it at myaccount.google.com/connections.

## Limits

- Google allows 100 new users in total for an unverified app.
- The app cannot fill in employers' own websites.

## Changing the code

Choose **Deploy > Manage deployments > Edit > New version**. The address stays the same.
