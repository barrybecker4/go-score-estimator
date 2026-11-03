"""Render synthetic Go intersection crops with known labels.

Does not read tests/fixtures/boards/*/board.txt. Labels come from placement.
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path
from typing import Literal

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ClassName = Literal["empty", "black", "white"]
CLASSES: tuple[ClassName, ...] = ("empty", "black", "white")
SIZE = 32
CROP_SCALE = 1.0

WOODS = [
    (210, 164, 90),
    (186, 140, 78),
    (168, 118, 62),
    (230, 190, 130),
    (140, 100, 55),
    (200, 170, 120),
]
PAPERS = [
    (245, 240, 230),
    (235, 228, 210),
    (250, 248, 240),
]
PLASTICS = [
    (180, 200, 170),
    (160, 175, 155),
    (200, 210, 195),
]
SURFACES = WOODS + PAPERS + PLASTICS

BLACK_STONES = [
    (18, 18, 22),
    (30, 28, 32),
    (12, 14, 16),
    (45, 40, 38),
]
WHITE_STONES = [
    (240, 238, 232),
    (250, 248, 245),
    (230, 225, 210),
    (255, 250, 235),  # shell / yellowish
]
GREEN_STONES = [
    (40, 110, 55),
    (55, 130, 70),
]


def _jitter_color(rgb: tuple[int, int, int], amount: int = 18) -> tuple[int, int, int]:
    return tuple(
        max(0, min(255, channel + random.randint(-amount, amount))) for channel in rgb
    )


def _apply_ramp(array: np.ndarray, strength: float) -> np.ndarray:
    height, width, _ = array.shape
    yy, xx = np.mgrid[0:height, 0:width]
    ramp = 1.0 + strength * ((xx / max(width - 1, 1)) + (yy / max(height - 1, 1)) - 1.0)
    return np.clip(array.astype(np.float32) * ramp[..., None], 0, 255).astype(np.uint8)


def _add_glare(draw: ImageDraw.ImageDraw, cx: float, cy: float, radius: float) -> None:
    gx = cx + random.uniform(-radius * 0.3, radius * 0.3)
    gy = cy + random.uniform(-radius * 0.4, -radius * 0.05)
    gr = radius * random.uniform(0.12, 0.28)
    draw.ellipse((gx - gr, gy - gr, gx + gr, gy + gr), fill=(255, 255, 250))


def _add_shadow(array: np.ndarray, cx: float, cy: float, radius: float) -> np.ndarray:
    height, width, _ = array.shape
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    dist = np.sqrt((xx - (cx + radius * 0.15)) ** 2 + (yy - (cy + radius * 0.2)) ** 2)
    shade = np.clip(1.0 - 0.35 * np.exp(-((dist / (radius * 1.1)) ** 2)), 0.55, 1.0)
    return np.clip(array.astype(np.float32) * shade[..., None], 0, 255).astype(np.uint8)


def _draw_grid(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    spacing: float,
    ink: tuple[int, int, int],
    star: bool,
) -> None:
    half = spacing * 1.1
    width = max(1, int(round(spacing * 0.04)))
    draw.line((cx - half, cy, cx + half, cy), fill=ink, width=width)
    draw.line((cx, cy - half, cx, cy + half), fill=ink, width=width)
    if star:
        r = spacing * 0.08
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=ink)


def _draw_neighbor(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    spacing: float,
    color: tuple[int, int, int],
) -> None:
    angle = random.choice([0, 90, 180, 270])
    rad = math.radians(angle)
    nx = cx + math.cos(rad) * spacing
    ny = cy + math.sin(rad) * spacing
    r = spacing * random.uniform(0.38, 0.46)
    draw.ellipse((nx - r, ny - r, nx + r, ny + r), fill=color)


def render_crop(label: ClassName, rng: random.Random | None = None) -> Image.Image:
    if rng is not None:
        random.setstate(rng.getstate())
    canvas = 96
    spacing = random.uniform(28, 40)
    surface = _jitter_color(random.choice(SURFACES), 12)
    image = Image.new("RGB", (canvas, canvas), surface)
    draw = ImageDraw.Draw(image)

    # Subtle wood grain / noise before stones.
    noise = np.random.randint(-8, 9, (canvas, canvas, 3), dtype=np.int16)
    base = np.clip(np.asarray(image, dtype=np.int16) + noise, 0, 255).astype(np.uint8)
    image = Image.fromarray(base)
    draw = ImageDraw.Draw(image)

    cx = canvas / 2 + random.uniform(-spacing * 0.25, spacing * 0.25)
    cy = canvas / 2 + random.uniform(-spacing * 0.25, spacing * 0.25)
    ink = _jitter_color((40, 30, 20) if surface[0] < 220 else (90, 80, 70), 10)
    _draw_grid(draw, cx, cy, spacing, ink, star=random.random() < 0.12)

    if random.random() < 0.35:
        neighbor_label = random.choice(("black", "white", "green"))
        if neighbor_label == "black":
            color = _jitter_color(random.choice(BLACK_STONES), 8)
        elif neighbor_label == "green":
            color = _jitter_color(random.choice(GREEN_STONES), 10)
        else:
            color = _jitter_color(random.choice(WHITE_STONES), 8)
        _draw_neighbor(draw, cx, cy, spacing, color)

    radius = spacing * random.uniform(0.38, 0.48)
    if label == "black":
        color = _jitter_color(random.choice(BLACK_STONES + GREEN_STONES[:1]), 6)
        draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=color)
        if random.random() < 0.25:
            _add_glare(draw, cx, cy, radius)
    elif label == "white":
        color = _jitter_color(random.choice(WHITE_STONES), 6)
        draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=color)
        if random.random() < 0.45:
            _add_glare(draw, cx, cy, radius)
        # Soft rim shadow on some whites.
        if random.random() < 0.4:
            rim = Image.new("RGBA", image.size, (0, 0, 0, 0))
            rim_draw = ImageDraw.Draw(rim)
            rim_draw.ellipse(
                (cx - radius, cy - radius, cx + radius, cy + radius),
                outline=(60, 50, 40, 70),
                width=max(1, int(spacing * 0.05)),
            )
            image = Image.alpha_composite(image.convert("RGBA"), rim).convert("RGB")
            draw = ImageDraw.Draw(image)

    array = np.asarray(image)
    if random.random() < 0.5:
        array = _apply_ramp(array, random.uniform(0.05, 0.25))
    if label != "empty" and random.random() < 0.35:
        array = _add_shadow(array, cx, cy, radius)
    image = Image.fromarray(array)

    if random.random() < 0.3:
        image = image.filter(ImageFilter.GaussianBlur(radius=random.uniform(0.4, 1.2)))

    # Crop around the intended center (already jittered), then resize.
    half = (spacing * CROP_SCALE) / 2
    left = int(round(cx - half))
    top = int(round(cy - half))
    right = int(round(cx + half))
    bottom = int(round(cy + half))
    crop = image.crop((left, top, right, bottom)).resize((SIZE, SIZE), Image.Resampling.BILINEAR)

    if random.random() < 0.4:
        # Mild JPEG round-trip.
        from io import BytesIO

        buf = BytesIO()
        crop.save(buf, format="JPEG", quality=random.randint(55, 90))
        buf.seek(0)
        crop = Image.open(buf).convert("RGB")

    return crop


def write_dataset(out_dir: Path, per_class: int, seed: int = 0) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(seed)
    random.seed(seed)
    np.random.seed(seed)
    index: list[dict[str, str | int]] = []
    for class_index, name in enumerate(CLASSES):
        class_dir = out_dir / name
        class_dir.mkdir(parents=True, exist_ok=True)
        for i in range(per_class):
            # Keep renderer RNG advancing with the outer seed.
            random.seed(rng.randint(0, 2**31 - 1))
            np.random.seed(rng.randint(0, 2**31 - 1))
            image = render_crop(name).convert("RGBA")
            path = class_dir / f"{i:05d}.png"
            image.save(path)
            index.append({"path": str(path.relative_to(out_dir)), "label": class_index, "class": name})
    (out_dir / "index.json").write_text(json.dumps(index, indent=2), encoding="utf-8")
    return out_dir


def write_golden(out_dir: Path, seed: int = 42) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    meta: list[dict[str, str]] = []
    random.seed(seed)
    np.random.seed(seed)
    for name in CLASSES:
        for i in range(3):
            random.seed(seed + hash(name) % 10_000 + i * 17)
            np.random.seed(seed + hash(name) % 10_000 + i * 19)
            image = render_crop(name).convert("RGBA")
            filename = f"{name}-{i}.png"
            image.save(out_dir / filename)
            meta.append({"file": filename, "class": name})
    (out_dir / "labels.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return out_dir


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    write_dataset(root / "out" / "dataset", per_class=4000, seed=1)
    write_golden(root / "out" / "golden", seed=42)
    print("Rendered dataset and golden patches.")
