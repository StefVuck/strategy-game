# Frame times

Measures what a still frame, a pan, a turn and a zoom each cost in the headless viewer,
so the effect of a change on interaction cost is one command.

It runs `worldgen-viewer --cdlod-sweep` once per half-width. The sweep renders every shot
in one process, so caches carry over, and writes a `.ppm` after each shot. The sweep prints
no frame times, so each shot is timed as the gap between consecutive files' modification
times. The first shot of a run cannot be timed and includes start-up, so every run begins
with warm-up stills. Each move starts where the previous one stopped.

Per half-width: 3 stills (median of the last two is `still`), 3 zoom steps of 1%,
3 pans of 1% of the half-width, 3 pans of 15%, 3 turns of 1 degree, then 2 stills (`still after`).

## Run

Needs a Vulkan adapter (in a container: `apt-get install mesa-vulkan-drivers`).

```bash
cargo build --release --manifest-path worldgen/viewer/Cargo.toml
python3 worldgen/viewer/tools/frame_times/frame_times.py --json before.json
# change something, rebuild, then compare:
python3 worldgen/viewer/tools/frame_times/frame_times.py --baseline before.json
```

Options: `--binary`, `--preset continents`, `--seed 42`, `--size 1280x720`, `--focus start`,
`--half-widths 300,1500,4500,14000`, `--out DIR`, `--keep`, `--json PATH`, `--baseline PATH`.

Numbers from a software rasteriser (lavapipe) are only comparable with other lavapipe
numbers from the same machine. Run the baseline and the change back to back.

## Example output (placeholder numbers, not a measurement)

```
ms per frame (median)
half_width_m  still  zoom 1%  pan small  pan large  turn 1 deg  still after
         300  100.0    110.0      105.0      120.0       115.0        100.0
        1500  200.0    210.0      205.0      230.0       220.0        200.0
```

## Same picture?

A change meant only to save time should leave every frame as it was. The sweep follows the
clock (smoke and water move), so hold time still with `CDLOD_TIME=0` and compare the images
of two sweeps of one shot list, before and after:

```bash
CDLOD_TIME=0 worldgen/viewer/target/release/worldgen-viewer --cdlod-sweep shots.txt before continents 42 960 540
```
