//! Rendering invariants, checked on a real adapter (a software one will do: in a container,
//! `apt-get install mesa-vulkan-drivers`). They hold whatever the world looks like, so art
//! changes don't touch them: a view drawn again after the camera has been elsewhere is the
//! same picture, a reloaded world shows nothing of the last one, every dab has a material.
//!
//! Without an adapter the tests pass without checking anything, unless
//! `VIEWER_REQUIRE_GPU` is set (CI sets it). With `CDLOD_TEST_DUMP=<dir>` each compared pair
//! is written there as PPM images.

use std::sync::{Mutex, MutexGuard, OnceLock};

use glam::DVec3;

use super::config::ScaleConfig;
use super::{CdlodRenderer, MAX_TREE_PARTS, tools};
use crate::world::{self, World};

const W: u32 = 480;
const H: u32 = 270;
const PITCH: f32 = 36.0;
/// Share of pixels that may differ between two renders of one view. Tree parts are listed in
/// whatever order the GPU's threads reach them, so where two parts tie in depth the winner
/// can change between expansions.
const SAME_PICTURE: f64 = 0.002;

struct Harness {
    device: wgpu::Device,
    queue: wgpu::Queue,
    renderer: CdlodRenderer,
    world: World,
    focus: DVec3,
}

fn gpu() -> Option<(wgpu::Device, wgpu::Queue)> {
    let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
        backends: wgpu::Backends::VULKAN,
        ..wgpu::InstanceDescriptor::new_without_display_handle()
    });
    let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions::default())).ok()?;
    let a = adapter.limits();
    pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor {
        label: Some("cdlod tests"),
        required_limits: wgpu::Limits {
            max_storage_buffer_binding_size: a.max_storage_buffer_binding_size,
            max_buffer_size: a.max_buffer_size,
            ..wgpu::Limits::default()
        },
        ..Default::default()
    }))
    .ok()
}

fn renderer_for(device: &wgpu::Device, queue: &wgpu::Queue, world: &World) -> CdlodRenderer {
    let mut r = CdlodRenderer::new(device, ScaleConfig::default());
    // Smoke and water move with time; hold it still.
    r.time_override_s = Some(0.0);
    r.load_world(device, queue, world);
    r
}

fn small_world(seed: u64) -> (World, DVec3) {
    let world = world::generate("continents", seed, 2, 0, &world::Shape::default()).expect("generate");
    let focus = tools::pick_focus_site(&world, &ScaleConfig::default(), "start");
    (world, focus)
}

/// One device, renderer and world for all the tests (pipelines take seconds to build).
fn harness() -> Option<MutexGuard<'static, Harness>> {
    static HARNESS: OnceLock<Option<Mutex<Harness>>> = OnceLock::new();
    let h = HARNESS.get_or_init(|| {
        let Some((device, queue)) = gpu() else {
            assert!(
                std::env::var_os("VIEWER_REQUIRE_GPU").is_none(),
                "VIEWER_REQUIRE_GPU is set but there is no Vulkan adapter"
            );
            eprintln!("no Vulkan adapter: rendering invariants not checked");
            return None;
        };
        let (world, focus) = small_world(42);
        let renderer = renderer_for(&device, &queue, &world);
        Some(Mutex::new(Harness { device, queue, renderer, world, focus }))
    });
    h.as_ref().map(|m| m.lock().unwrap_or_else(|e| e.into_inner()))
}

impl Harness {
    fn shot(&mut self, dx: f64, half_m: f32, yaw: f32) -> Vec<u8> {
        let t = DVec3::new(self.focus.x + dx, self.focus.y, self.focus.z);
        self.renderer
            .render_snapshot(&self.device, &self.queue, t, half_m, yaw, PITCH, W, H)
            .expect("render")
    }
}

/// Share of pixels that differ.
fn differing(a: &[u8], b: &[u8]) -> f64 {
    assert_eq!(a.len(), b.len());
    let n = a.chunks_exact(4).zip(b.chunks_exact(4)).filter(|(p, q)| p != q).count();
    n as f64 / (a.len() / 4) as f64
}

