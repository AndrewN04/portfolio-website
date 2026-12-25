import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { vms, type Vm, type VmId } from "../lib/vms";

export type Quad = [number, number][];
export type RackOptions = {
  displayFont: string;
  monoFont: string;
  paused: boolean;
  onLayout: (quads: Record<VmId, Quad>) => void;
  onReady: () => void;
};
export type RackHandle = {
  setHover(id: VmId | null): void;
  setOpen(id: VmId | null): void;
  setPaused(paused: boolean): void;
  dispose(): void;
};

// Real 19-inch proportions: 1U = 44.45 mm, panel = 482.6 mm, scaled 1:100.
const U = 0.4445;
const FACE_W = 4.826;
const OUT_W = FACE_W + 0.62;
const DEPTH = 3.4;
const TOTAL_U = 11;
const PLINTH = 0.3;
const OPEN_BOTTOM = PLINTH + 0.16;
const OPEN_TOP = OPEN_BOTTOM + TOTAL_U * U;
const HEIGHT = OPEN_TOP + 0.28;
const FRAME_Z = DEPTH / 2;
const FACE_Z = FRAME_Z - 0.03;
// Faces are drawn in these units whatever size the texture is.
const TEX_W = 2048;
const EAR = 96;

type Kind = "server" | "patch" | "switch" | "brush";
const units: { kind: Kind; u: number; vm?: Vm }[] = [
  { kind: "patch", u: 1 },
  { kind: "switch", u: 1 },
  { kind: "brush", u: 1 },
  ...vms.map((vm) => ({ kind: "server" as const, u: 2, vm })),
];

type Led = { mesh: THREE.Object3D; seed: number; rate: number };
type Server = {
  vm: Vm;
  group: THREE.Group;
  baseZ: number;
  slide: number;
  corners: THREE.Vector3[];
  frame: Line2;
  face: THREE.MeshStandardMaterial;
  power: THREE.Sprite;
  activity: Led[];
  bootAt: number;
  fade: number;
  shell: THREE.Material[];
};

const css = (hex: number, alpha = 1) => `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${alpha})`;

