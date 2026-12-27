# Obsession World

A single-page site made with plain HTML, CSS, JavaScript and Canvas. No build step, no backend.

## Files
| File | What it does |
|---|---|
| index.html | The page and all screens |
| style.css | Colours, fonts, layout, animations |
| app.js | Page switching, falling petals, shared helpers |
| portrait.js | 3D Symbol Portrait (white on black) and the symbol engine |
| eyes.js | Living Symbol Eyes (face detection, analysis, blink) |
| gif.js | GIF maker |
| flowers.js | The 26 flower drawings |
| bouquet.js | Bouquet, wrapper, ribbon, gift tag |
| rose.svg / profile.png | Logo, favicon, profile image |

Keep all files together in the same folder.

## Run on your computer
Unzip, open a terminal in the folder and run:

    python -m http.server 8000

(use `python3` on Mac/Linux), then visit http://localhost:8000.
Double-clicking index.html may also work, but a local server is more reliable.

## Host on GitHub Pages
1. Sign in at github.com and create a new **public** repository, e.g. `obsession-world`.
2. Click **uploading an existing file** (or Add file > Upload files).
3. Drag in all the files from the unzipped folder (the files themselves, not the folder), then **Commit changes**.
4. Open **Settings > Pages**.
5. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, and Save.
6. Wait a minute or two. Your site is at `https://YOUR-USERNAME.github.io/obsession-world/`.

## Internet and privacy
Photos are processed in the browser and are never uploaded. The browser does download:
- fonts from Google Fonts,
- the MediaPipe library (version 0.10.14) from jsDelivr,
- the Face Landmarker model (about 4 MB) from storage.googleapis.com, the first time you use Symbol Portrait or Living Symbol Eyes.

## Tips for the eyes feature
Use a sharp, well-lit, straight-on photo, cropped close to the face. Glasses and heavy shadows make the eyes harder to read.
If good photos are rejected as blurry, lower the number in `if (sharp < 6)` in eyes.js.

## Easy changes
- Colours: the variables at the top of style.css.
- Number of petals: `const want = ...` in app.js.
- Most flowers allowed in a bouquet: `MAX` in bouquet.js.
