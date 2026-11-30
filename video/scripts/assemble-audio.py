"""Align locally synthesized narration to the Remotion storyboard."""

import array
import json
import math
from pathlib import Path
from textwrap import fill
import wave


ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
timeline = json.loads((ROOT / "src/timeline.json").read_text(encoding="utf-8"))
length = timeline["duration"] * RATE
track = array.array("h", [0]) * length
captions = []

for index, cue in enumerate(timeline["cues"]):
    path = ROOT / ".cache/narration" / f"{index:02d}.wav"
    samples = array.array("h")
    with wave.open(str(path), "rb") as source:
        assert (source.getframerate(), source.getsampwidth(), source.getnchannels()) == (RATE, 2, 1), path
        samples.frombytes(source.readframes(source.getnframes()))
    start = round(cue["at"] * RATE)
    boundary = timeline["cues"][index + 1]["at"] if index + 1 < len(timeline["cues"]) else timeline["duration"]
    if start + len(samples) > round((boundary - 0.12) * RATE):
        raise ValueError(f"Narration cue {index} does not fit its timing window")
    track[start:start + len(samples)] = samples
    captions.append({"from": round(cue["at"] * timeline["fps"]),
                     "to": round((cue["at"] + len(samples) / RATE) * timeline["fps"]),
                     "text": cue["text"]})

peak = max(abs(sample) for sample in track)
gain = min(1.7, 0.80 * 32767 / peak)
track = array.array("h", (round(sample * gain) for sample in track))

# Original transition tone, used only at cuts and held well below narration.
for shot in timeline["shots"]:
    start = round((shot["start"] + 0.09) * RATE)
    for i in range(round(RATE * 0.55)):
        t = i / RATE
        envelope = min(t * 55, 1) * math.exp(-t * 8)
        tone = math.sin(t * math.tau * 246.94) + 0.43 * math.sin(t * math.tau * 369.99)
        track[start + i] += round(envelope * tone * 480)

public = ROOT / "public"
public.mkdir(exist_ok=True)
with wave.open(str(public / "narration.wav"), "wb") as output:
    output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
    output.writeframes(track.tobytes())
(ROOT / "src/captions.json").write_text(json.dumps(captions, indent=2) + "\n", encoding="utf-8")


def srt_time(frame):
    sec, ms = divmod(round(frame * 1000 / timeline["fps"]), 1000)
    minute, sec = divmod(sec, 60)
    hour, minute = divmod(minute, 60)
    return f"{hour:02d}:{minute:02d}:{sec:02d},{ms:03d}"


out = ROOT / "out"
out.mkdir(exist_ok=True)
subtitles = [
    f"{index}\n{srt_time(cue['from'])} --> {srt_time(cue['to'])}\n{fill(cue['text'], 54)}"
    for index, cue in enumerate(captions, 1)
]
(out / "reading-inbox.en.srt").write_text("\n\n".join(subtitles) + "\n", encoding="utf-8")
print(f"Aligned {len(captions)} narrated cues to {timeline['duration']} seconds.")
