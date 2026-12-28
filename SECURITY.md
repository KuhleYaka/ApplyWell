# Security

## Web version

- Details, documents and letters stay in the browser on the user's phone. There is no server and no login.
- The page's security policy makes the browser refuse to send data to any other address. It loads no outside code or fonts.
- Anyone who can unlock the phone can open it. Users should set a passcode.
- Whoever controls the GitHub account can change the page. Use two-factor authentication.

# Gmail version

## What the app can reach

| Access | Why | What it cannot do |
| --- | --- | --- |
| Send email as the user | Applications and notices | |
| Read email | Job alerts and replies to applications | Change or delete email |
| Only the Drive files it made | The user's documents | See any other file |
| Two web addresses, fixed in `appsscript.json` | The job page, and the user's own documents | Send data anywhere else |

## Rules in the code

- Only the two Google accounts in the profile can use a deployment. Every function the page can call checks this.
- It stores the list and letters in the user's own private script storage, and documents in the user's Drive.
- By default it never emails, by itself, an address found in an email or on a website. If the profile sets `sendFound`, it may email a company address given in a job advert, but not a free mail address, and not where the advert asks for something extra.
- Automatic mode never sends documents listed in `askFirst`, such as an ID.
- It reads a job alert only if Google confirmed the sender, and takes only `https` links from it.
- The page shows outside text as text, never as code.
- Logs hold no names, addresses or message text.
- The user can delete everything under **My files > Delete my data**.

`test/server.test.js` tests these rules.

## What the code cannot protect against

- **The developer's Google account.** Whoever controls it can change what the app does in the user's account. Use 2-Step Verification and do not share the script project.
- **The user's Google account.** They should use 2-Step Verification too.
- **An employer's mailbox.** Once an application is sent, the employer holds it.

## Report a problem

Tell the repository owner privately. Do not open an issue that contains personal details.
