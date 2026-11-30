# Reading Inbox demo video

The Remotion composition is 1920 × 1080 at 60 fps for 10,800 frames. It uses the project’s saved public-paper run, a captured local replay and the official Trap Pack traces. The English narration is synthesized locally and accompanies editable English captions.

## Preview and render

```sh
npm ci
npm run check
npm run studio
npm run render
```

Select **ReadingInbox** in Studio. It uses the bundled narration and evidence without contacting the paper or model APIs. To render with an installed Chrome, pass `--browser-executable` to the render command.

`npm run render:fast` renders every changing frame and reuses the matching Remotion image during still holds. It preserves the 60 fps timeline and caption changes. If you change the scene animations, update the motion ranges in [render-fast.mjs](scripts/render-fast.mjs) or use the full render command.

## Change the edit

| Source | Purpose |
| --- | --- |
| [timeline.json](src/timeline.json) | Shot times, preview frames and narration |
| [video.tsx](src/video.tsx) | Scene layout and frame-based animation |
| [style.css](src/style.css) | Typography, colors and drawings |
| [evidence.json](src/evidence.json) | Trace-backed evidence and captured offline replay |
| [STORYBOARD.md](STORYBOARD.md) | Shot-by-shot storyboard |

On Windows, run `./scripts/record-narration.ps1` in PowerShell after editing the narration. This uses the Microsoft Zira desktop voice and Python to build the WAV and captions. Run `node scripts/capture-evidence.mjs` to regenerate the evidence from the parent project and its traces. It uses the model call already recorded in the repository.

Run `npm run stills` to export the 11 keyframes. Set `REMOTION_BROWSER_EXECUTABLE` to use an installed browser with that command. With Pillow installed, run `python scripts/contact-sheet.py` to assemble the storyboard preview.
