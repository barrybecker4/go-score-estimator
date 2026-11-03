"""Train a tiny three-class stone CNN and export ONNX + sidecar JSON."""

from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset

from render import CLASSES, CROP_SCALE, SIZE, write_dataset, write_golden

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent


class StoneNet(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 16, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(16, 32, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),
            nn.Conv2d(32, 32, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
        )
        self.pool = nn.AdaptiveAvgPool2d(1)
        self.classifier = nn.Linear(32, len(CLASSES))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.features(x)
        x = self.pool(x).flatten(1)
        return self.classifier(x)


class CropDataset(Dataset):
    def __init__(self, root: Path, entries: list[dict]) -> None:
        self.root = root
        self.entries = entries

    def __len__(self) -> int:
        return len(self.entries)

    def __getitem__(self, index: int) -> tuple[torch.Tensor, int]:
        entry = self.entries[index]
        path = Path(entry["path"])
        if not entry.get("absolute"):
            path = self.root / path
        image = Image.open(path).convert("RGB")
        if image.size != (SIZE, SIZE):
            image = image.resize((SIZE, SIZE), Image.Resampling.BILINEAR)
        array = np.asarray(image, dtype=np.float32) / 255.0
        if entry.get("augment"):
            array = array * float(np.random.uniform(0.85, 1.15))
            array = array + np.random.normal(0, 0.02, array.shape).astype(np.float32)
            shift_y, shift_x = np.random.randint(-2, 3, size=2)
            array = np.roll(np.roll(array, int(shift_y), axis=0), int(shift_x), axis=1)
            array = np.clip(array, 0, 1)
        tensor = torch.from_numpy(np.ascontiguousarray(array)).permute(2, 0, 1)
        return tensor, int(entry["label"])


def load_index(dataset_dir: Path) -> list[dict]:
    return json.loads((dataset_dir / "index.json").read_text(encoding="utf-8"))


def validate_confirmed_rows(rows: list[dict]) -> None:
    """Reject duplicate crop paths and conflicting labels before training."""
    seen: dict[str, str] = {}
    for row in rows:
        crop = row["crop"]
        label = row["class"]
        previous = seen.get(crop)
        if previous is None:
            seen[crop] = label
            continue
        if previous != label:
            raise ValueError(f"confirmed.json conflict for {crop}: {previous!r} vs {label!r}")
        raise ValueError(f"confirmed.json duplicate crop {crop}")


def load_confirmed(path: Path, repeat: int) -> list[dict]:
    """Real crops a person has checked. Repeated so they are not lost in the synthetic set."""
    if repeat <= 0 or not path.exists():
        return []
    label_of = {name: index for index, name in enumerate(CLASSES)}
    rows = json.loads(path.read_text(encoding="utf-8"))
    validate_confirmed_rows(rows)
    entries: list[dict] = []
    for row in rows:
        crop = (REPO / row["crop"]).resolve()
        if not crop.exists():
            raise FileNotFoundError(crop)
        label = label_of.get(row["class"])
        if label is None:
            raise ValueError(f"confirmed.json unknown class {row['class']!r} for {row['crop']}")
        entries.append(
            {
                "path": str(crop),
                "label": label,
                "absolute": True,
                "augment": True,
            }
        )
    return entries * repeat


def score_entries(model: StoneNet, dataset_dir: Path, entries: list[dict]) -> None:
    if not entries:
        return
    loader = DataLoader(CropDataset(dataset_dir, entries), batch_size=64, shuffle=False)
    counts = {name: {"correct": 0, "total": 0} for name in CLASSES}
    model.eval()
    with torch.no_grad():
        for batch, labels in loader:
            pred = model(batch).argmax(dim=1)
            for guess, truth in zip(pred.tolist(), labels.tolist()):
                name = CLASSES[truth]
                counts[name]["total"] += 1
                counts[name]["correct"] += int(guess == truth)
    print("confirmed crops:")
    for name in CLASSES:
        total = counts[name]["total"]
        if total == 0:
            continue
        correct = counts[name]["correct"]
        print(f"  {name} {correct}/{total}")


def train_model(
    dataset_dir: Path,
    epochs: int,
    batch_size: int,
    lr: float,
    seed: int,
    confirmed: list[dict] | None = None,
) -> StoneNet:
    torch.manual_seed(seed)
    entries = load_index(dataset_dir)
    rng = np.random.default_rng(seed)
    order = rng.permutation(len(entries))
    split = int(len(entries) * 0.9)
    train_entries = [entries[i] for i in order[:split]]
    val_entries = [entries[i] for i in order[split:]]
    # Confirmed crops stay in training. The synthetic holdout is the val score.
    train_entries.extend(confirmed or [])

    train_loader = DataLoader(
        CropDataset(dataset_dir, train_entries),
        batch_size=batch_size,
        shuffle=True,
        num_workers=0,
    )
    val_loader = DataLoader(
        CropDataset(dataset_dir, val_entries),
        batch_size=batch_size,
        shuffle=False,
        num_workers=0,
    )

    device = torch.device("cpu")
    model = StoneNet().to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    loss_fn = nn.CrossEntropyLoss()

    best_acc = 0.0
    best_state = None
    for epoch in range(epochs):
        model.train()
        running = 0.0
        for batch, labels in train_loader:
            batch = batch.to(device)
            labels = labels.to(device)
            optimizer.zero_grad()
            logits = model(batch)
            loss = loss_fn(logits, labels)
            loss.backward()
            optimizer.step()
            running += float(loss.item()) * batch.size(0)

        model.eval()
        correct = 0
        total = 0
        with torch.no_grad():
            for batch, labels in val_loader:
                batch = batch.to(device)
                labels = labels.to(device)
                pred = model(batch).argmax(dim=1)
                correct += int((pred == labels).sum().item())
                total += labels.size(0)
        acc = correct / max(total, 1)
        print(f"epoch {epoch + 1}/{epochs} loss={running / max(len(train_entries), 1):.4f} val={acc:.4f}")
        if acc >= best_acc:
            best_acc = acc
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

    assert best_state is not None
    model.load_state_dict(best_state)
    print(f"best val accuracy {best_acc:.4f}")
    if confirmed:
        seen: set[str] = set()
        unique: list[dict] = []
        for entry in confirmed:
            if entry["path"] in seen:
                continue
            seen.add(entry["path"])
            unique.append({**entry, "augment": False})
        score_entries(model, dataset_dir, unique)
    return model


def export_onnx(model: StoneNet, path: Path) -> None:
    model.eval()
    dummy = torch.zeros(1, 3, SIZE, SIZE)
    path.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(
        model,
        dummy,
        str(path),
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
    )


def write_sidecar(path: Path) -> None:
    path.write_text(
        json.dumps(
            {
                "inputSize": SIZE,
                "classes": list(CLASSES),
                "cropScale": CROP_SCALE,
                "inputLayout": "NCHW",
                "valueRange": [0, 1],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


def copy_golden(src: Path, dest: Path) -> None:
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(src, dest)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--per-class", type=int, default=4000)
    parser.add_argument("--epochs", type=int, default=6)
    parser.add_argument("--batch-size", type=int, default=128)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--skip-render", action="store_true")
    parser.add_argument(
        "--confirmed",
        type=Path,
        default=REPO / "tests" / "fixtures" / "stones" / "confirmed.json",
    )
    parser.add_argument("--confirmed-repeat", type=int, default=24)
    args = parser.parse_args()

    dataset_dir = ROOT / "out" / "dataset"
    golden_dir = ROOT / "out" / "golden"
    if not args.skip_render:
        write_dataset(dataset_dir, per_class=args.per_class, seed=args.seed)
        write_golden(golden_dir, seed=42)

    confirmed = load_confirmed(args.confirmed, args.confirmed_repeat)
    unique_confirmed = len({entry["path"] for entry in confirmed})
    print(f"confirmed crops {unique_confirmed} x{args.confirmed_repeat}")

    model = train_model(
        dataset_dir,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        seed=args.seed,
        confirmed=confirmed,
    )

    models_dir = REPO / "static" / "models"
    onnx_path = models_dir / "stones.onnx"
    export_onnx(model, onnx_path)
    write_sidecar(models_dir / "stones.json")
    fixtures_golden = REPO / "tests" / "fixtures" / "stones" / "golden"
    copy_golden(golden_dir, fixtures_golden)

    size_kb = onnx_path.stat().st_size / 1024
    print(f"wrote {onnx_path} ({size_kb:.1f} KB)")
    print(f"wrote {models_dir / 'stones.json'}")
    print(f"wrote golden patches under {fixtures_golden}")


if __name__ == "__main__":
    main()
