import {spawn, spawnSync} from 'node:child_process';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderFrames, selectComposition} from '@remotion/renderer';

const require = createRequire(import.meta.url);
const readJson = async (name) => JSON.parse(await readFile(name, 'utf8'));
const timeline = await readJson('src/timeline.json');
const captions = await readJson('src/captions.json');
const fps = timeline.fps;
const total = timeline.duration * fps;

// Ranges are local to each shot. Outside these ranges all visual attributes
// are constant until a shot or caption boundary. Keep every changing frame.
const motion = {
  opening: [[0, 1.42]],
  question: [[0, 1.50]],
  source: [[0, 1.27]],
  run: [[0, 1.04], [1.96, 6.70]],
  screen: [[0, 1.55]],
  evidence: [[0, .89], [2.27, 2.89], [12.17, 12.79]],
  reproduce: [[0, 1.69]],
  dedup: [[0, 1.95], [5.37, 5.99]],
  trap: [[0, .91], [3.97, 4.59], [9.57, 10.19]],
  replay: [[0, 1.78]],
  close: [[0, 1.04]],
};

const retained = new Set([0]);
for (const shot of timeline.shots) {
  if (!motion[shot.id]) throw new Error(`Missing motion ranges for ${shot.id}`);
  for (const [from, to] of motion[shot.id]) {
    const first = Math.floor((shot.start + from) * fps);
    const last = Math.ceil((shot.start + to) * fps);
    for (let frame = first; frame <= last; frame++) retained.add(frame);
  }
}
for (const {from, to} of captions) {
  retained.add(from);
  if (to < total) retained.add(to);
}
const frames = [...retained].filter((frame) => frame >= 0 && frame < total).sort((a, b) => a - b);
const reuse = process.env.READING_INBOX_RENDER_CACHE;
if (reuse && !/^sparse-\d+$/.test(reuse)) throw new Error('Expected the name of a local sparse render cache');
const cache = resolve('.cache', reuse || `sparse-${Date.now()}`);
await mkdir(cache, {recursive: true});
await mkdir('out', {recursive: true});
const frameName = (frame) => `frame-${String(frame).padStart(5, '0')}.jpg`;

if (!reuse) {
  const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || undefined;
  const browser = await openBrowser('chrome', {browserExecutable, logLevel: 'error'});
  try {
    const serveUrl = await bundle({entryPoint: resolve('src/index.tsx'), onProgress: () => {}});
    const inputProps = {captions: true, narration: false};
    const composition = await selectComposition({
      serveUrl, id: 'ReadingInbox', inputProps, puppeteerInstance: browser, logLevel: 'error',
    });
    if (composition.durationInFrames !== total || composition.fps !== fps) {
      throw new Error('Composition timing differs from the storyboard');
    }
    console.log(`Rendering ${frames.length} changing frames and key holds for ${total} output frames…`);
    await renderFrames({
      composition, serveUrl, frames, inputProps, outputDir: null, muted: true,
      imageFormat: 'jpeg', jpegQuality: 95, puppeteerInstance: browser, concurrency: 8,
      logLevel: 'error', onStart: () => {},
      onFrameBuffer: (buffer, frame) => writeFile(join(cache, frameName(frame)), buffer),
      onFrameUpdate: (count) => {
        if (count % 100 === 0 || count === frames.length) console.log(`Remotion ${count}/${frames.length}`);
      },
    });
  } finally {
    await browser.close({silent: true});
  }
}

const secondsAt = (frame) => Math.round(frame / fps * 1_000_000);
const formatDuration = (current, next) => ((secondsAt(next) - secondsAt(current)) / 1_000_000).toFixed(6);
const concat = ['ffconcat version 1.0'];
for (const [i, frame] of frames.entries()) {
  concat.push(`file '${frameName(frame)}'`, `option framerate ${fps}`,
    `duration ${formatDuration(frame, frames[i + 1] ?? total)}`);
}
// Give the fps filter a boundary after the very last output frame.
concat.push(`file '${frameName(frames.at(-1))}'`, `option framerate ${fps}`);
const concatFile = join(cache, 'frames.ffconcat');
await writeFile(concatFile, concat.join('\n') + '\n');

const binaryDir = process.platform === 'win32' ? require('@remotion/compositor-win32-x64-msvc').dir : '';
const ffmpeg = process.env.FFMPEG_PATH || (binaryDir ? join(binaryDir, 'ffmpeg.exe') : 'ffmpeg');
const ffprobe = process.env.FFPROBE_PATH || (binaryDir ? join(binaryDir, 'ffprobe.exe') : 'ffprobe');
const probe = spawnSync(ffprobe, [
  '-v', 'error', '-f', 'concat', '-safe', '0', '-show_entries', 'packet=pts', '-of', 'csv=p=0', concatFile,
], {encoding: 'utf8'});
if (probe.error) throw probe.error;
const observed = probe.stdout.trim().split(/\r?\n/).map(Number);
const expected = [...frames, total];
if (probe.status !== 0 || observed.length !== expected.length || expected.some((frame, i) => observed[i] !== frame)) {
  throw new Error('Sparse frames did not preserve the original timeline.');
}

const picture = join(cache, 'picture.mp4');
const intermediate = join(cache, 'video.mp4');
const output = resolve('out/reading-inbox-agentware-2026.mp4');
const runFfmpeg = (args) => new Promise((resolveProcess, reject) => {
  const child = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'warning', '-nostats', '-y', ...args], {stdio: 'inherit'});
  child.once('error', reject);
  child.once('exit', (code) => code === 0 ? resolveProcess() : reject(new Error(`FFmpeg exited with ${code}`)));
});

console.log(`Encoding ${total} frames at ${fps} fps…`);
await runFfmpeg([
  '-f', 'concat', '-safe', '0', '-i', concatFile, '-r', String(fps), '-fps_mode', 'cfr',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
  '-video_track_timescale', '60000', '-frames:v', String(total), picture,
]);
await runFfmpeg([
  '-i', picture, '-i', resolve('public/narration.wav'), '-c:v', 'copy',
  '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', intermediate,
]);
await rename(intermediate, output);
console.log(output);
