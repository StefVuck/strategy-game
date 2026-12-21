// Ground stage 1, EXPAND: world -> physical fields per lattice point (no look).
// Part of the TERRAIN module (shaders.rs): the files share one namespace.

// ---------------------------------------------------------------------------------------
// The ground in three layers.
//   Expand (`cs_expand`): the world's synthesis at every point of a world-fixed square lattice
//     (spacing `fine`, nested by zoom as in `dab_at`), kept in a world-anchored ring: point c
//     lives in slot c mod n, keyed by c and the spacing, so a frame synthesises only the points
//     that newly came into the window (a strip when panning; everything after a zoom step).
//   Look (`cs_look`): each lattice point that can show this frame decides its look once.
//   Surface (`vs_lattice`/`fs_lattice`): a coarse grid on the same lattice (a vertex every
//     `m` points) gives each pixel its ground point; the pixel takes the dab nearest on screen
//     (`dab_at`) and reads that dab's look. No pixel shades the ground.
struct Lattice {
    a: vec4<i32>, // window's first lattice index x, z; mesh tiles per row; store side n
    b: vec4<f32>, // fine spacing (m), k, grow (0..1), mesh step m (lattice points)
    s: vec4<f32>, // target size (px); window side (lattice points, at most n); unused
    e: vec4<u32>, // look epoch, light epoch (see `lat_look_epoch`)
}
@group(1) @binding(0) var<uniform> lat: Lattice;

struct LatPoint {
    f0: vec4<f32>,  // bed, water surface, signed bank distance, moisture
    f1: vec4<f32>,  // river flow xz, bank feature, whitewater/plume
    key: vec4<i32>, // lattice index xz, spacing and detail band (f32 bits; 0: never written)
    // rgba8 each: x the dab's material (G-buffer albedo), y its normal + surface class,
    // z its lit colour (a: light level / 8); w the look epoch (low 16 bits) and light epoch
    // (high 16 bits) they were made in.
    pk: vec4<u32>,
}
@group(1) @binding(1) var<storage, read> lat_pts: array<LatPoint>;
@group(1) @binding(2) var<storage, read_write> lat_out: array<LatPoint>;

fn lat_slot(c: vec2<i32>) -> u32 {
    let n = lat.a.w;
    let s = ((c % n) + n) % n;
    return u32(s.y * n + s.x);
}

// The window's side in lattice points. The store is sized for the widest window of the zoom
// octave, so it is not reallocated while zooming; the passes run over the window only.
fn lat_window() -> i32 {
    return i32(lat.s.z);
}

// A look or a light is kept until something it reads changes: each such change starts a new
// epoch (ground.rs), and a point keeps the epochs its look and light were made in. Neither is
// ever 0, so a point just synthesised (pk 0) has neither.
fn lat_look_epoch() -> u32 {
    return lat.e.x;
}
fn lat_light_epoch() -> u32 {
    return lat.e.y;
}

// Whether a point's dab can show this frame: grown in and on screen. Only these are looked
// at and lit, and only these are read as neighbours, so what a frame shows never depends on
// which points earlier frames happened to look at.
fn lat_shows(c: vec2<i32>, f0: vec4<f32>) -> bool {
    if lat_weight(c) <= 0.01 {
        return false;
    }
    let xz = clamp(vec2<f32>(c) * lat.b.x, vec2<f32>(0.0), u.world.yz);
    let clip = u.view_proj * vec4<f32>(xz.x - u.origin.x, surface_y(f0), xz.y - u.origin.z, 1.0);
    return all(abs(clip.xy) <= vec2<f32>(1.05));
}

// Water moves with time (`ground_from`), so its look and light are made again every frame.
fn lat_moves(f0: vec4<f32>) -> bool {
    let wet = select(-0.6, f0.y - f0.x, f0.y > NO_WATER * 0.5);
    return wet > 0.0 || (f0.z < 0.0 && f0.x > u.world.w + 0.5);
}

// The key a lattice point holds once synthesised for this view.
fn lat_key(c: vec2<i32>) -> vec4<i32> {
    return vec4<i32>(c, bitcast<i32>(lat.b.x), bitcast<i32>(ground_band()));
}

