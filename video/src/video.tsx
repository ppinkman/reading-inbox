import type {ComponentType, ReactNode} from 'react';
import {
  AbsoluteFill, Easing, Html5Audio, interpolate, Sequence, staticFile, useCurrentFrame,
} from 'remotion';
import timeline from './timeline.json';
import evidence from './evidence.json';
import captions from './captions.json';
import './style.css';

const frameAt = (seconds: number) => Math.round(seconds * timeline.fps);
const ease = Easing.out(Easing.cubic);
const motion = (frame: number, after = 0, duration = 0.55) =>
  interpolate(frame, [frameAt(after), frameAt(after + duration)], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease,
  });

function Reveal({children, after = 0, className = ''}: {
  children: ReactNode; after?: number; className?: string;
}) {
  const progress = motion(useCurrentFrame(), after);
  return <div className={className} style={{opacity: progress, transform: `translateY(${18 * (1 - progress)}px)`}}>
    {children}
  </div>;
}

function Glyph({small = false}: {small?: boolean}) {
  return <span className={`glyph ${small ? 'glyph-small' : ''}`} aria-hidden>
    <i /><i /><i /><b />
  </span>;
}

function SectionTitle({label, children, subtitle}: {label: string; children: ReactNode; subtitle?: string}) {
  return <Reveal className="section-title">
    <div className="label">{label}</div>
    <h2>{children}</h2>
    {subtitle ? <p>{subtitle}</p> : null}
  </Reveal>;
}

function Opening() {
  return <div className="hero">
    <div className="hero-copy">
      <Reveal className="label">Agentware 2026 · Research & Study</Reveal>
      <Reveal after={0.18}><h1>Reading<br /><em>Inbox</em></h1></Reveal>
      <Reveal after={0.4}><p>Find experiments worth reproducing.</p></Reveal>
    </div>
    <div className="hero-graphic">
      <div className="hero-grid" />
      <Reveal after={0.4} className="hero-papers">
        {[0, 1, 2, 3, 4].map((paper) => <div key={paper} className="paper-slip" style={{left: 35 + paper * 28, top: 70 + paper * 37}}>
          <div /><div /><div />
        </div>)}
      </Reveal>
      <Reveal after={0.83} className="hero-result">
        <div className="label">Saved to reading brief</div>
        <strong>CAPE</strong>
        <p>Tool-use policies</p>
        <span className="hero-result-line" />
        <span className="mono">arXiv:{evidence.paper.id}v1</span>
      </Reveal>
      <div className="hero-diagram-label mono">ABSTRACTS <span>→</span> EVIDENCE</div>
    </div>
  </div>;
}

function Question() {
  return <>
    <SectionTitle label="Research question">What did the experiment measure?</SectionTitle>
    <div className="question-layout">
      <Reveal after={0.35} className="question-card">
        <div className="label">Screening question</div>
        <div className="question-text">Which studies measured failures in tool calls?</div>
      </Reveal>
      <div className="workflow-summary">
        {[
          ['Find', 'Check new abstracts against the research question.'],
          ['Verify', 'Keep the paper’s reported evidence in view.'],
          ['Save', 'Build a reusable shortlist for the next experiment.'],
        ].map(([title, copy], index) => <Reveal key={title} after={0.63 + index * 0.14} className="workflow-row">
          <span className="dot" /><div><b>{title}</b><p>{copy}</p></div>
        </Reveal>)}
      </div>
    </div>
  </>;
}

function Source() {
  return <>
    <SectionTitle label="Input">Start with real arXiv abstracts.</SectionTitle>
    <div className="source-layout">
      <Reveal after={0.34} className="source-card">
        <div className="card-heading"><span className="label">Captured Atom snapshot</span><span className="status-pill">Public metadata</span></div>
        <div className="source-count">{evidence.terminalLines.length}<span>paper abstracts</span></div>
        <div className="file-path mono">{evidence.sourceFile}</div>
        <div className="source-footer mono">SHA-256 <span>{evidence.sourceHash.slice(0, 20)}…</span></div>
      </Reveal>
      <Reveal after={0.68} className="source-aside">
        <div className="label">How it starts</div>
        <div className="option"><b>Scheduled poll</b><p>Read a live arXiv category feed.</p></div>
        <div className="option"><b>Saved snapshot</b><p>Replay the same input for a reproducible demo.</p></div>
      </Reveal>
    </div>
  </>;
}

const rows = [
  {phase: 'input', value: evidence.sourceFile, note: '8 abstracts', positive: false},
  ...evidence.terminalLines.map((row) => ({
    phase: 'decision', value: `arXiv:${row.id}`,
    note: row.outcome === 'archived' ? 'ARCHIVED · JEV' : 'filtered',
    positive: row.outcome === 'archived',
  })),
  {phase: 'output', value: 'SQLite library + reading brief', note: 'saved', positive: true},
];

