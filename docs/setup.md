# Set up ApplyWell for one person

You host the app. The user opens a link and signs in with Google. You never need their password.

## Your part

1. Copy `app/Profile.example.gs` to `app/Profile.gs` and `app/Jobs.example.gs` to `app/Jobs.gs`. Fill in the person's details and first jobs.
2. Put their documents in a Google Drive folder. Name each file `<name> - <label>.pdf`, with the labels from `docs` in the profile. Share the folder with their Gmail address only, as Viewer. Paste the folder's ID into `docsFolderId`.
3. Open script.google.com and choose **New project**. In Project Settings, tick **Show "appsscript.json" manifest file in editor**.
4. Copy in `appsscript.json`, `Code.gs`, `Profile.gs`, `Jobs.gs` and `App.html`. In the editor, name them `Code`, `Profile`, `Jobs` (script files) and `App` (HTML file).
5. Choose **Deploy > New deployment > Web app**. Set **Execute as** to *User accessing the web app* and **Who has access** to *Anyone with a Google account*. Only the two addresses in the profile can use it.
6. Open the `/exec` address with the account in `testerEmail`. You get test mode: every application comes to you and never to an employer. Send one, turn on automatic applying, and check your inbox. Check again the next morning.

## The user's part

They open the link in Chrome or Safari, sign in and allow access. Google warns that the app is not verified. They choose **Advanced** and continue. Tell them first that the app can read and send email in their Gmail and open their Drive, and that they can remove it at myaccount.google.com/connections.

## Limits

- Google allows 100 new users in total for an unverified app.
- The app cannot fill in employers' own websites.

## Changing the code

Choose **Deploy > Manage deployments > Edit > New version**. The address stays the same.
