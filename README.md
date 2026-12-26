# ApplyWell

ApplyWell applies for jobs from a person's own Gmail. They open a link, sign in with Google and answer two questions.

- It emails the applications it can send, and emails the user a copy of each one.
- When an employer uses its own website, it emails the user where to apply, with the cover letter attached.
- Each morning it looks for new posts, replies and returned emails.

It is a Google Apps Script web app. It uses no AI service and no paid hosting. Letters come from templates in the person's profile.

**Status:** each deployment serves one person. It has been tested with stand-ins for Google's services.

## Files

| Path | What it is |
| --- | --- |
| `app/Code.gs` | Server code: setup, letters, sending, the morning check |
| `app/App.html` | The screens |
| `app/Profile.example.gs` | Example of one person's details and letter wording |
| `app/Jobs.example.gs` | Example of the first list of jobs |
| `test/` | Server and screen tests |
| `docs/setup.md` | How to put it online |
| `SECURITY.md` | What it can reach, and what protects the user |

## Test

    node test/server.test.js
    python3 test/screens.py    # needs Playwright, and Chrome at /usr/bin/google-chrome

## Privacy

`app/Profile.gs` and `app/Jobs.gs` hold a real person's details. Git ignores them. Do not commit them, or anyone's ID, CV or academic record.