function Terminal({label, children}: {label: string; children: ReactNode}) {
  return <div className="terminal">
    <div className="terminal-top"><span className="terminal-lights"><i /><i /><i /></span><span>{label}</span></div>
    <div className="terminal-body">{children}</div>
  </div>;
}

function Run() {
  const frame = useCurrentFrame();
  const lastRow = Math.max(0, Math.min(rows.length, Math.floor((frame / timeline.fps - 2) / 0.48) + 1));
  const labels = ['Read snapshot', 'Screen abstracts', 'Write library', 'Save brief'];
  const current = lastRow < 2 ? 0 : lastRow < 8 ? 1 : lastRow < rows.length ? 2 : 3;
  return <>
    <SectionTitle label="Recorded run">One command, then the agent takes over.</SectionTitle>
    <div className="run-layout">
      <Reveal after={0.2}>
        <Terminal label="Audit log replay · original decision order">
          <div className="command mono"><span>$</span> python agent.py feed <i>--snapshot</i> … <i>--jev --model-limit</i> 1</div>
          <div className="log-list mono">
            {rows.map((row, index) => <div key={index} className={`log-row ${row.positive ? 'log-positive' : ''}`}
              style={{opacity: motion(frame, 2 + index * 0.48, 0.34)}}>
              <span>{row.phase}</span><b>{row.value}</b><span>{row.note}</span>
            </div>)}
          </div>
        </Terminal>
      </Reveal>
      <Reveal after={0.45} className="steps-panel">
        <div className="label">Execution</div>
        {labels.map((label, index) => <div className={`execution-step ${index <= current ? 'step-visible' : ''}`} key={label}>
          <span>{index <= current ? '✓' : '·'}</span>{label}
        </div>)}
        <div className="execution-note">No input required after launch.</div>
      </Reveal>
    </div>
  </>;
}

function Screen() {
  return <>
    <SectionTitle label="Decision">One candidate reached the model.</SectionTitle>
    <div className="screen-layout">
      <Reveal after={0.24} className="screen-stack">
        {evidence.terminalLines.map((row, index) => <Reveal key={row.id} after={0.25 + index * 0.10}
          className={`screen-bar ${row.outcome === 'archived' ? 'screen-keep' : ''}`}>
          <span className="mono">{row.id}</span>
          <span>{row.outcome === 'archived' ? 'Selected by Jev' : 'Filtered by keywords'}</span>
        </Reveal>)}
      </Reveal>
      <Reveal after={0.9} className="screen-result">
        <div className="label">Model assessment</div>
        <div className="screen-number">{evidence.counts.archived}</div>
        <div className="screen-title">paper archived</div>
        <div className="screen-details">
          <b className="mono">{evidence.model}</b>
          <p>Relevance and result tied to validated source sentences.</p>
        </div>
      </Reveal>
    </div>
  </>;
}

function Evidence() {
  return <>
    <SectionTitle label="Reading brief">A result you can trace to the paper.</SectionTitle>
    <Reveal after={0.3} className="evidence-card">
      <div className="card-heading"><span className="label">Source excerpt</span><span className="mono">arXiv:{evidence.paper.id}v1</span></div>
      <h3>{evidence.paper.title}</h3>
      <blockquote>“{evidence.paper.evidence}”</blockquote>
      <div className="stats">
        <Reveal after={2.3} className="stat"><strong>502<span> / </span>504</strong><p>Compilations at the reported optimum</p></Reveal>
        <Reveal after={12.2} className="stat"><strong>−22.0<span>%</span></strong><p>Compilation time vs. eager exact search</p></Reveal>
      </div>
    </Reveal>
  </>;
}

function Reproduce() {
  return <>
    <SectionTitle label="Reproduction check">What should the reader verify next?</SectionTitle>
    <div className="reproduce-layout">
      <Reveal after={0.23} className="why-panel">
        <div className="label">Why read it?</div>
        <p>{evidence.paper.relevance}</p>
        <div className="mono paper-url">{evidence.paper.url}</div>
      </Reveal>
      <Reveal after={1.1} className="verify-panel">
        <div className="label">Verify in the full paper</div>
        <ul><li>Code availability</li><li>Data and evaluation setup</li><li>Experiment settings</li></ul>
      </Reveal>
    </div>
  </>;
}