// A point's weight in `dab_at` (coarse points 1; finer ones grow in over the zoom).
fn lat_weight(c: vec2<i32>) -> f32 {
    let coarse = (c.x & 1) == 0 && (c.y & 1) == 0;
    let r = hash2(c, 131u + u32(lat.b.y + 64.0)) * 0.8 + 0.1;
    return select(max(smoothstep(r - 0.1, r + 0.1, lat.b.z), 1e-3), 1.0, coarse);
}

fn surface_y(f0: vec4<f32>) -> f32 {
    return select(f0.x, max(f0.x, f0.y), f0.y > NO_WATER * 0.5);
}

@compute @workgroup_size(8, 8)
fn cs_expand(@builtin(global_invocation_id) gid: vec3<u32>) {
    let side = lat_window();
    if i32(gid.x) >= side || i32(gid.y) >= side {
        return;
    }
    let c = lat.a.xy + vec2<i32>(gid.xy);
    let idx = lat_slot(c);
    // The detail band is part of the key: a point synthesised at another zoom holds other
    // detail than trees, houses and props find now with `ground_at` (a band is never 0, so a
    // slot that was never written matches nothing).
    let texel = ground_band();
    let key = lat_key(c);
    if all(lat_out[idx].key == key) {
        return;
    }
    let xz = clamp(vec2<f32>(c) * lat.b.x, vec2<f32>(0.0), u.world.yz);
    let f = synth_at(xz, texel);
    lat_out[idx] = LatPoint(f[0], f[1], key, vec4<u32>(0u));
}

// A point's fields, from the nearest point of the window: slots past it hold whatever an
// earlier view left there.
fn lat_f0_in_window(c: vec2<i32>) -> vec4<f32> {
    return lat_out[lat_slot(clamp(c, lat.a.xy, lat.a.xy + lat_window() - 1))].f0;
}

// Bed and bank distance at a world point, bilinear over the stored lattice points.
fn lat_bed_bank(xz: vec2<f32>) -> vec2<f32> {
    let q = xz / lat.b.x;
    let i = vec2<i32>(floor(q));
    let t = q - vec2<f32>(i);
    let a = lat_f0_in_window(i);
    let b = lat_f0_in_window(i + vec2<i32>(1, 0));
    let c = lat_f0_in_window(i + vec2<i32>(0, 1));
    let d = lat_f0_in_window(i + vec2<i32>(1, 1));
    return mix(mix(a.xz, b.xz, t.x), mix(c.xz, d.xz, t.x), t.y);
}

// The look's fields at lattice point c (world xz), from the store: the point itself and its
// bed/bank one tile texel away (the scale the look's normal and concavity were tuned at).
fn fields_lat(c: vec2<i32>, xz: vec2<f32>) -> array<vec4<f32>, 4> {
    let texel = ground_band();
    let step_m = max(texel, 1.0);
    let s0 = lat_out[lat_slot(c)].f0;
    let r = lat_out[lat_slot(c)].f1;
    let e = lat_bed_bank(xz + vec2<f32>(step_m, 0.0));
    let w = lat_bed_bank(xz - vec2<f32>(step_m, 0.0));
    let nn = lat_bed_bank(xz + vec2<f32>(0.0, step_m));
    let s = lat_bed_bank(xz - vec2<f32>(0.0, step_m));
    let n = normalize(vec3<f32>(w.x - e.x, 2.0 * step_m, s.x - nn.x));
    let lap = (e.x + w.x + nn.x + s.x - 4.0 * s0.x) / max(step_m * 0.35, 1.0);
    let grad = length(vec2<f32>(e.x - w.x, nn.x - s.x)) / (2.0 * step_m);
    let wet = select(-0.6, s0.y - s0.x, s0.y > NO_WATER * 0.5);
    return array<vec4<f32>, 4>(
        vec4<f32>(s0.x, s0.z, s0.w, wet),
        vec4<f32>(n.x, n.z, lap, grad),
        vec4<f32>(e.y - w.y, nn.y - s.y, 0.0, 0.0),
        r,
    );
}
