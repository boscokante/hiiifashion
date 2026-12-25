# HiiiFashion

Pick a complete outfit from clothes you already own. Free and open source, made in Oakland.

- Swipe through your looks, with the least recently worn first.
- Swap one piece without changing the original look.
- Mark a piece as in the wash and looks that need it step aside.
- Log what you wore and whether you'd wear it again.

It runs in the browser on iPhone and Android and can be added to the home screen. Your closet and photos stay on your device: there is no account, server or tracking. Save a closet file from **Backup** now and then, because clearing your browser data clears your closet too.

## Run it

There is nothing to install or build.

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory web
```

Then open http://127.0.0.1:8765. To host your own copy, put the `web` folder on any static host with HTTPS.

## Code

| Path | What it does |
| --- | --- |
| `web/closet.js` | Rules for choosing looks and swaps, and checks on closet files |
| `web/storage.js` | Saves to IndexedDB on the device |
| `web/app.js` | Screens and taps |
| `web/sw.js` | Makes the app work offline |
| `ios/` | Early native iPhone version (needs Xcode and XcodeGen) |
| `tools/cutout.swift` | Mac script that puts clothes photos on a white background |

Run the tests with `node --test web/test/closet.test.mjs`.

## Contributing

Issues and pull requests are welcome. Never commit personal photos or closet files. `private/` and `*.hiiifashion.json` are ignored for that reason.

MIT license.