export function createRack(canvas: HTMLCanvasElement, options: RackOptions): RackHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // The per-program error check makes the main thread wait on the GPU driver (seconds on phones).
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  // The metal reflects the hemisphere light's sky and floor, so no environment map has to be generated at start-up.
  scene.add(new THREE.HemisphereLight(0xe6ecf5, 0x24201f, 2.2));
  // The other lights turn with the rack, so they meet its edges the same way at every angle.
  const rack = new THREE.Group();
  scene.add(rack);
  const key = new THREE.DirectionalLight(0xfff6ea, 3.6);
  key.position.set(-4.2, 6.9, 5.9);
  // One stands behind the side panel and one level with the front, so they catch the edges and leave the faces black.
  const rim = new THREE.PointLight(0xa9d6ff, 90);
  rim.position.set(7, 5.8, -8);
  const warm = new THREE.PointLight(0xffb547, 600);
  warm.position.set(-6.5, 5.6, 1.5);
  rack.add(key, rim, warm);

  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(texture: T) => { textures.push(texture); return texture; };
  const canvasTexture = (source: HTMLCanvasElement) => {
    const texture = track(new THREE.CanvasTexture(source));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  };
  // Phones get half-size textures; the drawing code keeps its full-size coordinates.
  const texScale = canvas.clientWidth < 600 ? 0.5 : 1;
  const surface = (w: number, h: number) => {
    const source = document.createElement("canvas");
    source.width = w * texScale;
    source.height = Math.round(h * texScale);
    const g = source.getContext("2d")!;
    g.scale(texScale, source.height / h);
    return g;
  };

  const powder = new THREE.MeshStandardMaterial({ color: 0x2c2c32, metalness: 0.25, roughness: 0.5 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x303036, metalness: 0.3, roughness: 0.32 });
  const chassis = new THREE.MeshStandardMaterial({ color: 0x2c2c32, metalness: 0.4, roughness: 0.42 });
  const aluminium = new THREE.MeshStandardMaterial({ color: 0xc4c5ca, metalness: 0.9, roughness: 0.28 });
  // No shadows are cast, so the inside of the cabinet is unlit; the edge lights would shine through the panels onto it.
  const interior = new THREE.MeshBasicMaterial({ color: 0x0a0a0c, toneMapped: false });
  const lid = new THREE.MeshBasicMaterial({ color: 0x1e1e23, toneMapped: false });

  // Glow sprite shared by every LED.
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 64;
  const glowCtx = glowCanvas.getContext("2d")!;
  const glowGradient = glowCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glowGradient.addColorStop(0, "rgba(255,255,255,1)");
  glowGradient.addColorStop(0.25, "rgba(255,255,255,.45)");
  glowGradient.addColorStop(1, "rgba(255,255,255,0)");
  glowCtx.fillStyle = glowGradient;
  glowCtx.fillRect(0, 0, 64, 64);
  const glowTexture = track(new THREE.CanvasTexture(glowCanvas));
  const glow = (color: number, size: number) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sprite.scale.setScalar(size);
    return sprite;
  };
  const dot = (color: number, radius: number) => new THREE.Mesh(new THREE.CircleGeometry(radius, 12), new THREE.MeshBasicMaterial({ color, toneMapped: false }));

  // ---- Cabinet ----
  const sideCtx = surface(512, 1024);
  sideCtx.fillStyle = "#404048";
  sideCtx.fillRect(0, 0, 512, 1024);
  sideCtx.fillStyle = "#0c0c0f";
  for (const y0 of [70, 860]) for (let row = 0; row < 4; row++) for (let col = 0; col < 9; col++) sideCtx.fillRect(48 + col * 48, y0 + row * 26, 30, 9);
  const sideMat = new THREE.MeshStandardMaterial({ map: canvasTexture(sideCtx.canvas), metalness: 0, roughness: 0.9 });
  const sideHeight = HEIGHT - PLINTH;
  [-1, 1].forEach((side) => {
    const panel = new THREE.Mesh(new RoundedBoxGeometry(0.08, sideHeight, DEPTH, 2, 0.03), [side > 0 ? sideMat : interior, side > 0 ? interior : sideMat, powder, powder, powder, powder]);
    panel.position.set(side * (OUT_W / 2 - 0.04), PLINTH + sideHeight / 2, 0);
    rack.add(panel);
  });
  const top = new THREE.Mesh(new RoundedBoxGeometry(OUT_W + 0.06, 0.09, DEPTH + 0.06, 2, 0.03), frameMat);
  top.position.set(0, HEIGHT + 0.045, 0);
  rack.add(top);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(OUT_W - 0.12, PLINTH - 0.08, DEPTH - 0.12), powder);
  plinth.position.set(0, (PLINTH - 0.08) / 2 + 0.08, 0);
  rack.add(plinth);
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([x, z]) => {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 18), aluminium);
    foot.position.set(x * (OUT_W / 2 - 0.25), 0.04, z * (DEPTH / 2 - 0.25));
    rack.add(foot);
  });
  // Front frame around the opening.
  const stile = OUT_W / 2 - FACE_W / 2 - 0.02;
  [-1, 1].forEach((side) => {
    const inside = side > 0 ? 1 : 0;
    const post = new THREE.Mesh(new RoundedBoxGeometry(stile, sideHeight, 0.12, 2, 0.035), Array.from({ length: 6 }, (_, face) => (face === inside ? interior : frameMat)));
    post.position.set(side * (OUT_W / 2 - stile / 2), PLINTH + sideHeight / 2, FRAME_Z);
    rack.add(post);
  });
  const header = new THREE.Mesh(new RoundedBoxGeometry(OUT_W, HEIGHT - OPEN_TOP, 0.12, 2, 0.035), frameMat);
  header.position.set(0, (HEIGHT + OPEN_TOP) / 2, FRAME_Z);
  const sill = new THREE.Mesh(new RoundedBoxGeometry(OUT_W, OPEN_BOTTOM - PLINTH, 0.12, 2, 0.035), frameMat);
  sill.position.set(0, (OPEN_BOTTOM + PLINTH) / 2, FRAME_Z);
  rack.add(header, sill);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(OUT_W - 0.16, sideHeight), interior);
  back.position.set(0, PLINTH + sideHeight / 2, -DEPTH / 2 + 0.05);
  rack.add(back);

  // Mounting rails with square holes and U numbers, visible behind a pulled-out server.
  const perU = 146;
  const railCtx = surface(64, TOTAL_U * perU);
  railCtx.fillStyle = "#1a1a1f";
  railCtx.fillRect(0, 0, 64, TOTAL_U * perU);
  railCtx.fillStyle = "#020203";
  for (let u = 0; u < TOTAL_U; u++) for (const f of [0.17, 0.5, 0.83]) railCtx.fillRect(34, u * perU + f * perU - 8, 16, 16);
  railCtx.fillStyle = "#5a5a62";
  railCtx.font = "600 18px ui-monospace, monospace";
  for (let u = 0; u < TOTAL_U; u++) railCtx.fillText(String(TOTAL_U - u), 4, u * perU + perU / 2 + 6);
  const railTexture = canvasTexture(railCtx.canvas);
  [-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.PlaneGeometry(0.2, TOTAL_U * U), new THREE.MeshStandardMaterial({ map: railTexture, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }));
    rail.position.set(side * (FACE_W / 2 - 0.12), (OPEN_BOTTOM + OPEN_TOP) / 2, FACE_Z - 0.075);
    if (side > 0) rail.scale.x = -1;
    rack.add(rail);
  });

  // Faint warm light pool on the floor, small enough to fade out before the canvas ends. Dithered, because so dark a gradient shows bands.
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(OUT_W * 1.2, DEPTH * 1.7), new THREE.MeshBasicMaterial({ map: glowTexture, color: 0xffb547, opacity: 0.4, transparent: true, depthWrite: false, dithering: true, toneMapped: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.002, 0.4);
  rack.add(pool);

  const servers: Server[] = [];
  const ambientLeds: Led[] = [];
  let ready = false;

  // ---- Faces, drawn once fonts are available ----
  const fontFace = { display: options.displayFont, mono: options.monoFont };

  function panel(u: number) {
    const height = Math.round((TEX_W * u * U) / FACE_W);
    const g = surface(TEX_W, height);
    const e = surface(TEX_W, height);
    e.fillStyle = "#000";
    e.fillRect(0, 0, TEX_W, height);
    const metal = g.createLinearGradient(0, 0, 0, height);
    metal.addColorStop(0, "#3a3a42");
    metal.addColorStop(0.5, "#2b2b31");
    metal.addColorStop(1, "#1e1e23");
    g.fillStyle = metal;
    g.fillRect(0, 0, TEX_W, height);
    g.globalAlpha = 0.045;
    for (let i = 0; i < 220; i++) {
      g.fillStyle = i % 2 ? "#fff" : "#000";
      g.fillRect(0, Math.random() * height, TEX_W, 1);
    }
    g.globalAlpha = 1;
    g.fillStyle = "rgba(255,255,255,.1)";
    g.fillRect(0, 0, TEX_W, 2);
    g.fillStyle = "rgba(0,0,0,.65)";
    g.fillRect(0, height - 3, TEX_W, 3);
    for (const x of [0, TEX_W - EAR]) {
      g.fillStyle = "#3c3c44";
      g.fillRect(x, 0, EAR, height);
      g.fillStyle = "rgba(0,0,0,.55)";
      g.fillRect(x === 0 ? EAR - 2 : x, 0, 2, height);
      for (let k = 0; k < u; k++) screw(g, x + EAR / 2, ((k + 0.5) * height) / u);
    }
    return { g, e, height };
  }

  function screw(g: CanvasRenderingContext2D, x: number, y: number) {
    g.beginPath();
    g.arc(x, y, 12, 0, Math.PI * 2);
    g.fillStyle = "#0c0c0e";
    g.fill();
    g.strokeStyle = "#45454d";
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.moveTo(x - 6, y);
    g.lineTo(x + 6, y);
    g.moveTo(x, y - 6);
    g.lineTo(x, y + 6);
    g.strokeStyle = "#34343b";
    g.stroke();
  }

  function honeycomb(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
    g.save();
    g.beginPath();
    g.roundRect(x0, y0, x1 - x0, y1 - y0, 10);
    g.fillStyle = "#0d0d10";
    g.fill();
    g.clip();
    const r = 11;
    const dx = r * Math.sqrt(3);
    for (let row = 0, y = y0 + 4; y < y1 + r; row++, y += r * 1.5) {
      for (let x = x0 + (row % 2 ? dx / 2 : 0); x < x1 + dx; x += dx) {
        hex(g, x, y - 1, r - 2, "#34343c");
        hex(g, x, y, r - 2.5, "#020203");
      }
    }
    g.restore();
    g.strokeStyle = "#2e2e35";
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x0, y0, x1 - x0, y1 - y0, 10);
    g.stroke();
  }

  function hex(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      if (i) g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
      else g.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  // Label-maker tape, the way homelab gear gets named.
  function tape(g: CanvasRenderingContext2D, text: string, x: number, cy: number, size: number) {
    g.font = `700 ${size}px ${fontFace.mono}`;
    g.letterSpacing = `${Math.round(size * 0.14)}px`;
    const width = g.measureText(text).width + size * 1.2;
    const height = size * 1.8;
    g.save();
    g.translate(x, cy);
    g.rotate(-0.01);
    g.shadowColor = "rgba(0,0,0,.6)";
    // Canvas shadows ignore the context's scale.
    g.shadowBlur = 6 * texScale;
    g.shadowOffsetY = 3 * texScale;
    g.fillStyle = "#ece6d6";
    g.fillRect(0, -height / 2, width, height);
    g.shadowColor = "transparent";
    g.fillStyle = "#121212";
    g.textBaseline = "middle";
    g.fillText(text, size * 0.6, size * 0.06);
    g.restore();
    g.letterSpacing = "0px";
  }

  const toLocal = (x: number, y: number, height: number, faceHeight: number) =>
    new THREE.Vector3((x / TEX_W - 0.5) * FACE_W, (0.5 - y / height) * faceHeight, 0.031);

  function faceMesh(u: number, map: HTMLCanvasElement, glowMap: HTMLCanvasElement, sides = chassis) {
    const faceHeight = u * U - 0.012;
    const face = new THREE.MeshStandardMaterial({ map: canvasTexture(map), emissive: 0xffffff, emissiveMap: canvasTexture(glowMap), emissiveIntensity: 0, metalness: 0.2, roughness: 0.5 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(FACE_W, faceHeight, 0.06), [sides, sides, sides, sides, face, sides]);
    return { plate, face, faceHeight };
  }

  function handle(faceHeight: number, side: number, material = aluminium) {
    const radius = faceHeight * 0.3;
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.022, 10, 28, Math.PI), material);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
    mesh.position.set(side * (FACE_W / 2 - 0.115), 0, 0.03);
    return mesh;
  }

  async function build() {
    let slot = OPEN_TOP;
    for (const [index, unit] of units.entries()) {
      // Drawing a face is slow on phones, so each one gets its own task.
      await nextTask();
      if (disposed) return;
      slot -= unit.u * U;
      const y = slot + (unit.u * U) / 2;
      const group = new THREE.Group();
      group.position.set(0, y, FACE_Z - 0.03);
      rack.add(group);
      const { g, e, height } = panel(unit.u);

      if (unit.kind === "server" && unit.vm) {
        const vm = unit.vm;
        // PROJECTS, the longest label, ends at 1044.
        honeycomb(g, 128, 30, 1262, height - 30);
        tape(g, vm.label.toUpperCase(), 176, height / 2, 110);
        const lx = 1314, ly = height / 2 - 64, lw = 348, lh = 128;
        g.fillStyle = "#050506";
        g.beginPath();
        g.roundRect(lx - 10, ly - 10, lw + 20, lh + 20, 12);
        g.fill();
        g.fillStyle = "#0a0d10";
        g.fillRect(lx, ly, lw, lh);
        e.fillStyle = css(vm.hex, 0.08);
        e.fillRect(lx, ly, lw, lh);
        e.fillStyle = css(vm.hex);
        e.font = `500 64px ${fontFace.mono}`;
        e.textAlign = "center";
        e.textBaseline = "middle";
        e.fillText(`VM ${vm.vmid}`, lx + lw / 2, height / 2 + 4);
        const px = 1734, py = height / 2;
        g.beginPath();
        g.arc(px, py, 36, 0, Math.PI * 2);
        g.fillStyle = "#0c0c0e";
        g.fill();
        g.strokeStyle = "#34343b";
        g.lineWidth = 4;
        g.stroke();
        e.strokeStyle = css(vm.hex);
        e.lineWidth = 6;
        e.beginPath();
        e.arc(px, py, 27, 0, Math.PI * 2);
        e.stroke();
        e.lineWidth = 5;
        e.beginPath();
        e.arc(px, py + 2, 12, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2);
        e.moveTo(px, py - 14);
        e.lineTo(px, py - 2);
        e.stroke();
        const bays = [1806, 1874];
        bays.forEach((bx) => {
          g.fillStyle = "#0a0a0c";
          g.fillRect(bx, 30, 58, height - 60);
          g.fillStyle = "#24242a";
          for (let k = 0; k < 9; k++) g.fillRect(bx + 10, 84 + k * 26, 38, 6);
          g.fillStyle = "#2f2f36";
          g.fillRect(bx + 6, height - 58, 46, 16);
        });
        // Each server owns its materials so it can fade out on its own when its window opens.
        const ownChassis = chassis.clone();
        const ownMetal = aluminium.clone();
        const ownLid = lid.clone();
        const { plate, face, faceHeight } = faceMesh(unit.u, g.canvas, e.canvas, ownChassis);
        const shell = [face, ownChassis, ownMetal, ownLid];
        shell.forEach((material) => { material.transparent = true; });
        group.add(plate, handle(faceHeight, -1, ownMetal), handle(faceHeight, 1, ownMetal));
        const body = new THREE.Mesh(new THREE.BoxGeometry(FACE_W - 0.52, faceHeight - 0.02, 2.7), ownLid);
        body.position.z = -1.38;
        group.add(body);
        const power = glow(vm.hex, 0.42);
        // The sprite faces the camera while the panel does not, so a depth test would cut it along the panel.
        power.material.depthTest = false;
        power.position.copy(toLocal(px, py, height, faceHeight));
        power.position.z += 0.02;
        group.add(power);
        const activity = bays.map((bx, i) => {
          const led = dot(0x7cc4ff, 0.016);
          led.position.copy(toLocal(bx + 29, 48, height, faceHeight));
          group.add(led);
          return { mesh: led, seed: index * 7 + i * 3.1, rate: 11 + i * 4 };
        });
        // Hover and focus frame. LineMaterial widths are CSS pixels, so it stays this wide at every canvas size.
        const fx = FACE_W / 2 + 0.03, fy = faceHeight / 2 + 0.03;
        const frame = new Line2(new LineGeometry(), new LineMaterial({ color: vm.hex, linewidth: 2.5, transparent: true, opacity: 0, toneMapped: false }));
        frame.geometry.setPositions([-fx, fy, 0.05, fx, fy, 0.05, fx, -fy, 0.05, -fx, -fy, 0.05, -fx, fy, 0.05]);
        group.add(frame);
        const corners = [
          new THREE.Vector3(-FACE_W / 2, faceHeight / 2, 0.03),
          new THREE.Vector3(FACE_W / 2, faceHeight / 2, 0.03),
          new THREE.Vector3(FACE_W / 2, -faceHeight / 2, 0.03),
          new THREE.Vector3(-FACE_W / 2, -faceHeight / 2, 0.03),
        ];
        servers.push({ vm, group, baseZ: group.position.z, slide: 0, corners, frame, face, power, activity, bootAt: 0.25 + servers.length * 0.18, fade: 1, shell });
        continue;
      }

      if (unit.kind === "patch") {
        tape(g, "PATCH", 132, height / 2, 26);
        for (let i = 0; i < 24; i++) {
          const x = 380 + i * 62;
          g.fillStyle = "#cfcabb";
          g.fillRect(x, 56, 46, 78);
          g.fillStyle = "#121214";
          g.fillRect(x + 9, 74, 28, 34);
        }
      } else if (unit.kind === "switch") {
        tape(g, "SW-01", 132, height / 2, 26);
        for (let i = 0; i < 24; i++) {
          const px = 380 + (i % 12) * 74, py = 26 + Math.floor(i / 12) * 74;
          g.fillStyle = "#050506";
          g.fillRect(px, py, 58, 58);
          g.fillStyle = "#26262c";
          g.fillRect(px + 8, py + 6, 42, 6);
          const led = dot(i % 5 === 0 ? 0xffb547 : 0x7cc4ff, 0.012);
          led.position.copy(toLocal(px + 64, py + 10, height, U - 0.012));
          group.add(led);
          ambientLeds.push({ mesh: led, seed: i * 1.7, rate: 6 + (i % 7) });
        }
        for (let i = 0; i < 4; i++) {
          g.fillStyle = "#0a0a0c";
          g.fillRect(1340 + i * 96, 50, 78, 88);
          g.fillStyle = "#3a3a42";
          g.fillRect(1348 + i * 96, 58, 62, 4);
        }
      } else if (unit.kind === "brush") {
        g.fillStyle = "#050506";
        g.fillRect(150, 62, TEX_W - 300, height - 124);
        for (let x = 150; x < TEX_W - 150; x += 3) {
          g.fillStyle = x % 2 ? "#17171b" : "#0b0b0d";
          g.fillRect(x, 62, 2, height - 124);
        }
      }

      const { plate, face, faceHeight } = faceMesh(unit.u, g.canvas, e.canvas);
      face.emissiveIntensity = 1;
      group.add(plate);
      if (unit.kind !== "brush") group.add(handle(faceHeight, -1), handle(faceHeight, 1));
    }
  }

  // ---- Framing: the rack stays at one fixed angle; only the camera's distance and aim adapt ----
  const target = new THREE.Vector3();
  const elevation = 0.17;
  const toCamera = new THREE.Vector3(0, Math.sin(elevation), Math.cos(elevation));
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, Math.cos(elevation), -Math.sin(elevation));
  const bounds = [-1, 1].flatMap((x) => [
    ...[0, HEIGHT + 0.09].flatMap((y) => [-DEPTH / 2, FACE_Z + 0.35].map((z) => new THREE.Vector3(x * OUT_W / 2, y, z))),
    // Leave room for a server pulled all the way out.
    ...[OPEN_BOTTOM, OPEN_TOP - 3 * U].map((y) => new THREE.Vector3(x * FACE_W / 2, y, FACE_Z + 1.5)),
  ]);
  let width = 1, height = 1;
  const corner = new THREE.Vector3();

  function fit() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    rack.rotation.y = camera.aspect < 0.85 ? -0.3 : -0.44;
    rack.updateMatrixWorld(true);
    const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.94;
    const tanX = tanY * camera.aspect;
    // How far back each side of the view needs the camera to be. Aiming at the middle of opposite sides brings it closest.
    let toLeft = -Infinity, toRight = -Infinity, toBottom = -Infinity, toTop = -Infinity;
    for (const point of bounds) {
      corner.copy(point).applyMatrix4(rack.matrixWorld);
      const along = corner.dot(toCamera), x = corner.dot(right) / tanX, y = corner.dot(up) / tanY;
      toLeft = Math.max(toLeft, along - x);
      toRight = Math.max(toRight, along + x);
      toBottom = Math.max(toBottom, along - y);
      toTop = Math.max(toTop, along + y);
    }
    const distance = Math.max(toLeft + toRight, toBottom + toTop) / 2;
    target.set(0, 0, 0).addScaledVector(right, ((toRight - toLeft) / 2) * tanX).addScaledVector(up, ((toTop - toBottom) / 2) * tanY);
    camera.position.copy(target).addScaledVector(toCamera, distance);
    camera.lookAt(target);
    camera.far = distance + 30;
    camera.updateProjectionMatrix();
    dirty = true;
  }

  const projected = new THREE.Vector3();
  function layout() {
    const quads = {} as Record<VmId, Quad>;
    for (const server of servers) {
      server.group.updateMatrixWorld(true);
      quads[server.vm.id] = server.corners.map((point) => {
        projected.copy(point);
        server.group.localToWorld(projected).project(camera);
        return [((projected.x + 1) / 2) * width, ((1 - projected.y) / 2) * height] as [number, number];
      });
    }
    options.onLayout(quads);
  }

  // ---- State and loop ----
  let hover: VmId | null = null;
  let open: VmId | null = null;
  let paused = options.paused;
  let dirty = true;
  let clock = 0;
  let holdUntil = 0;
  const nudge = options.paused ? -1 : 1.6;
  const PULLED = 1.15;

  // LEDs step at 12 Hz like real activity lights, so an idle rack redraws only when one changes.
  const setVisible = (led: Led, visible: boolean) => {
    const changed = led.mesh.visible !== visible;
    led.mesh.visible = visible;
    return changed;
  };

  function tick(dt: number) {
    if (!ready) return;
    clock += dt;
    const blinkClock = Math.floor(clock * 12) / 12;
    let blink = false;
    let moving = false;
    for (const server of servers) {
      // Opening: pull all the way out, then fade away. Closing: fade back in where it was, then slide home.
      const opening = server.vm.id === open;
      const fadeTarget = opening ? (server.slide > PULLED - 0.07 || paused ? 0 : 1) : clock < holdUntil ? server.fade : 1;
      const fadeNext = paused ? fadeTarget : server.fade + Math.sign(fadeTarget - server.fade) * Math.min(Math.abs(fadeTarget - server.fade), dt / 0.18);
      if (fadeNext !== fadeTarget) moving = true;
      server.fade = fadeNext;
      const out = opening ? PULLED : server.fade < 1 ? server.slide : server.vm.id === hover ? 0.32 : nudge > 0 && !paused && clock > nudge && clock < nudge + 0.55 && server === servers[0] ? 0.32 : 0;
      const next = paused ? out : server.slide + (out - server.slide) * (1 - Math.exp(-dt * 11));
      if (Math.abs(next - out) < 0.002) server.slide = out;
      else { server.slide = next; moving = true; }
      server.group.position.z = server.baseZ + server.slide;
      const lit = paused ? 1 : THREE.MathUtils.clamp((clock - server.bootAt) / 0.35, 0, 1);
      if (lit < 1) moving = true;
      const focus = Math.min(1, server.slide / 0.32);
      server.group.visible = server.fade > 0.01;
      server.shell.forEach((material) => { material.opacity = server.fade; });
      server.face.emissiveIntensity = lit * (0.85 + focus * 0.5);
      server.power.material.opacity = lit * (0.7 + focus * 0.3) * server.fade;
      server.frame.material.opacity = (server.vm.id === hover || opening ? focus : 0) * server.fade;
      for (const led of server.activity) blink = setVisible(led, lit > 0 && server.fade > 0.5 && (paused || Math.sin(blinkClock * led.rate + led.seed) > -0.2 || Math.sin(blinkClock * 3.1 + led.seed) > 0.7)) || blink;
    }
    if (nudge > 0 && clock < nudge + 1) moving = true;
    for (const led of ambientLeds) blink = setVisible(led, paused || Math.sin(blinkClock * led.rate + led.seed * 3) > -0.4) || blink;
    if (!moving && !(blink && !open) && !dirty) return;
    if (moving || dirty) layout();
    dirty = false;
    renderer.render(scene, camera);
  }

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    tick(dt);
  });

  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  fit();

  let disposed = false;
  const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  Promise.all([
    document.fonts.load(`700 46px ${fontFace.mono}`),
    document.fonts.load(`500 42px ${fontFace.mono}`),
  ]).catch(() => undefined)
    // Each start-up step gets its own task so none blocks input for long.
    .then(build)
    .then(nextTask)
    // Compile shaders off the main thread where the driver allows it, instead of stalling the first frame.
    .then(() => (disposed ? undefined : renderer.compileAsync(scene, camera).catch(() => undefined)))
    .then(() => {
      if (disposed) return;
      ready = true;
      dirty = true;
      tick(0);
      options.onReady();
    });

  return {
    setHover(id) { hover = id; dirty = true; },
    setOpen(id) {
      // Let the window finish closing before the server fades back in.
      if (!id && open) holdUntil = clock + (paused ? 0 : 0.22);
      open = id;
      dirty = true;
    },
    setPaused(value) { paused = value; dirty = true; },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;
        (Array.isArray(material) ? material : material ? [material] : []).forEach((item) => item.dispose());
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
    },
  };
}
