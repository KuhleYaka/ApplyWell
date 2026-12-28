# ApplyWell

ApplyWell helps people apply for jobs from their own email. There are two versions with the same screens.

| | Web version | Gmail version |
| --- | --- | --- |
| Works with | Any email: iCloud, Outlook, Gmail | Gmail only |
| Sending | Opens the phone's email app with everything attached. The user presses Send. | Sends by itself |
| New jobs | Added when the user opens it | Checked three times a day, with an email |
| Where details are kept | On the user's phone | In the user's Google account |
| Runs on | GitHub Pages | Google Apps Script |

## Gmail version

The user opens a link, signs in with Google, adds documents and answers two questions.

- It emails the applications it can send, and emails the user a copy of each one.
- When an employer uses its own website, it emails the user where to apply, with the cover letter attached.
- Three times a day, at about 7:00, 12:00 and 17:00, it looks for new posts, replies and returned emails.

It uses no AI service and no paid hosting. Letters come from templates in the person's profile.

**Status:** each deployment serves one person. It has been tested with stand-ins for Google's services.

## Web version

The workflow in `.github/workflows/site.yml` tests, builds and publishes it on every push, and rebuilds it with new jobs each morning.

To switch it on: **Settings > Pages > Source: GitHub Actions**, then **Actions > Website > Run workflow**. A private repository needs GitHub Pro for this. The published page is public, but it holds nobody's details.

## Files

| Path | What it is |
| --- | --- |
| `app/Code.gs` | Server code: setup, letters, sending, the daily checks |
| `app/App.html` | The screens |
| `app/Profile.example.gs` | Example of one person's details and letter wording |
| `app/Jobs.example.gs` | Example of the first list of jobs |
| `web/` | The web version: storage, letters, PDF, build and starting jobs |
| `test/` | Server, screen and web tests |
| `docs/setup.md` | How to put it online |
| `SECURITY.md` | What it can reach, and what protects the user |

## Test

    node test/server.test.js
    node web/build.mjs
    python3 test/screens.py && python3 test/web.py    # needs Playwright, and Chrome at /usr/bin/google-chrome

## Privacy

`app/Profile.gs` and `app/Jobs.gs` hold a real person's details. Git ignores them. Do not commit them, or anyone's ID, CV or academic record.
