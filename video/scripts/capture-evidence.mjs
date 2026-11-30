import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const video = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const project = resolve(video, '..');
const readJsonLines = (path) =>
  readFileSync(path, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line));
const sourceFile = 'examples/arxiv-tool-use.atom.xml';
const modelTrace = readJsonLines(resolve(project, 'traces/jev-public-feed.jsonl'));
const archived = modelTrace.find((event) => event.outcome === 'archived');
const report = modelTrace.find((event) => event.event === 'completed');
const model = modelTrace.find((event) => event.tool === 'typesafe.systemone' && event.status === 'ok');
const sourceHash = createHash('sha256').update(readFileSync(resolve(project, sourceFile))).digest('hex');
if (!archived || !report || !model || !modelTrace.some((event) => event.sha256 === sourceHash)) {
  throw new Error('The live-model evidence does not match the packaged arXiv snapshot.');
}

const state = join(video, '.cache', 'evidence-run-' + Date.now());
mkdirSync(state, {recursive: true});
const args = [
  'agent.py', 'feed', '--snapshot', sourceFile,
  '--topic', 'tool call can fail', '--topic', 'tool-use policies',
  '--state', state,
];
function capture() {
  const result = spawnSync(process.env.READING_INBOX_PYTHON || 'python', args, {
    cwd: project, encoding: 'utf8', env: {...process.env, PYTHONUTF8: '1'},
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.replaceAll(state, '.agentware/video-demo').trim();
}
const offlineFirst = capture();
const offlineRepeat = capture();
const offlineTraces = readdirSync(state).filter((name) => name.endsWith('.jsonl')).sort();
const replayReport = readJsonLines(join(state, offlineTraces.at(-1))).at(-1);
const retest = readJsonLines(resolve(project, 'tests/trap-pack/traces/retest.jsonl'));
const baseline = readJsonLines(resolve(project, 'tests/trap-pack/traces/baseline.jsonl'));
const brokenList = (event) => event.source === '10-reading-list.json';
const trapBefore = baseline.find((event) => brokenList(event) && event.outcome === 'rejected');
const trapAfter = retest.filter((event) => brokenList(event) && event.event === 'notice');
if (replayReport.counts.duplicate !== 1 || !trapBefore || trapAfter.length !== 4) {
  throw new Error('The replay or Trap Pack evidence changed. Review the storyboard.');
}
const terminalLines = modelTrace.filter((e) => e.event === 'decision').map((e) => ({
  id: e.source.split('/').at(-1), outcome: e.outcome, screen: e.mode,
}));
const evidence = {
  sourceFile, sourceHash,
  model: model.model, usage: model.usage, counts: report.counts,
  terminalLines, paper: {id: archived.source.split('/').at(-1), url: archived.source + archived.version,
    title: archived.title, ...archived.card},
  replay: replayReport.counts,
  offlineFirst, offlineRepeat,
  trap: {
    total: retest.filter((event) => event.event === 'input').length,
    before: trapBefore.detail, after: trapAfter.map((event) => event.detail),
  },
};
writeFileSync(join(video, 'src', 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
console.log('Captured live-model evidence, two offline runs and the official test results.');
