# HiiiFashion

Pick a complete outfit from clothes you already own. Free and open source, made in Oakland.

- Swipe through your looks full screen. Swipe down on a photo to see its pieces laid out, or open a look to swap any of them.
- Add clothes from photos. Backgrounds come off on your phone, for free.
- Mark a piece as in the wash and looks that need it step aside.
- Arrange a look's pieces as a collage. Move, resize, turn and layer them, and add a photo of you.
- Plan looks on a calendar, group them into trips and collections, and log what you wore.
- For a trip, see if your clothes should fit your bag and what you could leave home.
- See cost per wear, what you wear most and what you haven't touched lately. Save it all as a spreadsheet.
- Ask Claude for an outfit, or tell it what to add or change. Every change has an Undo.

It runs in the browser on iPhone and Android and can be added to the home screen. There is no account, ads or tracking.

## Your data

Your closet and photos stay on your device unless you turn on one of these:

- **Chat** uses your own [Claude API key](https://platform.claude.com/keys/api-keys), kept only on your device. Your closet list, messages and the photos Claude needs go to Anthropic. If Claude Opus 5.6 declines a request, another Claude model may answer.
- **Sync** keeps your closet in a private GitHub repository you own, using a token you make for that one repository. The app refuses to sync to a public one.

Save a closet file from **Settings** now and then, because clearing your browser data clears your closet too.

## Run it

There is nothing to install or build.

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory web
```

Then open http://127.0.0.1:8765. To host your own copy, put the `web` folder on any static host with HTTPS.

## Code

| Path | What it does |
| --- | --- |
| `web/closet.js` | Rules for looks, swaps and stats, checks on outside data, and merging |
| `web/commands.js` | Every change the AI can make, shared by the chat and the command line |
| `web/app.js`, `add.js`, `plan.js`, `chat.js`, `settings.js` | Screens. `ui.js` has what they share |
| `web/board.js` | The collage editor and the cutouts it uses |
| `web/ai.js` | Talks to Claude |
| `web/cutout-worker.js`, `mask.js` | Background removal on the device |
| `web/storage.js`, `sync.js`, `sw.js` | Saving, syncing and working offline |
| `web/vendor/`, `web/models/` | [Third-party files](web/vendor/README.md) and their licenses |
| `tools/closet.mjs` | Changes a synced closet from the command line |
| `ios/` | Early native iPhone version (needs Xcode and XcodeGen). It doesn't have the newer features |

Run the tests with `node --test web/test/*.test.mjs`.

## Change your closet with a coding agent

Turn on sync, clone your private closet repository, and let Claude Code or another agent use the same commands as the chat:

```bash
node tools/closet.mjs ../my-closet save_piece '{"name":"Palm shirt","category":"tops","photo":1}' --photo ~/Desktop/shirt.jpg
```

Run `node tools/closet.mjs help` for the full list. Commit and push the closet folder, and the app picks up the change the next time you open it. Adding photos this way needs a Mac.

## Contributing

Issues and pull requests are welcome. Never commit personal photos or closet files. `private/` and `*.hiiifashion.json` are ignored for that reason.

MIT license.
