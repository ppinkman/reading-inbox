import {mkdir} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';

const {shots, fps} = JSON.parse(readFileSync('src/timeline.json', 'utf8'));
const requested = new Set(process.argv.slice(2));
for (const id of requested) {
  if (!shots.some((shot) => shot.id === id)) throw new Error(`Unknown shot ${id}`);
}
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || undefined;
const browser = await openBrowser('chrome', {browserExecutable, logLevel: 'error'});
try {
  const serveUrl = await bundle({entryPoint: resolve('src/index.tsx'), onProgress: () => {}});
  const inputProps = {captions: true, narration: false};
  const composition = await selectComposition({
    serveUrl, id: 'ReadingInbox', inputProps, puppeteerInstance: browser, logLevel: 'error',
  });
  await mkdir('out/keyframes', {recursive: true});
  for (const [index, shot] of shots.entries()) {
    if (requested.size && !requested.has(shot.id)) continue;
    const output = resolve('out/keyframes', `${String(index + 1).padStart(2, '0')}-${shot.id}.png`);
    await renderStill({
      composition, serveUrl, output, inputProps, frame: shot.key * fps,
      imageFormat: 'png', puppeteerInstance: browser, logLevel: 'error',
    });
    console.log(output);
  }
} finally {
  await browser.close({silent: true});
}