fn assert_same(a: &[u8], b: &[u8], what: &str) {
    let d = differing(a, b);
    if let Ok(dir) = std::env::var("CDLOD_TEST_DUMP") {
        for (n, x) in [("a", a), ("b", b)] {
            let mut ppm = format!("P6\n{W} {H}\n255\n").into_bytes();
            for px in x.chunks_exact(4) {
                ppm.extend_from_slice(&px[..3]);
            }
            std::fs::write(format!("{dir}/{}-{n}.ppm", what.replace(' ', "_")), ppm).unwrap();
        }
        eprintln!("{what}: {:.3}%", d * 100.0);
    }
    assert!(d <= SAME_PICTURE, "{what}: {:.2}% of pixels differ", d * 100.0);
}

#[test]
fn a_view_is_the_same_picture_after_the_camera_has_been_elsewhere() {
    let Some(mut guard) = harness() else { return };
    let h = &mut *guard;
    for half_m in [150.0, 600.0, 3000.0] {
        let first = h.shot(0.0, half_m, 45.0);
        assert_same(&first, &h.shot(0.0, half_m, 45.0), "drawn twice");
        h.shot(half_m as f64 * 0.4, half_m, 45.0);
        assert_same(&first, &h.shot(0.0, half_m, 45.0), "after a pan");
        h.shot(0.0, half_m * 1.07, 45.0);
        assert_same(&first, &h.shot(0.0, half_m, 45.0), "after a zoom");
        h.shot(0.0, half_m, 80.0);
        assert_same(&first, &h.shot(0.0, half_m, 45.0), "after a turn");
    }
}

#[test]
fn a_view_does_not_depend_on_how_the_camera_got_there() {
    let Some(mut guard) = harness() else { return };
    let h = &mut *guard;
    h.shot(900.0, 2000.0, 10.0);
    h.shot(200.0, 700.0, 30.0);
    let travelled = h.shot(0.0, 300.0, 45.0);
    let mut fresh = renderer_for(&h.device, &h.queue, &h.world);
    let direct = fresh
        .render_snapshot(&h.device, &h.queue, h.focus, 300.0, 45.0, PITCH, W, H)
        .expect("render");
    assert_same(&travelled, &direct, "travelled against direct");
}

#[test]
fn a_new_world_shows_nothing_of_the_last_one() {
    let Some(mut guard) = harness() else { return };
    let h = &mut *guard;
    let other = small_world(7).0;
    // The same spot, zoom and window as the shot before the reload, so every stored lattice
    // point's key matches unless the reload cleared it.
    let focus = h.focus;
    h.shot(0.0, 300.0, 45.0);
    h.renderer.load_world(&h.device, &h.queue, &other);
    let reloaded = h
        .renderer
        .render_snapshot(&h.device, &h.queue, focus, 300.0, 45.0, PITCH, W, H)
        .expect("render");
    let mut fresh = renderer_for(&h.device, &h.queue, &other);
    let direct = fresh
        .render_snapshot(&h.device, &h.queue, focus, 300.0, 45.0, PITCH, W, H)
        .expect("render");
    let world = small_world(42).0;
    h.renderer.load_world(&h.device, &h.queue, &world);
    assert_same(&reloaded, &direct, "reloaded against fresh");
}

#[test]
fn every_dab_has_a_material_and_the_part_list_holds_the_trees() {
    let Some(mut guard) = harness() else { return };
    let h = &mut *guard;
    for half_m in [40.0, 150.0, 600.0, 3000.0] {
        let img = h.shot(0.0, half_m, 45.0);
        // The light pass paints a dab with no material magenta.
        let lost = img.chunks_exact(4).filter(|p| p[..3] == [255, 0, 255]).count();
        assert_eq!(lost, 0, "{lost} pixels without a material at {half_m} m");
        let (drawn, emitted) = h.renderer.tree_part_counts(&h.device, &h.queue);
        assert!(drawn <= MAX_TREE_PARTS, "{drawn} parts drawn past the list's end at {half_m} m");
        assert_eq!(drawn, emitted, "tree part list overflowed at {half_m} m");
    }
}
