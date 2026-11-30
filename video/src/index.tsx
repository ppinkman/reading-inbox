import {Composition, registerRoot} from 'remotion';
import {ReadingInbox} from './video';
import timeline from './timeline.json';

const Root = () => (
  <Composition
    id="ReadingInbox"
    component={ReadingInbox}
    durationInFrames={timeline.duration * timeline.fps}
    fps={timeline.fps}
    width={timeline.width}
    height={timeline.height}
    defaultProps={{captions: true, narration: true}}
  />
);

registerRoot(Root);