function Dedup() {
  return <>
    <SectionTitle label="Offline verification">Same snapshot. Same library.</SectionTitle>
    <div className="dedup-layout">
      <Reveal after={0.32} className="dedup-card">
        <div className="label">First run</div><strong>1</strong><p>paper archived</p>
        <div className="mono">arXiv:{evidence.paper.id}v1</div>
      </Reveal>
      <Reveal after={1.1} className="dedup-arrow">→</Reveal>
      <Reveal after={1.36} className="dedup-card dedup-current">
        <div className="label">Second run</div><strong>{evidence.replay.archived}</strong><p>new entries</p>
        <div className="mono">{evidence.replay.duplicate} duplicate skipped</div>
      </Reveal>
    </div>
    <Reveal after={5.4} className="bottom-note">Matched by canonical arXiv ID in SQLite. The saved evidence stays with the assessed version.</Reveal>
  </>;
}

function Trap() {
  return <>
    <SectionTitle label="Official Trap Pack">A broken export tested recovery.</SectionTitle>
    <div className="trap-layout">
      <Reveal after={0.32} className="trap-case">
        <div className="label">Research & Study</div>
        <strong>{evidence.trap.total}</strong><p>official inputs exercised</p>
        <div className="mono">10-reading-list.json</div>
      </Reveal>
      <div className="trap-results">
        <Reveal after={4.0} className="trap-row trap-failure">
          <div className="label">First run · rejected</div>
          <p>{evidence.trap.before}</p>
        </Reveal>
        <Reveal after={9.6} className="trap-row trap-recovered">
          <div className="label">Retest · 1 valid record archived</div>
          <div className="trap-notices">
            {evidence.trap.after.map((detail) => <p key={detail}>{detail}</p>)}
          </div>
        </Reveal>
      </div>
    </div>
  </>;
}

function Replay() {
  const continuation = " \\\n";
  return <>
    <SectionTitle label="Run it locally">Reproduce the shortlist.</SectionTitle>
    <Reveal after={0.23}>
      <Terminal label="Shell · offline replay">
        <pre className="replay-code"><span>$ </span>python agent.py feed <i>--snapshot</i> examples/arxiv-tool-use.atom.xml{continuation}
          {'  '}<i>--topic</i> "tool call can fail" <i>--topic</i> "tool-use policies"{continuation}
          {'  '}<i>--state</i> .agentware/demo{'\n'}{'\n'}
          <span>$ </span>python agent.py brief <i>--state</i> .agentware/demo
        </pre>
      </Terminal>
    </Reveal>
    <div className="replay-features">
      <Reveal after={0.85}><b>Inputs</b><span>Real abstract snapshot</span></Reveal>
      <Reveal after={1.02}><b>Outputs</b><span>SQLite, brief and audit log</span></Reveal>
      <Reveal after={1.19}><b>Setup</b><span>Python 3.10+ · no account</span></Reveal>
    </div>
  </>;
}

function Close() {
  return <div className="closing">
    <Reveal><Glyph /></Reveal>
    <Reveal after={0.18}><h1>Reading <em>Inbox</em></h1></Reveal>
    <Reveal after={0.45} className="label">Agentware 2026 · Research & Study</Reveal>
  </div>;
}

const scenes: Record<string, ComponentType> = {
  opening: Opening, question: Question, source: Source, run: Run, screen: Screen,
  evidence: Evidence, reproduce: Reproduce, dedup: Dedup, trap: Trap, replay: Replay, close: Close,
};
const lightShots = new Set(['question', 'evidence', 'reproduce', 'dedup']);

function Scene({shot, index}: {shot: (typeof timeline.shots)[number]; index: number}) {
  const Current = scenes[shot.id];
  return <AbsoluteFill className={`scene ${lightShots.has(shot.id) ? 'light' : 'dark'}`}>
    <div className="header"><div className="brand"><Glyph small /> Reading Inbox</div><div>{shot.title}</div></div>
    <div className={`content content-${shot.id}`}><Current /></div>
    <div className="track" aria-hidden>{timeline.shots.map((item, i) =>
      <span key={item.id} className={i === index ? 'active' : i < index ? 'past' : ''} />)}</div>
  </AbsoluteFill>;
}

export function ReadingInbox({captions: showCaptions, narration}: {captions: boolean; narration: boolean}) {
  const frame = useCurrentFrame();
  const caption = showCaptions ? captions.find((cue) => cue.from <= frame && cue.to > frame) : undefined;
  return <AbsoluteFill>
    {timeline.shots.map((shot, index) => <Sequence key={shot.id} name={shot.title}
      from={frameAt(shot.start)} durationInFrames={frameAt(shot.end - shot.start)}>
      <Scene shot={shot} index={index} />
    </Sequence>)}
    {caption ? <div className="caption"><span>{caption.text}</span></div> : null}
    {narration ? <Html5Audio src={staticFile('narration.wav')} /> : null}
  </AbsoluteFill>;
}
