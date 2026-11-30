"""Build a storyboard overview from the eleven rendered Remotion keyframes."""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
timeline = json.loads((ROOT / "src/timeline.json").read_text(encoding="utf-8"))
sheet = Image.new("RGB", (1800, 1510), "#0b1918")
font = ImageFont.load_default(size=20)
draw = ImageDraw.Draw(sheet)

for index, shot in enumerate(timeline["shots"]):
    path = ROOT / f"out/keyframes/{index + 1:02d}-{shot['id']}.png"
    x, y = 20 + index % 3 * 592, 18 + index // 3 * 372
    with Image.open(path) as frame:
        if frame.size != (timeline["width"], timeline["height"]):
            raise ValueError(f"Unexpected frame size in {path}")
        sheet.paste(frame.convert("RGB").resize((570, 321), Image.Resampling.LANCZOS), (x, y))
    minutes, seconds = divmod(shot["key"], 60)
    draw.text((x, y + 330), f"{minutes:02d}:{seconds:02d}  {shot['title']}", font=font, fill="#bfe7d1")

sheet.save(ROOT / "out/storyboard-preview.jpg", quality=92)
