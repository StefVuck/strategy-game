#!/usr/bin/env python3
"""Time still, zoom, pan and turn frames of the headless viewer (`--cdlod-sweep`).

Each shot is timed as the gap between its output file's mtime and the previous one's.
"""
import argparse
import json
import math
import os
import shutil
import statistics
import subprocess
import sys
import tempfile
from pathlib import Path

GROUPS = ["still", "zoom 1%", "pan small", "pan large", "turn 1 deg", "still after"]
YAW, PITCH = 45.0, 36.0


def build_shots(hw):
    """Returns [(name, group_or_None, line)]; shots are cumulative moves."""
    yaw_r, pitch_r = math.radians(YAW), math.radians(PITCH)
    fx, fz = -math.cos(pitch_r) * math.sin(yaw_r), -math.cos(pitch_r) * math.cos(yaw_r)
    rx, rz = -fz, fx
    norm = math.hypot(rx, rz)
    rx, rz = rx / norm, rz / norm
    shots = []
    cur = {"hw": float(hw), "yaw": YAW, "x": 0.0, "z": 0.0}

    def add(group):
        name = f"s{len(shots):02d}"
        line = f"{name} {cur['hw']:.4f} {cur['yaw']:.4f} {PITCH:g} {cur['x']:.4f} {cur['z']:.4f}"
        shots.append((name, group, line))

    for _ in range(3):
        add("still")
    for _ in range(3):
        cur["hw"] *= 1.01
        add("zoom 1%")
    for group, frac in (("pan small", 0.01), ("pan large", 0.15)):
        for _ in range(3):
            cur["x"] += rx * frac * hw
            cur["z"] += rz * frac * hw
            add(group)
    for _ in range(3):
        cur["yaw"] += 1.0
        add("turn 1 deg")
    for _ in range(2):
        add("still after")
    return shots


def run_one(args, hw, out_dir):
    shots = build_shots(hw)
    out_dir.mkdir(parents=True, exist_ok=True)
    shots_file = out_dir / "shots.txt"
    shots_file.write_text("\n".join(s[2] for s in shots) + "\n")
    w, h = args.size
    cmd = [str(args.binary), "--cdlod-sweep", str(shots_file), str(out_dir),
           args.preset, str(args.seed), str(w), str(h), args.focus]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0:
        tail = "\n".join(proc.stderr.strip().splitlines()[-15:])
        sys.exit(f"error: viewer exited with status {proc.returncode} at half-width {hw}\n{tail}")
    times = []
    for name, _, _ in shots:
        p = out_dir / f"{name}.ppm"
        if not p.exists():
            sys.exit(f"error: viewer did not write {p}")
        times.append(p.stat().st_mtime_ns)
    ms = [None] + [(times[i] - times[i - 1]) / 1e6 for i in range(1, len(times))]
    groups = {}
    for g in GROUPS:
        vals = [ms[i] for i, s in enumerate(shots) if s[1] == g and ms[i] is not None]
        if g == "still":
            vals = vals[-2:]
        groups[g] = statistics.median(vals)
    return groups


def table(rows, baseline):
    head = ["half_width_m"] + GROUPS
    body = [[f"{hw:g}"] + [f"{r[g]:.1f}" for g in GROUPS] for hw, r in rows.items()]
    out = ["ms per frame (median)", fmt(head, body)]
    if baseline:
        rbody = []
        for hw, r in rows.items():
            b = baseline.get(f"{hw:g}")
            rbody.append([f"{hw:g}"] + [f"{r[g] / b[g]:.2f}x" if b and b.get(g) else "-" for g in GROUPS])
        out += ["", "ratio to baseline", fmt(head, rbody)]
    return "\n".join(out)


def fmt(head, body):
    widths = [max(len(r[i]) for r in [head] + body) for i in range(len(head))]
    return "\n".join("  ".join(c.rjust(w) for c, w in zip(r, widths)) for r in [head] + body)


def main():
    here = Path(__file__).resolve().parent
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--binary", type=Path, default=here.parent.parent / "target/release/worldgen-viewer")
    ap.add_argument("--preset", default="continents")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--size", default="1280x720")
    ap.add_argument("--focus", default="start")
    ap.add_argument("--half-widths", default="300,1500,4500,14000")
    ap.add_argument("--out", type=Path, help="frame directory (default: a fresh temp dir)")
    ap.add_argument("--keep", action="store_true", help="keep the frames")
    ap.add_argument("--json", type=Path, help="write results to this file")
    ap.add_argument("--baseline", type=Path, help="JSON from an earlier run, for ratios")
    args = ap.parse_args()

    try:
        args.size = tuple(int(v) for v in args.size.lower().split("x"))
        assert len(args.size) == 2
        hws = [float(v) for v in args.half_widths.split(",") if v.strip()]
    except (ValueError, AssertionError):
        sys.exit("error: bad --size (want 1280x720) or --half-widths (want 300,1500)")
    if not args.binary.is_file():
        sys.exit(f"error: viewer binary not found: {args.binary}\n"
                 "build it with: cargo build --release --manifest-path worldgen/viewer/Cargo.toml")
    baseline = None
    if args.baseline:
        baseline = json.loads(args.baseline.read_text()).get("results", {})

    root = args.out or Path(tempfile.mkdtemp(prefix="frame_times_"))
    rows = {}
    try:
        for hw in hws:
            print(f"running half-width {hw:g} m ...", file=sys.stderr, flush=True)
            rows[hw] = run_one(args, hw, root / f"hw{hw:g}")
    finally:
        if not args.keep:
            shutil.rmtree(root, ignore_errors=True)
        else:
            print(f"frames kept in {root}", file=sys.stderr)
    print(table(rows, baseline))
    if args.json:
        data = {"preset": args.preset, "seed": args.seed, "size": list(args.size),
                "results": {f"{hw:g}": r for hw, r in rows.items()}}
        args.json.write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    main()
