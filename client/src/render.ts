// Procedural voxel-style canvas rendering: pixel-speckled blocks, machines
// with animated tops, belts with moving chevrons and items riding them.
// Only visible cells are drawn, so the bigger biome map stays light.

import {
BIG_TANK_CAPACITY,
DIR_VEC,
ITEM_COLOR,
SILO_CAPACITY,
biomeAt,
bannerColor,
buildingCenter,
caveDecorAt,
moonDecorAt,
beachDecorAt,
getCustomTerrainVersion,
POWER_CENTRAL_SHIELD_RADIUS,
buildingSize,
computePowerNetworks,
darknessAt,
droneChannelColor,
droneChannelOf,
getIceWorld,
getWorldSeed,
getWorldType,
hash,
heatAffects,
heatAt,
isFloorKind,
isPowerNode,
lakeDirAt,
poleRadius,
setActiveWorld,
solarFactor,
worldHeightFor,
worldWidthFor,
storageCapacity,
terrainAt,
type Belt,
type Building,
type BuildingKind,
type Dir,
type FloorKind,
type GameState,
type ItemId,
type Train,
} from "./game";

export interface Ghost {
  x: number;
  y: number;
  valid: boolean;
  kind: BuildingKind | "belt" | "belt2" | "belt3" | "belt4" | "beltBridge" | "pipe" | "pipeBridge" | "rail" | "floor" | "floorMetal" | "floorWood" | "floorCaveStone" | "floorCrystal" | "floorMoon" | "floorDeck" | "floorRemove" | "demolish" | "cable" | "terrainBrush";
  dir: Dir;
  /** small cost/refund pill drawn above the ghost while aiming */
  label?: string;
  decorText?: string;
  decorColor?: string;
  /** moving an already-placed building: area chosen and waiting for the
      ✓ Soltar aqui button (gold double frame); new construction never
      waits — it lands directly on release/tap */
  locked?: boolean;
}

export interface BlueprintPreview {
  x: number;
  y: number;
  w: number;
  h: number;
  valid: boolean;
  buildings: Array<{ dx: number; dy: number; kind: BuildingKind; dir: Dir; decorText?: string; decorColor?: string }>;
  belts: Array<{ dx: number; dy: number; dir: Dir; tier: 1 | 2 | 3 | 4; elev?: boolean }>;
  pipes?: Array<{ dx: number; dy: number; elev?: boolean; dir?: Dir }>;
  rails?: Array<{ dx: number; dy: number }>;
  floors?: Array<{ dx: number; dy: number; kind?: FloorKind }>;
  cables?: Array<{ ax: number; ay: number; bx: number; by: number }>;
  /** legacy flag, always false now: pasting lands directly on release */
  locked?: boolean;
}

export interface DrawOpts {
  time: number;
  ghost: Ghost | null;
  beltPreview: Belt[] | null;
  pipePreview: Array<{ x: number; y: number }> | null;
  /** Elevador de cano trace: deck cells with the span direction each */
  pipeBridgePreview: Array<{ x: number; y: number; dir: Dir }> | null;
  railPreview: Array<{ x: number; y: number }> | null;
  selectedId: number | null;
  showGrid: boolean;
  selection: { x0: number; y0: number; x1: number; y1: number } | null;
  blueprintPreview: BlueprintPreview | null;
  /** Brief discreet highlight on just-placed cells (no text plate). */
  flashes: Array<{ x: number; y: number; at: number }>;
  /** D-pad / keyboard build cursor cell, when active. */
  cursor: { x: number; y: number } | null;
  /** Cable being dragged/traced: world coords of both ends + validity. */
  cablePreview: { fromX: number; fromY: number; toX: number; toY: number; valid: boolean; span: number } | null;
  /** Cable tool active: ring every cable node so targets read clearly. */
  highlightNodes: boolean;
  /** Demolish drag preview: red cells will go on release, amber cells are
   *  protected 2x2 buildings the drag leaves standing. */
  demolishPreview: {
    cells: Array<{ x: number; y: number }>;
    protectedCells: Array<{ x: number; y: number }>;
  } | null;
  /** Building lifted by the Mover tool: drawn faded at its origin (dashed
      outline) while the ghost shows where it will land; its cables fade
      too, since moving disconnects them. */
  relocateId: number | null;
  /** Building whose long-press options are open: ring + gold output arrow
      so Girar shows the current direction in the world, not just the menu. */
  optionsId: number | null;
  /** discreet bottleneck badges (saída cheia, esperando, sobrecarga);
   *  absent = on, like the world default */
  showBottlenecks?: boolean;
}

/** Below this cell size the world draws simplified (LOD) so zooming far
 *  out to see the whole factory never stutters: cached terrain image,
 *  belts/pipes/rails as batched strokes (curves stay curved), machines
 *  as batched coloured blocks with a state dot, items as capped dots,
 *  no speckles, no night lights, no power-network recompute. The old
 *  threshold (10) left the 10-16px band — exactly where a pinch-out
 *  lands — drawing every terrain speckle, belt chevron and machine
 *  detail for thousands of cells: that was the wide-zoom stutter. */
export const LOD_CELL = 15;
/** Below this cell size terrain comes from the cached whole-map image
 *  (speckles/nodes baked in) instead of per-cell drawing. */
export const TERRAIN_CACHE_CELL = 20;
/** Below this cell size belts draw as batched curved strokes; at/above
 *  it they get the full detailed shape with curved corner texture. */
export const BELT_DETAIL_CELL = 20;
/** Cap on belt items drawn per frame (stride-sampled beyond this). */
export const MAX_ITEMS_DRAWN = 450;

/**
 * Numbers overview ("visão de números"): at whole-map zoom the detailed
 * scene stops rendering entirely — big screens (tablet/PC/TV) were the
 * worst case because the canvas fill grows with the screen while the
 * cells shrink to unreadable dots. Instead the canvas keeps ONE static
 * snapshot (cached terrain + simple markers, redrawn only when the
 * camera or the factory layout changes) and a DOM panel shows the live
 * numbers; the simulation keeps ticking underneath.
 *
 * Enter when cells are tiny (<= 5.5px) OR essentially the whole map fits
 * the smaller screen side (>= 150 of 160 cells — on a huge screen the
 * whole-map cell size is bigger, so cell size alone would miss it).
 * Exit needs a clearly closer zoom (cell >= 6.5 AND < 132 cells on the
 * smaller side): the gap between enter/exit is hysteresis, so pinching
 * around the boundary never flickers between the two views. Pure, so
 * the thresholds are unit-testable headless.
 */
export const OVERVIEW_ENTER_CELL = 5.5;
export const OVERVIEW_EXIT_CELL = 6.5;
export const OVERVIEW_ENTER_VISIBLE = 150;
export const OVERVIEW_EXIT_VISIBLE = 132;
export function isOverviewZoom(cell: number, w: number, h: number, wasOverview: boolean, cave = false, mapSize = 160): boolean {
  const minVisible = Math.min(w, h) / Math.max(cell, 0.01);
  // smaller maps (Cavernas 112, Lua 143, Praia 101): whole-map visible
  // counts scale with the map size
  const size = cave ? 112 : mapSize;
  const enterVisible = size >= 160 ? OVERVIEW_ENTER_VISIBLE : Math.round(size * 0.93);
  const exitVisible = size >= 160 ? OVERVIEW_EXIT_VISIBLE : Math.round(size * 0.82);
  if (wasOverview) return cell < OVERVIEW_EXIT_CELL || minVisible >= exitVisible;
  return cell <= OVERVIEW_ENTER_CELL || minVisible >= enterVisible;
}

/** Cavernas finish flag: set by drawWorld/drawOverviewStatic from the
 *  world being drawn; belts/pipes/rails/machines/terrain read it for
 *  their cave texture (slate-violet beds, crystal-cyan sheen, warm
 *  rims) while every connection line stays exactly where it was. */
let caveTheme = false;
/** Lua/Praia finishes, same pattern as caveTheme. */
let moonTheme = false;
let beachTheme = false;
function setWorldThemes(type: string): void {
  caveTheme = type === "cave";
  moonTheme = type === "moon";
  beachTheme = type === "beach";
}

/** Numeric cell key (offset so neighbour cells at -1/160 never collide). */
const nkey = (x: number, y: number) => (y + 2) * 164 + (x + 2);

export function worldToScreen(s: GameState, w: number, h: number, wx: number, wy: number) {
  const c = s.camera.cell;
  return { x: (wx - s.camera.x) * c + w / 2, y: (wy - s.camera.y) * c + h / 2 };
}
export function screenToWorld(s: GameState, w: number, h: number, sx: number, sy: number) {
  const c = s.camera.cell;
  return { x: (sx - w / 2) / c + s.camera.x, y: (sy - h / 2) / c + s.camera.y };
}

/** Anchor cell (top-left) for a footprint aimed at a world point: the
 *  point is the CENTRE of the footprint, so a 2x2 machine lands centred
 *  where the player pointed instead of shifted one cell right/down.
 *  For 1x1 this is exactly floor(world). Pure, so it is unit-testable. */
export function aimAnchor(wx: number, wy: number, footW = 1, footH = footW) {
  return { x: Math.round(wx - footW / 2), y: Math.round(wy - footH / 2) };
}

const TERRAIN_BASE: Record<string, string[]> = {
  grass: ["#57a639", "#4f9c34", "#5fb03f", "#529e37"],
  dirt: ["#8a5a33", "#7d512c", "#96653b"],
  stone: ["#7d7d84", "#73737b", "#87878f"],
  sand: ["#e3c878", "#dcbf6e", "#e9d08a"],
  snow: ["#eef2f5", "#e6edf2", "#f4f8fa"],
  rock: ["#8d8578", "#837b6c", "#968e7f"],
  water: ["#3f7fbf", "#3977b5"],
  ironOre: ["#938a76", "#887f6c"],
  copperOre: ["#938a76", "#887f6c"],
  coal: ["#7f7b72", "#75716a"],
  quartz: ["#938a76", "#887f6c"],
  goldOre: ["#938a76", "#887f6c"],
  oil: ["#3a3a40", "#323238"],
  oilLake: ["#232329", "#1d1d23", "#282830"],
  waterWell: ["#4a7a5c", "#437052"],
  titaniumOre: ["#8d99a2", "#828e97"],
  uraniumOre: ["#6a7a5c", "#5f6e52"],
  energyCrystal: ["#7a8a94", "#6e7e88"],
  exoticMatter: ["#4a3a5c", "#413254"],
  ice: ["#cfeef8", "#bfe4f2", "#dff5fb"],
  sandNode: ["#e9d08a", "#e3c878", "#f0da9a"],
  sulfur: ["#8a7a4a", "#7d6e42"],
  bauxite: ["#9a6a52", "#8e5f49"],
  lithium: ["#cfc49a", "#c2b58a"],
  tree: ["#4f9c34", "#57a639"],
  // Cavernas: dark slate floor (legible, never pitch black), near-black
  // rock walls, glowing lava, crystal/obsidian on dark stone
  caveFloor: ["#3d424f", "#383e4a", "#434957", "#3a404c"],
  caveRock: ["#272b34", "#23272f", "#2c303a"],
  lava: ["#e8541e", "#f06a24", "#e04a16"],
  caveCrystal: ["#333945", "#2e3440"],
  obsidian: ["#2c2438", "#282032"],
  // Lua: poeira cinza-azulada, rocha escura, regolito pálido, ilmenita
  // metálica, hélio-3 dourado brilhando no regolito
  moonGround: ["#9aa0ab", "#9298a4", "#a4aab4", "#8b919d"],
  moonRock: ["#5d626e", "#565b66", "#666c78"],
  regolith: ["#c3c8d1", "#b9bfc9", "#ccd1da"],
  ilmenite: ["#6e6a72", "#655f6b"],
  helium3: ["#a8a29a", "#9d978e"],
  // Praia: oceano turquesa profundo, areia molhada clara, palmeiras,
  // sal branco, pérola rosada e coral vivo nas ilhotas
  ocean: ["#1e7fa8", "#1c78a0", "#2287b2"],
  beachSand: ["#f2e2b0", "#ecd9a2", "#f6e8bc"],
  palmWood: ["#7fb069", "#74a55e"],
  salt: ["#eef2f0", "#e2eae6"],
  pearl: ["#a8d8c8", "#9ccdb9"],
  coral: ["#7fc4b5", "#74b8a8"],
};

function speckle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  gx: number,
  gy: number,
  colors: string[],
  n = 7,
) {
  const px = Math.max(2, size / 8);
  for (let i = 0; i < n; i++) {
    const hx = hash(gx * 17 + i * 3, gy * 23 + i * 5);
    const hy = hash(gx * 29 + i * 7, gy * 13 + i * 11);
    ctx.fillStyle = colors[Math.floor(hx * colors.length) % colors.length] ?? colors[0] ?? "#000";
    ctx.fillRect(x + hx * (size - px), y + hy * (size - px), px, px);
  }
}

function drawTerrainCell(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  x: number,
  y: number,
  size: number,
  time: number,
) {
  const t = terrainAt(gx, gy);
  const caveOreBase = ["#3a404c", "#353b47", "#3f4552"];
  const moonOreBase = ["#8b919d", "#828893", "#949aa6"];
  const palette = moonTheme && (t === "ironOre" || t === "copperOre" || t === "quartz" || t === "goldOre" || t === "bauxite" || t === "lithium")
    ? moonOreBase
    : caveTheme && (t === "ironOre" || t === "copperOre" || t === "coal" || t === "quartz" || t === "goldOre" || t === "titaniumOre" || t === "sulfur" || t === "bauxite" || t === "lithium")
    ? caveOreBase
    : caveTheme && t === "water"
      ? ["#1e4a6e", "#1c4466", "#225276"]
      : caveTheme && t === "sandNode"
        ? ["#8a7a52", "#7d6e48"]
        : TERRAIN_BASE[t] ?? TERRAIN_BASE.grass ?? ["#57a639"];
  const base = palette[Math.floor(hash(gx, gy) * palette.length) % palette.length] ?? "#57a639";
  ctx.fillStyle = base;
  ctx.fillRect(x, y, size + 1, size + 1);
  if (t === "caveFloor") {
    // cave floor: slate stone with speckles, hairline cracks and a
    // faint top light so the ground reads as carved rock, not void
    speckle(ctx, x, y, size, gx, gy, ["#4d5464", "#2e333f", "#596274", "#454c5c"], 8);
    if (hash(gx * 3 + 1, gy * 5 + 2) > 0.45) {
      ctx.strokeStyle = "rgba(16,18,26,0.55)";
      ctx.lineWidth = Math.max(1, size * 0.028);
      const cx0 = 0.18 + hash(gx * 7, gy * 3) * 0.3;
      const cy0 = 0.15 + hash(gx * 3, gy * 7) * 0.3;
      ctx.beginPath();
      ctx.moveTo(x + cx0 * size, y + cy0 * size);
      ctx.lineTo(x + (cx0 + 0.22) * size, y + (cy0 + 0.16) * size);
      ctx.lineTo(x + (cx0 + 0.34) * size, y + (cy0 + 0.38) * size);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(190,220,235,0.07)";
    ctx.fillRect(x, y, size + 1, Math.max(1.5, size * 0.05));
    // dressing: glowing mushrooms / stalactite shadows (never blocks)
    if (size >= 12) {
      const decor = caveDecorAt(gx, gy);
      if (decor === "mushroom") {
        const mx = x + size * (0.32 + hash(gx, gy * 3) * 0.36);
        const my = y + size * 0.68;
        const pulse = 0.16 + 0.08 * Math.sin(time * 2 + gx * 2.2 + gy);
        const halo = ctx.createRadialGradient(mx, my - size * 0.16, 1, mx, my - size * 0.16, size * 0.55);
        halo.addColorStop(0, `rgba(74,232,216,${pulse})`);
        halo.addColorStop(1, "rgba(74,232,216,0)");
        ctx.fillStyle = halo;
        ctx.fillRect(mx - size * 0.55, my - size * 0.71, size * 1.1, size * 1.1);
        ctx.fillStyle = "#cfd8dc";
        ctx.fillRect(mx - size * 0.045, my - size * 0.2, size * 0.09, size * 0.2);
        ctx.fillStyle = hash(gx * 5, gy) > 0.5 ? "#2ec4b6" : "#8a6ee8";
        ctx.beginPath();
        ctx.ellipse(mx, my - size * 0.2, size * 0.2, size * 0.12, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillRect(mx - size * 0.1, my - size * 0.3, size * 0.06, size * 0.06);
        ctx.fillRect(mx + size * 0.05, my - size * 0.26, size * 0.05, size * 0.05);
        // small companion mushroom
        ctx.fillStyle = "#b8c4c9";
        ctx.fillRect(mx + size * 0.2, my - size * 0.1, size * 0.06, size * 0.1);
        ctx.fillStyle = "#2ec4b6";
        ctx.beginPath();
        ctx.ellipse(mx + size * 0.23, my - size * 0.1, size * 0.12, size * 0.08, 0, Math.PI, 0);
        ctx.fill();
      } else if (decor === "stalactite") {
        const sx = x + size * (0.3 + hash(gx * 3, gy) * 0.4);
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath();
        ctx.ellipse(sx + size * 0.06, y + size * 0.82, size * 0.2, size * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#20242e";
        ctx.beginPath();
        ctx.moveTo(sx - size * 0.17, y);
        ctx.lineTo(sx + size * 0.17, y);
        ctx.lineTo(sx + size * 0.03, y + size * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(170,200,220,0.35)";
        ctx.lineWidth = Math.max(1, size * 0.03);
        ctx.beginPath();
        ctx.moveTo(sx + size * 0.1, y + size * 0.04);
        ctx.lineTo(sx + size * 0.03, y + size * 0.58);
        ctx.stroke();
      }
    }
  } else if (t === "caveRock") {
    // solid cave wall: chunky stone blocks with seams, lit south face
    // where it meets the floor so pillars/border read with volume
    speckle(ctx, x, y, size, gx, gy, ["#333945", "#1c2029", "#3d4452"], 6);
    ctx.strokeStyle = "rgba(10,12,18,0.7)";
    ctx.lineWidth = Math.max(1.2, size * 0.04);
    const seamY = 0.38 + hash(gx * 3, gy * 7) * 0.24;
    ctx.beginPath();
    ctx.moveTo(x, y + seamY * size);
    ctx.lineTo(x + size + 1, y + seamY * size);
    const seamX = 0.3 + hash(gx * 7, gy * 3) * 0.4;
    ctx.moveTo(x + seamX * size, y);
    ctx.lineTo(x + seamX * size, y + seamY * size);
    ctx.moveTo(x + (1 - seamX) * size, y + seamY * size);
    ctx.lineTo(x + (1 - seamX) * size, y + size + 1);
    ctx.stroke();
    ctx.fillStyle = "rgba(200,225,240,0.10)";
    ctx.fillRect(x, y, size + 1, Math.max(1.5, size * 0.06));
    if (terrainAt(gx, gy + 1) !== "caveRock") {
      // lit wall face + shadow lip on the floor side
      ctx.fillStyle = "#454d5e";
      ctx.fillRect(x, y + size - Math.max(2.5, size * 0.16), size + 1, Math.max(2.5, size * 0.16));
      ctx.fillStyle = "rgba(190,225,245,0.28)";
      ctx.fillRect(x, y + size - Math.max(2.5, size * 0.16), size + 1, Math.max(1.2, size * 0.045));
    }
    if (terrainAt(gx + 1, gy) !== "caveRock") {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(x + size - Math.max(2, size * 0.09), y, Math.max(2, size * 0.09), size + 1);
    }
  } else if (t === "lava") {
    // lava pool: molten orange, dark crust plates drifting, white-hot
    // spots pulsing, basalt rim where it meets the shore
    for (let i = 0; i < 3; i++) {
      const hx = 0.2 + hash(gx * 7 + i, gy * 3) * 0.6;
      const hy = 0.22 + hash(gx * 3, gy * 7 + i) * 0.56;
      ctx.fillStyle = i % 2 ? "#8e2f12" : "#6e2410";
      ctx.beginPath();
      ctx.ellipse(
        x + (hx + 0.03 * Math.sin(time * 0.5 + i * 2 + gx)) * size,
        y + hy * size, size * (0.16 + hash(gx + i, gy) * 0.1), size * 0.1,
        hash(gx, gy + i) * 1.2, 0, Math.PI * 2,
      );
      ctx.fill();
    }
    for (let i = 0; i < 2; i++) {
      const pulse = 0.55 + 0.4 * Math.sin(time * 2.6 + gx * 2.4 + gy * 1.8 + i * 3.1);
      ctx.fillStyle = `rgba(255,224,120,${pulse})`;
      const hx = 0.3 + hash(gx * 5 + i, gy * 11) * 0.42;
      const hy = 0.3 + hash(gx * 11, gy * 5 + i) * 0.42;
      ctx.beginPath();
      ctx.ellipse(x + hx * size, y + hy * size, size * 0.13, size * 0.07, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (hash(gx * 5, gy * 9) > 0.7) {
      const bub = 0.5 + 0.5 * Math.sin(time * 2.2 + gx * 3 + gy * 5);
      ctx.strokeStyle = `rgba(255,200,110,${0.3 + bub * 0.45})`;
      ctx.lineWidth = Math.max(1.2, size * 0.04);
      ctx.beginPath();
      ctx.arc(x + size * 0.64, y + size * 0.62, size * (0.05 + bub * 0.07), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(38,26,22,0.85)";
    const rim = Math.max(2, size * 0.1);
    if (terrainAt(gx, gy - 1) !== "lava") ctx.fillRect(x, y, size + 1, rim);
    if (terrainAt(gx, gy + 1) !== "lava") ctx.fillRect(x, y + size - rim, size + 1, rim);
    if (terrainAt(gx - 1, gy) !== "lava") ctx.fillRect(x, y, rim, size + 1);
    if (terrainAt(gx + 1, gy) !== "lava") ctx.fillRect(x + size - rim, y, rim, size + 1);
  } else if (t === "caveCrystal") {
    // glowing crystal cluster: cyan + violet shards on dark stone,
    // soft halo — this is the cave's gentle light source
    speckle(ctx, x, y, size, gx, gy, ["#454c5c", "#262b36"], 5);
    const pulse = 0.2 + 0.09 * Math.sin(time * 2.2 + gx * 1.9 + gy * 1.3);
    const halo = ctx.createRadialGradient(x + size / 2, y + size / 2, 1, x + size / 2, y + size / 2, size * 0.62);
    halo.addColorStop(0, `rgba(74,232,216,${pulse})`);
    halo.addColorStop(1, "rgba(74,232,216,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(x - size * 0.12, y - size * 0.12, size * 1.24, size * 1.24);
    for (let i = 0; i < 5; i++) {
      const hx = 0.2 + hash(gx * 7 + i, gy * 3) * 0.6;
      const hy = 0.42 + hash(gx * 3, gy * 7 + i) * 0.42;
      const hh = size * (0.3 + hash(gx + i, gy) * 0.34);
      const violet = hash(gx * 13 + i, gy * 17) > 0.55;
      ctx.fillStyle = violet ? (i % 2 ? "#b49af5" : "#8a6ee8") : (i % 2 ? "#a8f5ec" : "#35d6c4");
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size + size * 0.1, y + hy * size);
      ctx.lineTo(x + hx * size - size * 0.1, y + hy * size);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = Math.max(1, size * 0.028);
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size, y + hy * size);
      ctx.stroke();
    }
  } else if (t === "obsidian") {
    // obsidian: near-black violet glass shards with bright edges
    speckle(ctx, x, y, size, gx, gy, ["#3d3350", "#1e1828"], 5);
    for (let i = 0; i < 5; i++) {
      const hx = 0.2 + hash(gx * 7 + i, gy * 3) * 0.6;
      const hy = 0.4 + hash(gx * 3, gy * 7 + i) * 0.44;
      const hh = size * (0.26 + hash(gx + i, gy) * 0.3);
      ctx.fillStyle = i % 2 ? "#463a5e" : "#2e2440";
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size + size * 0.11, y + hy * size);
      ctx.lineTo(x + hx * size - size * 0.11, y + hy * size);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(196,170,255,0.8)";
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size + size * 0.11, y + hy * size);
      ctx.stroke();
    }
  } else if (t === "moonGround") {
    // poeira lunar: cinza-azulado com grão fino, pedrinhas e crateras
    // rasas (decor) — legível, nunca preto
    speckle(ctx, x, y, size, gx, gy, ["#b2b8c2", "#7e8492", "#c0c6d0", "#6e7482"], 8);
    if (size >= 12) {
      const decor = moonDecorAt(gx, gy);
      if (decor === "crater") {
        const cx = x + size * (0.35 + hash(gx * 3, gy) * 0.3);
        const cy = y + size * (0.4 + hash(gx, gy * 3) * 0.28);
        ctx.fillStyle = "rgba(90,96,110,0.55)";
        ctx.beginPath();
        ctx.ellipse(cx, cy, size * 0.34, size * 0.24, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(66,72,86,0.6)";
        ctx.beginPath();
        ctx.ellipse(cx, cy + size * 0.03, size * 0.24, size * 0.16, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(226,232,242,0.75)";
        ctx.lineWidth = Math.max(1.4, size * 0.045);
        ctx.beginPath();
        ctx.ellipse(cx, cy, size * 0.34, size * 0.24, 0.2, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      } else if (decor === "pebbles") {
        for (let i = 0; i < 3; i++) {
          const px = x + size * (0.22 + hash(gx * 7 + i, gy * 3) * 0.56);
          const py = y + size * (0.3 + hash(gx * 3, gy * 7 + i) * 0.46);
          const r = size * (0.06 + hash(gx + i, gy) * 0.05);
          ctx.fillStyle = "rgba(40,44,54,0.35)";
          ctx.beginPath();
          ctx.ellipse(px + r * 0.3, py + r * 0.5, r, r * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = i % 2 ? "#7d8494" : "#8d94a4";
          ctx.beginPath();
          ctx.ellipse(px, py, r, r * 0.72, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.5)";
          ctx.fillRect(px - r * 0.5, py - r * 0.55, r * 0.7, Math.max(1, r * 0.28));
        }
      } else if (decor === "sparkle") {
        const tw = 0.35 + 0.4 * Math.sin(time * 2 + gx * 2.6 + gy * 1.9);
        ctx.fillStyle = `rgba(255,255,255,${tw})`;
        const sx = x + size * (0.3 + hash(gx * 5, gy * 7) * 0.4);
        const sy = y + size * (0.28 + hash(gx * 7, gy * 5) * 0.4);
        const r = Math.max(1.8, size * 0.06);
        ctx.beginPath();
        ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r * 0.35, sy); ctx.lineTo(sx, sy + r); ctx.lineTo(sx - r * 0.35, sy);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (t === "moonRock") {
    // rocha lunar sólida: blocos cinza-escuros com junta e face sul clara
    speckle(ctx, x, y, size, gx, gy, ["#767d8c", "#434854", "#858d9c"], 6);
    ctx.strokeStyle = "rgba(24,28,38,0.65)";
    ctx.lineWidth = Math.max(1.2, size * 0.04);
    const seamY = 0.4 + hash(gx * 3, gy * 7) * 0.22;
    ctx.beginPath();
    ctx.moveTo(x, y + seamY * size);
    ctx.lineTo(x + size + 1, y + seamY * size);
    const seamX = 0.32 + hash(gx * 7, gy * 3) * 0.36;
    ctx.moveTo(x + seamX * size, y);
    ctx.lineTo(x + seamX * size, y + seamY * size);
    ctx.stroke();
    ctx.fillStyle = "rgba(240,246,255,0.35)";
    ctx.fillRect(x, y, size + 1, Math.max(1.5, size * 0.07));
    if (terrainAt(gx, gy + 1) !== "moonRock") {
      ctx.fillStyle = "#8d94a4";
      ctx.fillRect(x, y + size - Math.max(2.5, size * 0.16), size + 1, Math.max(2.5, size * 0.16));
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(x, y + size - Math.max(2.5, size * 0.16), size + 1, Math.max(1.2, size * 0.045));
    }
  } else if (t === "regolith") {
    // regolito: montinhos de poeira pálida com brilho de vidro
    speckle(ctx, x, y, size, gx, gy, ["#dde2ea", "#a8aebc", "#eef1f6"], 7);
    for (let i = 0; i < 3; i++) {
      const hx = 0.24 + hash(gx * 7 + i, gy * 3) * 0.52;
      const hy = 0.36 + hash(gx * 3, gy * 7 + i) * 0.4;
      ctx.fillStyle = i % 2 ? "#d4dae4" : "#c9cfda";
      ctx.beginPath();
      ctx.ellipse(x + hx * size, y + hy * size, size * 0.24, size * 0.12, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath();
      ctx.ellipse(x + hx * size - size * 0.05, y + hy * size - size * 0.045, size * 0.12, size * 0.05, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    const tw = 0.4 + 0.35 * Math.sin(time * 2.4 + gx * 2.2 + gy * 1.6);
    ctx.fillStyle = `rgba(190,240,255,${tw})`;
    ctx.fillRect(x + size * 0.66, y + size * 0.26, Math.max(2, size * 0.07), Math.max(2, size * 0.07));
  } else if (t === "ilmenite") {
    // ilmenita: cristais metálicos escuros com brilho violeta (titânio)
    speckle(ctx, x, y, size, gx, gy, ["#8a8494", "#4c4654"], 5);
    for (let i = 0; i < 5; i++) {
      const hx = 0.2 + hash(gx * 7 + i, gy * 3) * 0.6;
      const hy = 0.42 + hash(gx * 3, gy * 7 + i) * 0.42;
      const hh = size * (0.26 + hash(gx + i, gy) * 0.3);
      ctx.fillStyle = i % 2 ? "#5a5266" : "#3e3848";
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size + size * 0.1, y + hy * size);
      ctx.lineTo(x + hx * size - size * 0.1, y + hy * size);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(196,170,255,0.85)";
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size + size * 0.1, y + hy * size);
      ctx.stroke();
    }
  } else if (t === "helium3") {
    // hélio-3: poeira dourada brilhando devagar nos cantos da Lua
    speckle(ctx, x, y, size, gx, gy, ["#c9c0aa", "#8d8676"], 6);
    const pulse = 0.22 + 0.13 * Math.sin(time * 1.8 + gx * 1.7 + gy * 1.2);
    const halo = ctx.createRadialGradient(x + size / 2, y + size / 2, 1, x + size / 2, y + size / 2, size * 0.62);
    halo.addColorStop(0, `rgba(255,214,90,${pulse})`);
    halo.addColorStop(1, "rgba(255,214,90,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(x - size * 0.12, y - size * 0.12, size * 1.24, size * 1.24);
    for (let i = 0; i < 6; i++) {
      const hx = 0.18 + hash(gx * 7 + i, gy * 3) * 0.64;
      const hy = 0.2 + hash(gx * 3, gy * 7 + i) * 0.6;
      const r = size * (0.07 + hash(gx + i, gy + i) * 0.06);
      ctx.fillStyle = i % 2 ? "#ffd94a" : "#f2b83c";
      ctx.beginPath();
      ctx.arc(x + hx * size, y + hy * size, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,240,0.9)";
      ctx.fillRect(x + hx * size - r * 0.4, y + hy * size - r * 0.6, r * 0.55, Math.max(1, r * 0.3));
    }
  } else if (t === "ocean") {
    // oceano: turquesa com ondas brancas andando e espuma na margem
    for (let i = 0; i < 3; i++) {
      const wy = 0.2 + i * 0.3 + 0.05 * Math.sin(time * 1.5 + gx * 0.8 + i * 2.2);
      const wx = 0.08 + 0.08 * Math.sin(time * 0.9 + gy * 1.1 + i * 1.7);
      const shimmer = 0.3 + 0.22 * Math.sin(time * 1.9 + gx * 1.4 + gy * 2 + i * 2.6);
      ctx.fillStyle = `rgba(220,248,255,${shimmer})`;
      ctx.beginPath();
      ctx.ellipse(x + size * (wx + 0.26), y + size * wy, size * 0.26, Math.max(1.6, size * 0.045), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    speckle(ctx, x, y, size, gx, gy, ["#2a96c2", "#166e96"], 4);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    const rim = Math.max(2, size * 0.1);
    if (terrainAt(gx, gy - 1) !== "ocean") ctx.fillRect(x, y, size + 1, rim);
    if (terrainAt(gx, gy + 1) !== "ocean") ctx.fillRect(x, y + size - rim, size + 1, rim);
    if (terrainAt(gx - 1, gy) !== "ocean") ctx.fillRect(x, y, rim, size + 1);
    if (terrainAt(gx + 1, gy) !== "ocean") ctx.fillRect(x + size - rim, y, rim, size + 1);
  } else if (t === "beachSand") {
    // areia molhada da margem: clara, com conchinhas e espuma na beira
    speckle(ctx, x, y, size, gx, gy, ["#fff6d8", "#e0c88e"], 6);
    if (size >= 12) {
      const decor = beachDecorAt(gx, gy);
      if (decor === "shell") {
        const sx = x + size * (0.34 + hash(gx * 3, gy) * 0.32);
        const sy = y + size * (0.42 + hash(gx, gy * 3) * 0.3);
        ctx.fillStyle = "#f5c9d4";
        ctx.beginPath();
        ctx.ellipse(sx, sy, size * 0.17, size * 0.13, 0.3, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = "rgba(200,120,145,0.8)";
        ctx.lineWidth = Math.max(1, size * 0.03);
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + i * size * 0.11, sy - size * 0.12);
          ctx.stroke();
        }
      } else if (decor === "starfish") {
        const sx = x + size * (0.36 + hash(gx * 5, gy) * 0.28);
        const sy = y + size * (0.4 + hash(gx, gy * 5) * 0.28);
        ctx.fillStyle = "#f08a4a";
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          const r = i % 2 === 0 ? size * 0.2 : size * 0.09;
          const px = sx + Math.cos(a) * r;
          const py = sy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#ffd9a8";
        ctx.beginPath();
        ctx.arc(sx, sy, size * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    const rim = Math.max(2, size * 0.09);
    if (terrainAt(gx, gy - 1) === "ocean") ctx.fillRect(x, y, size + 1, rim);
    if (terrainAt(gx, gy + 1) === "ocean") ctx.fillRect(x, y + size - rim, size + 1, rim);
    if (terrainAt(gx - 1, gy) === "ocean") ctx.fillRect(x, y, rim, size + 1);
    if (terrainAt(gx + 1, gy) === "ocean") ctx.fillRect(x + size - rim, y, rim, size + 1);
  } else if (t === "palmWood") {
    // palmeiral: troncos curvos dourados com copas verdes e cocos
    speckle(ctx, x, y, size, gx, gy, ["#8fc97a", "#5d9448"], 5);
    for (let i = 0; i < 3; i++) {
      const bx = x + size * (0.26 + hash(gx * 7 + i, gy * 3) * 0.48);
      const by = y + size * (0.78 + hash(gx * 3, gy * 7 + i) * 0.12);
      const lean = (hash(gx + i * 3, gy) - 0.5) * size * 0.3;
      const topX = bx + lean;
      const topY = by - size * (0.52 + hash(gx + i, gy + i) * 0.14);
      ctx.strokeStyle = "#a8793c";
      ctx.lineWidth = Math.max(2.4, size * 0.09);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + lean * 0.3, (by + topY) / 2, topX, topY);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,230,180,0.55)";
      ctx.lineWidth = Math.max(1.2, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(bx - size * 0.02, by);
      ctx.quadraticCurveTo(bx + lean * 0.3 - size * 0.02, (by + topY) / 2, topX - size * 0.02, topY);
      ctx.stroke();
      const sway = Math.sin(time * 1.4 + gx * 1.3 + gy + i * 2) * size * 0.03;
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2 + hash(gx + i, gy) * 1.5;
        ctx.strokeStyle = f % 2 ? "#2f8e4a" : "#3aa85c";
        ctx.lineWidth = Math.max(2, size * 0.065);
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * size * 0.24 + sway, topY + Math.sin(a) * size * 0.14 - size * 0.08,
          topX + Math.cos(a) * size * 0.36 + sway, topY + Math.sin(a) * size * 0.2 + size * 0.05,
        );
        ctx.stroke();
      }
      ctx.fillStyle = "#7a5a2e";
      ctx.beginPath();
      ctx.arc(topX - size * 0.06, topY + size * 0.06, size * 0.055, 0, Math.PI * 2);
      ctx.arc(topX + size * 0.07, topY + size * 0.08, size * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (t === "salt") {
    // salina: crosta branca brilhando com poçinhas turquesa
    speckle(ctx, x, y, size, gx, gy, ["#ffffff", "#c9d8d2"], 7);
    for (let i = 0; i < 2; i++) {
      const hx = 0.28 + hash(gx * 7 + i, gy * 3) * 0.44;
      const hy = 0.32 + hash(gx * 3, gy * 7 + i) * 0.4;
      ctx.fillStyle = "rgba(90,200,220,0.55)";
      ctx.beginPath();
      ctx.ellipse(x + hx * size, y + hy * size, size * 0.2, size * 0.11, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.ellipse(x + hx * size - size * 0.06, y + hy * size - size * 0.04, size * 0.09, size * 0.04, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    const tw = 0.45 + 0.4 * Math.sin(time * 2.6 + gx * 2.8 + gy * 2.1);
    ctx.fillStyle = `rgba(255,255,255,${tw})`;
    ctx.fillRect(x + size * 0.7, y + size * 0.22, Math.max(2, size * 0.08), Math.max(2, size * 0.08));
  } else if (t === "pearl") {
    // banco de pérolas: conchas abertas com pérola rosada brilhando
    speckle(ctx, x, y, size, gx, gy, ["#bfe6d8", "#7fb8a2"], 5);
    for (let i = 0; i < 3; i++) {
      const sx = x + size * (0.26 + hash(gx * 7 + i, gy * 3) * 0.48);
      const sy = y + size * (0.4 + hash(gx * 3, gy * 7 + i) * 0.4);
      ctx.fillStyle = "#e8a8bc";
      ctx.beginPath();
      ctx.ellipse(sx, sy, size * 0.17, size * 0.12, 0.2, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#c97a96";
      ctx.beginPath();
      ctx.ellipse(sx, sy + size * 0.03, size * 0.17, size * 0.1, 0.2, 0, Math.PI);
      ctx.fill();
      const pulse = 0.5 + 0.35 * Math.sin(time * 2 + gx * 2 + gy + i * 2.4);
      ctx.fillStyle = `rgba(255,240,246,${0.75 + pulse * 0.25})`;
      ctx.beginPath();
      ctx.arc(sx, sy - size * 0.02, size * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillRect(sx - size * 0.035, sy - size * 0.075, Math.max(1.6, size * 0.04), Math.max(1.6, size * 0.04));
    }
  } else if (t === "coral") {
    // recife de coral: galhos rosa/laranja/violeta com pontas claras
    speckle(ctx, x, y, size, gx, gy, ["#9ad4c2", "#5d9e8a"], 5);
    const colors = ["#f2789f", "#f08a4a", "#b478e8"];
    for (let i = 0; i < 4; i++) {
      const bx = x + size * (0.22 + hash(gx * 7 + i, gy * 3) * 0.56);
      const by = y + size * (0.8 + hash(gx * 3, gy * 7 + i) * 0.1);
      const hh = size * (0.34 + hash(gx + i, gy) * 0.24);
      const sway = Math.sin(time * 1.6 + gx * 1.8 + i * 2.2) * size * 0.025;
      ctx.strokeStyle = colors[i % colors.length] ?? "#f2789f";
      ctx.lineWidth = Math.max(2.4, size * 0.085);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + sway, by - hh * 0.55, bx + sway * 1.6, by - hh);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.8, size * 0.06);
      ctx.beginPath();
      ctx.moveTo(bx, by - hh * 0.45);
      ctx.quadraticCurveTo(bx - size * 0.12, by - hh * 0.62, bx - size * 0.17 + sway, by - hh * 0.8);
      ctx.moveTo(bx, by - hh * 0.6);
      ctx.quadraticCurveTo(bx + size * 0.11, by - hh * 0.75, bx + size * 0.16 + sway, by - hh * 0.92);
      ctx.stroke();
      ctx.fillStyle = "#ffe8f0";
      ctx.beginPath();
      ctx.arc(bx + sway * 1.6, by - hh, size * 0.045, 0, Math.PI * 2);
      ctx.arc(bx - size * 0.17 + sway, by - hh * 0.8, size * 0.038, 0, Math.PI * 2);
      ctx.arc(bx + size * 0.16 + sway, by - hh * 0.92, size * 0.038, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (t === "grass") { speckle(ctx, x, y, size, gx, gy, beachTheme ? ["#8fd86a", "#5da844", "#7cc95c"] : ["#6cbf4a", "#478c2e", "#63b544"]); }
  else if (t === "dirt") speckle(ctx, x, y, size, gx, gy, ["#a06a3c", "#6e4525"]);
  else if (t === "sand") speckle(ctx, x, y, size, gx, gy, ["#efd794", "#d4b45e"], 5);
  else if (t === "snow") speckle(ctx, x, y, size, gx, gy, ["#ffffff", "#dbe7ef"], 5);
  else if (t === "water" && biomeAt(gx, gy) === "snow") {
    // frozen lake: pale ice sheet with cracks and snow patches (decorative;
    // the pump still drinks from the shore as usual)
    ctx.fillStyle = "#d8f0f8";
    ctx.fillRect(x, y, size + 1, size + 1);
    speckle(ctx, x, y, size, gx, gy, ["#ffffff", "#bfe4f2"], 4);
    ctx.strokeStyle = "rgba(120,180,210,0.65)";
    ctx.lineWidth = Math.max(1, size * 0.03);
    for (let i = 0; i < 2; i++) {
      const hx = 0.15 + hash(gx * 13 + i, gy * 7) * 0.5;
      const hy = 0.2 + hash(gx * 7, gy * 13 + i) * 0.55;
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size);
      ctx.lineTo(x + (hx + 0.22) * size, y + (hy + 0.1) * size);
      ctx.lineTo(x + (hx + 0.34) * size, y + (hy - 0.06) * size);
      ctx.stroke();
    }
  } else if (t === "water") {
    // lake water: two soft wave lines drifting, sandy foam rim at the shore
    for (let i = 0; i < 2; i++) {
      const shimmer = 0.22 + 0.18 * Math.sin(time * 1.6 + gx * 1.3 + gy * 2.1 + i * 2.4);
      ctx.fillStyle = caveTheme ? `rgba(140,240,230,${shimmer + 0.08})` : `rgba(190,225,255,${shimmer})`;
      const wy = 0.28 + i * 0.38 + 0.07 * Math.sin(time * 1.3 + gx * 0.9 + i * 3);
      const wx = 0.12 + 0.1 * Math.sin(time * 0.7 + gy + i * 2);
      ctx.fillRect(x + size * wx, y + size * wy, size * 0.42, Math.max(2, size * 0.07));
    }
    ctx.fillStyle = caveTheme ? "rgba(120,135,155,0.6)" : "rgba(240,230,190,0.55)";
    const rim = Math.max(2, size * 0.09);
    if (terrainAt(gx, gy - 1) !== "water") ctx.fillRect(x, y, size + 1, rim);
    if (terrainAt(gx, gy + 1) !== "water") ctx.fillRect(x, y + size - rim, size + 1, rim);
    if (terrainAt(gx - 1, gy) !== "water") ctx.fillRect(x, y, rim, size + 1);
    if (terrainAt(gx + 1, gy) !== "water") ctx.fillRect(x + size - rim, y, rim, size + 1);
  } else if (t === "oilLake") {
    // oil lake: near-black glossy surface, slow rainbow sheen bands,
    // dark tarry rim where it meets the shore, occasional bubble
    for (let i = 0; i < 2; i++) {
      const sheen = 0.16 + 0.13 * Math.sin(time * 0.9 + gx * 0.8 + gy * 1.4 + i * 2.8);
      ctx.fillStyle = i === 0 ? `rgba(130,95,210,${sheen})` : `rgba(70,170,190,${sheen * 0.8})`;
      const sy = 0.24 + i * 0.42 + 0.05 * Math.sin(time * 0.8 + gx + i * 2);
      ctx.beginPath();
      ctx.ellipse(x + size * 0.5, y + size * sy, size * 0.34, size * 0.1, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    if (hash(gx * 5, gy * 9) > 0.82) {
      const bub = 0.5 + 0.5 * Math.sin(time * 1.8 + gx * 3 + gy * 5);
      ctx.strokeStyle = `rgba(220,200,255,${0.25 + bub * 0.35})`;
      ctx.lineWidth = Math.max(1.2, size * 0.035);
      ctx.beginPath();
      ctx.arc(x + size * 0.62, y + size * 0.6, size * (0.05 + bub * 0.06), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(58,42,26,0.65)";
    const rim = Math.max(2, size * 0.09);
    if (terrainAt(gx, gy - 1) !== "oilLake") ctx.fillRect(x, y, size + 1, rim);
    if (terrainAt(gx, gy + 1) !== "oilLake") ctx.fillRect(x, y + size - rim, size + 1, rim);
    if (terrainAt(gx - 1, gy) !== "oilLake") ctx.fillRect(x, y, rim, size + 1);
    if (terrainAt(gx + 1, gy) !== "oilLake") ctx.fillRect(x + size - rim, y, rim, size + 1);
  } else {
    // speckle in the surface's own tones: the generic grey read as
    // dirt on ice, sand nodes, crystals and the pale new ores
    const tones: Partial<Record<string, string[]>> = {
      ice: ["#ffffff", "#a8d8ec"],
      sandNode: ["#fff6d8", "#d4b45e"],
      bauxite: ["#b57a5c", "#7d4f38"],
      lithium: ["#efe6b8", "#b3a05e"],
      sulfur: ["#a68f52", "#6e5f36"],
      energyCrystal: ["#9adfe8", "#5c7480"],
      exoticMatter: ["#6a4a86", "#33254a"],
      tree: ["#478c2e", "#63b544"],
    };
    speckle(ctx, x, y, size, gx, gy, tones[t] ?? ["#5f5f66", "#9a9aa2"], 5);
  }

  if (t === "waterWell") {
    // blue well: stone ring + bright water with ripples
    ctx.fillStyle = "#7d7d84";
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2e7fd6";
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * 0.33, 0, Math.PI * 2);
    ctx.fill();
    const rip = 0.12 + 0.08 * Math.sin(time * 2 + gx * 2 + gy);
    ctx.strokeStyle = "rgba(200,235,255,0.85)";
    ctx.lineWidth = Math.max(1.5, size * 0.04);
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * rip, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillRect(x + size * 0.32, y + size * 0.3, size * 0.16, Math.max(2, size * 0.05));
  }
  if (t === "oil") {
    // glossy black pool with a slow rainbow sheen
    ctx.fillStyle = "#17171c";
    ctx.beginPath();
    ctx.ellipse(x + size / 2, y + size / 2, size * 0.4, size * 0.32, 0.4, 0, Math.PI * 2);
    ctx.fill();
    const sheen = 0.25 + 0.2 * Math.sin(time * 1.2 + gx + gy);
    ctx.fillStyle = `rgba(120,90,200,${sheen})`;
    ctx.beginPath();
    ctx.ellipse(x + size * 0.4, y + size * 0.42, size * 0.2, size * 0.1, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillRect(x + size * 0.3, y + size * 0.3, size * 0.14, Math.max(2, size * 0.05));
  }
  if (t === "energyCrystal" || t === "exoticMatter") {
    const main = t === "energyCrystal" ? "#3ad6e8" : "#e85ad0";
    const soft = t === "energyCrystal" ? "#b8f4fc" : "#f5b8ec";
    for (let i = 0; i < 4; i++) {
      const hx = 0.22 + hash(gx * 7 + i, gy * 3) * 0.56;
      const hy = 0.3 + hash(gx * 3, gy * 7 + i) * 0.45;
      const hh = size * (0.22 + hash(gx + i, gy) * 0.2);
      ctx.fillStyle = i % 2 ? soft : main;
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size + size * 0.09, y + hy * size);
      ctx.lineTo(x + hx * size - size * 0.09, y + hy * size);
      ctx.closePath();
      ctx.fill();
    }
    const glow = 0.18 + 0.12 * Math.sin(time * 2.4 + gx * 2 + gy);
    ctx.fillStyle = t === "energyCrystal" ? `rgba(58,214,232,${glow})` : `rgba(232,90,208,${glow})`;
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  if (t === "ice") {
    // ice deposit: pale blue blocks with white tops and a soft sparkle
    for (let i = 0; i < 5; i++) {
      const hx = 0.14 + hash(gx * 7 + i, gy * 3) * 0.6;
      const hy = 0.2 + hash(gx * 3, gy * 7 + i) * 0.55;
      const bw = size * (0.2 + hash(gx + i, gy) * 0.14);
      ctx.fillStyle = i % 2 ? "#9fd4ec" : "#bfe8f5";
      ctx.fillRect(x + hx * size - bw / 2, y + hy * size - bw / 2, bw, bw * 0.85);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(x + hx * size - bw / 2, y + hy * size - bw / 2, bw, bw * 0.28);
    }
    const sparkle = 0.35 + 0.3 * Math.sin(time * 2.2 + gx * 2.4 + gy * 1.7);
    ctx.fillStyle = `rgba(255,255,255,${sparkle})`;
    ctx.fillRect(x + size * 0.68, y + size * 0.24, Math.max(2, size * 0.07), Math.max(2, size * 0.07));
  }
  if (t === "sandNode") {
    // sand deposit: pale dunes with a sparkle, reads apart from desert floor
    for (let i = 0; i < 3; i++) {
      const hx = 0.24 + hash(gx * 7 + i, gy * 3) * 0.5;
      const hy = 0.34 + hash(gx * 3, gy * 7 + i) * 0.4;
      ctx.fillStyle = i % 2 ? "#f5e6b0" : "#ecd28a";
      ctx.beginPath();
      ctx.ellipse(x + hx * size, y + hy * size, size * 0.26, size * 0.13, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    speckle(ctx, x, y, size, gx, gy, ["#fff6d8", "#d4b45e"], 6);
  }
  if (t === "bauxite") {
    // reddish aluminium ore: rusty lumps with pale speckles
    ctx.fillStyle = "#8e4630";
    for (let i = 0; i < 5; i++) {
      const ox = x + size * (0.22 + hash(gx * 3 + i, gy) * 0.56);
      const oy = y + size * (0.24 + hash(gx, gy * 3 + i) * 0.52);
      const r = size * (0.11 + hash(gx + i, gy + i) * 0.08);
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d98a63";
      ctx.beginPath();
      ctx.arc(ox - r * 0.3, oy - r * 0.3, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#8e4630";
    }
  } else if (t === "lithium") {
    // pale yellow-white lithium crystals
    for (let i = 0; i < 4; i++) {
      const ox = x + size * (0.24 + hash(gx * 5 + i, gy) * 0.52);
      const oy = y + size * (0.26 + hash(gx, gy * 5 + i) * 0.48);
      const r = size * (0.1 + hash(gx + i * 2, gy + i) * 0.07);
      ctx.fillStyle = "#efe6b8";
      ctx.beginPath();
      ctx.moveTo(ox, oy - r * 1.3);
      ctx.lineTo(ox + r, oy);
      ctx.lineTo(ox, oy + r * 1.3);
      ctx.lineTo(ox - r, oy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#b3a05e";
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.stroke();
    }
  } else if (t === "sulfur") {
    // sulfur deposit: bright yellow crystals on dull rock
    for (let i = 0; i < 6; i++) {
      const hx = 0.16 + hash(gx * 7 + i, gy * 3) * 0.64;
      const hy = 0.2 + hash(gx * 3, gy * 7 + i) * 0.6;
      const hh = size * (0.14 + hash(gx + i, gy) * 0.16);
      ctx.fillStyle = i % 2 ? "#f2d13c" : "#e8b81f";
      ctx.beginPath();
      ctx.moveTo(x + hx * size, y + hy * size - hh);
      ctx.lineTo(x + hx * size + size * 0.08, y + hy * size);
      ctx.lineTo(x + hx * size - size * 0.08, y + hy * size);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (t === "ironOre" || t === "copperOre" || t === "coal" || t === "quartz" || t === "goldOre" || t === "titaniumOre" || t === "uraniumOre") {
    const nugget = t === "ironOre" ? "#eda96e" : t === "copperOre" ? "#f08a3c" : t === "quartz" ? "#f6f2ff" : t === "goldOre" ? "#ffd94a" : t === "titaniumOre" ? "#eef6fb" : t === "uraniumOre" ? "#84e86e" : "#1e1e23";
    const nugget2 = t === "ironOre" ? "#c97a3f" : t === "copperOre" ? "#35b8a4" : t === "quartz" ? "#a892ec" : t === "goldOre" ? "#d9a91f" : t === "titaniumOre" ? "#8fd0e8" : t === "uraniumOre" ? "#2f8e26" : "#34343c";
    const r = size * 0.21;
    for (let i = 0; i < 6; i++) {
      const hx = 0.16 + hash(gx * 7 + i, gy * 3) * 0.64;
      const hy = 0.18 + hash(gx * 3, gy * 7 + i) * 0.64;
      const nx = x + hx * size - r / 2;
      const ny = y + hy * size - r / 2;
      // soft drop shadow + pale top face: the nugget lifts off the rock
      // instead of blending into it (also reads under the night veil)
      ctx.fillStyle = "rgba(30,24,16,0.38)";
      ctx.fillRect(nx + r * 0.14, ny + r * 0.16, r, r * 0.85);
      ctx.fillStyle = i % 2 ? nugget2 : nugget;
      ctx.fillRect(nx, ny, r, r * 0.85);
      ctx.fillStyle = "rgba(255,255,255,0.32)";
      ctx.fillRect(nx, ny, r, Math.max(1, r * 0.24));
    }
    // subtle rim where the vein meets other terrain: the patch edge
    // stays defined at any zoom without a hard outline
    ctx.fillStyle = "rgba(42,34,22,0.30)";
    const rim = Math.max(1.5, size * 0.055);
    if (terrainAt(gx, gy - 1) !== t) ctx.fillRect(x, y, size + 1, rim);
    if (terrainAt(gx, gy + 1) !== t) ctx.fillRect(x, y + size - rim, size + 1, rim);
    if (terrainAt(gx - 1, gy) !== t) ctx.fillRect(x, y, rim, size + 1);
    if (terrainAt(gx + 1, gy) !== t) ctx.fillRect(x + size - rim, y, rim, size + 1);
  }
  if (t === "tree") {
    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(cx + size * 0.08, cy + size * 0.16, size * 0.36, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6e4525";
    ctx.fillRect(cx - size * 0.06, cy + size * 0.1, size * 0.12, size * 0.24);
    const greens = ["#2f7a26", "#388c2d", "#2a6e21", "#419c34"];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + hash(gx, gy) * 2;
      const rr = i === 8 ? 0 : size * 0.22;
      ctx.fillStyle = greens[i % greens.length] ?? "#2f7a26";
      const s2 = size * (i === 8 ? 0.42 : 0.34);
      ctx.fillRect(cx + Math.cos(a) * rr - s2 / 2, cy - size * 0.04 + Math.sin(a) * rr * 0.9 - s2 / 2, s2, s2);
    }
  }
}

/** Building kinds that can absorb belt items (junction overflow targets). */
const BELT_ACCEPTING: ReadonlySet<string> = new Set([
  "furnace", "constructor", "assembler", "advancedAssembler", "particleAccelerator", "crusher", "arcFurnace", "generator",
  "fuelGenerator", "nuclearReactor", "fusionReactor", "voidGenerator",
  "dronePad", "delivery", "silo", "chest", "storageTerminal",
  "wasteStorage", "splitter", "merger",
]);

/** Curve geometry of a belt cell: when items enter from one side and
 *  leave perpendicular (and no straight input feeds the cell), the
 *  track bends as a quarter arc around the inside corner — centreline
 *  radius half a cell, tangent to the incoming lane at the entry edge
 *  and to the outgoing lane at the exit edge, band width identical to
 *  the straight track all the way round, so edge/rail arcs land
 *  exactly on the straight lane's edge/rail lines at the joint.
 *  Returns null for straight/junction cells. Shared by the detailed
 *  belt drawing and by item positioning, so items ride the same bend
 *  the player sees. Coordinates are cell units from the top-left. */
/** Sides of a belt cell that items ENTER from: neighbouring belts
 *  pointing into it, plus a neighbouring building that pushes items
 *  into it — a machine out of its arrow (splitter also sideways), a
 *  silo/central/unload station out of its arrow side, or a chest on
 *  any side the belt does not point back into (the chest feeds the
 *  belt, unless another belt already feeds the cell: a line merely
 *  passing beside a chest is not glued to it). This is what makes a
 *  ONE-block belt between a machine and a turning line bend and
 *  show its mouth on the machine instead of drawing straight past
 *  it. Returns entry side vectors (from the belt cell toward the
 *  feeder). */
export function beltEntrySides(
  beltMap: Map<number, Belt>,
  belt: Belt,
  buildingCells?: Map<number, Building>,
): Array<[number, number]> {
  const sides: Array<[number, number]> = [];
  let beltInputs = 0;
  for (let d = 0; d < 4; d++) {
    const [vx, vy] = DIR_VEC[d] ?? [0, 0];
    const nb = beltMap.get(nkey(belt.x - vx, belt.y - vy));
    if (nb && nb.dir === d) {
      beltInputs += 1;
      sides.push([-vx, -vy]);
    }
  }
  if (buildingCells) {
    const [dx, dy] = DIR_VEC[belt.dir] ?? [1, 0];
    for (let d = 0; d < 4; d++) {
      const [vx, vy] = DIR_VEC[d] ?? [0, 0];
      const nx = belt.x + vx;
      const ny = belt.y + vy;
      const b = buildingCells.get(nkey(nx, ny));
      if (!b) continue;
      // the building the belt exits INTO is its destination, even
      // when that side is also the machine's output side
      if (vx === dx && vy === dy) continue;
      if (sides.some(([sx, sy]) => sx === vx && sy === vy)) continue;
      const [bx, by] = DIR_VEC[b.dir] ?? [1, 0];
      let feeds = false;
      switch (b.kind) {
        case "chest":
          // belt leaves the chest (does not point back into it) and
          // no belt line already feeds this cell
          feeds = beltInputs === 0 && !(dx === vx && dy === vy);
          break;
        case "miner":
        case "furnace":
        case "constructor":
        case "assembler":
        case "advancedAssembler":
        case "particleAccelerator":
        case "crusher":
        case "arcFurnace":
        case "refinery":
        case "merger":
        case "dronePad":
          feeds = bx === -vx && by === -vy;
          break;
        case "splitter":
          feeds = (bx === -vx && by === -vy) || (by === -vx && -bx === -vy) || (-by === -vx && bx === -vy);
          break;
        case "silo": {
          const sx = b.dir === 0 ? b.x + 2 : b.dir === 2 ? b.x - 1 : b.x;
          const sy = b.dir === 1 ? b.y + 2 : b.dir === 3 ? b.y - 1 : b.y;
          feeds = sx === belt.x && sy === belt.y;
          break;
        }
        case "storageTerminal":
          feeds = Boolean(b.centralOutput) && b.x + bx === belt.x && b.y + by === belt.y;
          break;
        case "trainStation":
          feeds = b.trainMode === "unload" && b.x + bx === belt.x && b.y + by === belt.y;
          break;
        default:
          feeds = false;
      }
      if (feeds) sides.push([vx, vy]);
    }
  }
  return sides;
}

export function beltCurve(
  beltMap: Map<number, Belt>,
  belt: Belt,
  buildingCells?: Map<number, Building>,
): { entry: [number, number]; exit: [number, number] } | null {
  const [dx, dy] = DIR_VEC[belt.dir] ?? [1, 0];
  const entries = beltEntrySides(beltMap, belt, buildingCells);
  if (entries.length !== 1) return null;
  const entry = entries[0];
  if (!entry) return null;
  // straight input (entry behind the exit) or a feeder in front of
  // the exit: not a bend
  if (entry[0] * dx + entry[1] * dy !== 0) return null;
  return { entry, exit: [dx, dy] };
}

/** Point (and unit tangent) on a curve cell's arc at t, cell units.
 *  The arc turns around the inside corner (centre + (entry+exit)/2):
 *  radius vectors run from -exit (entry edge) to -entry (exit edge),
 *  swept at constant angular speed so items and chevrons keep the
 *  straight lanes' pace through the bend, never jumping at the joint. */
function beltCurvePoint(
  curve: { entry: [number, number]; exit: [number, number] },
  t: number,
): { x: number; y: number; tx: number; ty: number } {
  const [enx, eny] = curve.entry;
  const [exx, exy] = curve.exit;
  const ccx = 0.5 + (enx + exx) * 0.5;
  const ccy = 0.5 + (eny + exy) * 0.5;
  const a = (t * Math.PI) / 2;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  // radius direction: -exit at t=0 rotating to -entry at t=1
  const rx = -exx * cos - enx * sin;
  const ry = -exy * cos - eny * sin;
  return {
    x: ccx + rx * 0.5,
    y: ccy + ry * 0.5,
    // tangent: derivative direction, unit (entry heading -> exit heading)
    tx: exx * sin - enx * cos,
    ty: exy * sin - eny * cos,
  };
}

/** World position of an item riding a belt cell (t: 0 entry, 1 exit),
 *  following the bend on corner cells — tangent-continuous with the
 *  straight lanes on both sides, so items never jump or cut across. */
export function beltItemPos(
  beltMap: Map<number, Belt>,
  belt: Belt,
  t: number,
  buildingCells?: Map<number, Building>,
): { x: number; y: number } {
  const curve = beltCurve(beltMap, belt, buildingCells);
  if (curve) {
    const p = beltCurvePoint(curve, Math.min(1, Math.max(0, t)));
    return { x: belt.x + p.x, y: belt.y + p.y };
  }
  const [dx, dy] = DIR_VEC[belt.dir] ?? [1, 0];
  return { x: belt.x + 0.5 + dx * (t - 0.5), y: belt.y + 0.5 + dy * (t - 0.5) };
}

/** Sides a belt cell's body reaches, for both the detailed shape and
 *  the batched wide-zoom strokes, so the two zooms agree: exit, feeding
 *  inputs, the back extension to a feeder/junction behind, and genuine
 *  branch arms. A branch arm is ONLY drawn when the neighbouring belt's
 *  body actually reaches the shared edge: a neighbouring CURVE cell
 *  (fed from its own side, bending away) never reaches that edge, so an
 *  arm into it ended in a notched stub against the arc — the circled
 *  POCO photo bug. Likewise a genuine curve keeps its bend even when a
 *  side lane points away from it (the overflow arm used to straighten
 *  the bend into a T blob), and the back extension never reaches into
 *  a curve behind. Sim overflow routing is unchanged; only the drawing
 *  stops gluing independent lanes together. `frontOpen` = the exit
 *  faces empty ground (end of line, gets a cap); `frontConnected`
 *  covers a deck belt ahead the ground line climbs onto. */
function beltDrawConns(
  beltMap: Map<number, Belt>,
  belt: Belt,
  buildingCells: Map<number, Building> | undefined,
  preview: boolean,
  frontConnected = false,
): {
  conns: Array<[number, number]>;
  curve: { entry: [number, number]; exit: [number, number] } | null;
  frontOpen: boolean;
} {
  const [dx, dy] = DIR_VEC[belt.dir] ?? [1, 0];
  const entrySides = beltEntrySides(beltMap, belt, buildingCells);
  const curve = beltCurve(beltMap, belt, buildingCells);
  const frontOpen = !frontConnected &&
    !beltMap.has(nkey(belt.x + dx, belt.y + dy)) &&
    !buildingCells?.has(nkey(belt.x + dx, belt.y + dy));
  if (curve) return { conns: [curve.exit, curve.entry], curve, frontOpen };
  const sides: Array<[number, number]> = [[dx, dy], ...entrySides];
  // a machine right behind the belt feeds it: extend the track to that
  // edge too, or the body stops short and the rails float over grass.
  // Same for the branch cell of a T: the junction belt behind it runs
  // perpendicular, and the branch body must reach it. A parallel belt
  // behind (the lane behind in a queue of lanes) never extends, and a
  // curve behind never reaches this edge (see above).
  const backBelt = beltMap.get(nkey(belt.x - dx, belt.y - dy));
  if ((buildingCells?.has(nkey(belt.x - dx, belt.y - dy)) ||
      (backBelt && backBelt.dir % 2 !== belt.dir % 2 &&
        !beltCurve(beltMap, backBelt, buildingCells))) &&
      !sides.some(([sx, sy]) => sx === -dx && sy === -dy)) {
    sides.push([-dx, -dy]);
  }
  // Junction overflow arms — ONLY a genuine branch: a side/back belt
  // that leaves this cell straight out that side (a T/cross the player
  // built), or a side/back machine when the line simply ends here and
  // turns into it. A parallel neighbouring lane is NOT a branch, and a
  // machine the belt merely runs alongside is not a junction either.
  if (!preview) {
    for (let d = 0; d < 4; d++) {
      if (d === belt.dir) continue;
      const [vx, vy] = DIR_VEC[d] ?? [0, 0];
      // an entry side (feeder machine/chest/belt) is already drawn as
      // a connection; counting it as an overflow arm would suppress
      // the one-block curve into the line
      if (entrySides.some(([sx, sy]) => sx === vx && sy === vy)) continue;
      const nb = beltMap.get(nkey(belt.x + vx, belt.y + vy));
      if (nb) {
        if (nb.dir === d && !beltCurve(beltMap, nb, buildingCells)) sides.push([vx, vy]);
        continue;
      }
      if (!frontOpen) continue;
      const building = buildingCells?.get(nkey(belt.x + vx, belt.y + vy));
      if (building && BELT_ACCEPTING.has(building.kind)) sides.push([vx, vy]);
    }
  }
  return { conns: sides, curve: null, frontOpen };
}

function drawBeltShape(
  ctx: CanvasRenderingContext2D,
  beltMap: Map<number, Belt>,
  belt: Belt,
  x: number,
  y: number,
  size: number,
  time: number,
  preview: boolean,
  buildingCells?: Map<number, Building>,
  frontConnected = false,
) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const [dx, dy] = DIR_VEC[belt.dir] ?? [1, 0];
  const { conns, curve, frontOpen } = beltDrawConns(beltMap, belt, buildingCells, preview, frontConnected);
  // end of line on the ground: the track caps inside its own cell
  // instead of running flat into the empty cell ahead (the deck keeps
  // its ramp as the end treatment, so no cap up there)
  const capped = frontOpen && belt.elev !== true;
  const capDist = 0.42;
  const fast = belt.tier >= 2;
  const turbo = belt.tier === 3;
  const hyper = belt.tier === 4;
  const bodyColor = preview ? "rgba(60,64,72,0.75)" : caveTheme ? (turbo ? "#2e3a44" : fast ? "#3a3444" : "#2f2c3d") : moonTheme ? (turbo ? "#2e3a4c" : fast ? "#363d4e" : "#2c3342") : beachTheme ? (turbo ? "#2e4448" : fast ? "#3d4a3e" : "#33413c") : hyper ? "#3d3348" : turbo ? "#33424a" : fast ? "#4a4038" : "#343942";
  const railColor = preview ? "rgba(255,201,60,0.9)" : hyper ? "#b45ae8" : turbo ? "#2ec4d6" : fast ? "#f08c2e" : "#828a95";
  const chevronColor = preview ? "#ffc93c" : hyper ? "#e3c2fc" : turbo ? "#a8ecf5" : fast ? "#ffd970" : caveTheme ? "#b8f4ec" : moonTheme ? "#c8dcf5" : beachTheme ? "#b8f0e8" : "#c9d1da";
  // dark edge so the track separates from stone/ore/dirt (and at night)
  const edgeColor = preview ? "rgba(0,0,0,0.35)" : caveTheme ? "rgba(74,232,216,0.28)" : moonTheme ? "rgba(160,200,255,0.3)" : beachTheme ? "rgba(64,200,220,0.3)" : "rgba(12,14,18,0.55)";
  const speed = hyper ? 6.3 : turbo ? 4.2 : fast ? 2.8 : 1.4;
  // Every side the track body reaches: exit, feeding inputs, the back
  // extension and genuine branch arms. The cell draws as ONE union of
  // those arms — edge lines only on the union's outer contour and
  // rails that stop at a branch mouth — so no line ever crosses
  // another lane where a curve/T meets a straight (the POCO photo bug:
  // arm edges/rails drawn from the cell centre sliced across the main
  // lane, and offset-bézier curve lines wandered off the band).
  const hasConn = (vx: number, vy: number) => conns.some(([sx, sy]) => sx === vx && sy === vy);
  if (curve) {
    // ---- curved corner: a quarter-arc band around the inside corner,
    // exactly the straight track's width (0.72 cell), butt caps flush
    // with the cell edges. Edge/rail arcs sit on the band's real
    // contour, so where the curve meets a straight lane or a machine
    // the lines continue seamlessly — one continuous belt, interior
    // clean, grass showing inside and outside the bend ----
    const [enx, eny] = curve.entry;
    const [exx, exy] = curve.exit;
    const ccx = cx + (enx + exx) * size * 0.5;
    const ccy = cy + (eny + exy) * size * 0.5;
    const a0 = Math.atan2(-exy, -exx);
    const a1 = Math.atan2(-eny, -enx);
    const ccw = (-exx) * (-eny) - (-exy) * (-enx) < 0;
    const arc = (radius: number) => {
      ctx.beginPath();
      ctx.arc(ccx, ccy, radius * size, a0, a1, ccw);
    };
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = size * 0.72;
    ctx.lineCap = "butt";
    arc(0.5);
    ctx.stroke();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = Math.max(1.5, size * 0.045);
    for (const radius of [0.14, 0.86]) {
      arc(radius);
      ctx.stroke();
    }
    ctx.strokeStyle = railColor;
    ctx.lineWidth = Math.max(1.5, size * (fast ? 0.08 : 0.05));
    for (const radius of [0.17, 0.83]) {
      arc(radius);
      ctx.stroke();
    }
    if (capped) {
      // end-of-line cap bar across the band, just inside the exit edge
      const bx = cx + exx * size * capDist;
      const by = cy + exy * size * capDist;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = Math.max(2, size * 0.07);
      ctx.beginPath();
      ctx.moveTo(bx + exy * size * 0.36, by - exx * size * 0.36);
      ctx.lineTo(bx - exy * size * 0.36, by + exx * size * 0.36);
      ctx.stroke();
    }
    // chevrons riding the bend, tangent to travel, same spacing and
    // rhythm as the straight lanes (arc length = pi/4 cell), fading
    // at the edges so the flow reads continuous across the joint
    ctx.strokeStyle = chevronColor;
    ctx.lineWidth = Math.max(1.5, size * 0.045);
    ctx.lineCap = "round";
    const arcLen = Math.PI / 4;
    const phase = ((time * speed) % 0.5) / arcLen;
    for (let i = 0; i < 2; i++) {
      const t = phase + i * (0.5 / arcLen);
      if (t > 1) continue;
      const fade = Math.min(1, Math.max(0, Math.min(t, 1 - t) / 0.18));
      if (fade <= 0) continue;
      ctx.globalAlpha = fade;
      const p = beltCurvePoint(curve, t);
      const px2 = x + p.x * size;
      const py2 = y + p.y * size;
      const nx2 = -p.ty;
      const ny2 = p.tx;
      ctx.beginPath();
      ctx.moveTo(px2 - p.tx * size * 0.09 + nx2 * size * 0.14, py2 - p.ty * size * 0.09 + ny2 * size * 0.14);
      ctx.lineTo(px2 + p.tx * size * 0.07, py2 + p.ty * size * 0.07);
      ctx.lineTo(px2 - p.tx * size * 0.09 - nx2 * size * 0.14, py2 - p.ty * size * 0.09 - ny2 * size * 0.14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }
  // ---- straight / junction / end cell: body = centre square + one
  // arm per connection, all the same width, one continuous surface ----
  ctx.fillStyle = bodyColor;
  for (const [sx, sy] of conns) {
    const wdt = size * 0.72;
    const reach = capped && sx === dx && sy === dy ? size * capDist : size / 2 + 1;
    if (sx !== 0) ctx.fillRect(sx > 0 ? cx : cx - reach, cy - wdt / 2, reach, wdt);
    else ctx.fillRect(cx - wdt / 2, sy > 0 ? cy : cy - reach, wdt, reach);
  }
  ctx.fillRect(cx - size * 0.36, cy - size * 0.36, size * 0.72, size * 0.72);
  // dark edges on the union's outer contour ONLY: each arm's side
  // edges run from the cell edge in to the centre square, and square
  // sides with no connection close the contour. Where an arm meets a
  // perpendicular arm the two segments meet at the corner point —
  // nothing is drawn across the interior of the junction.
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = Math.max(1.5, size * 0.045);
  ctx.lineCap = "butt";
  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  for (const [sx, sy] of conns) {
    const ex = -sy;
    const ey = sx;
    const reach = capped && sx === dx && sy === dy ? capDist : 0.5;
    for (const sign of [-1, 1]) {
      seg(
        cx + sx * size * 0.36 + ex * sign * size * 0.36,
        cy + sy * size * 0.36 + ey * sign * size * 0.36,
        cx + sx * size * reach + ex * sign * size * 0.36,
        cy + sy * size * reach + ey * sign * size * 0.36,
      );
    }
  }
  if (capped) {
    // cap bar closing the contour across the exit arm
    seg(
      cx + dx * size * capDist - dy * size * 0.36,
      cy + dy * size * capDist + dx * size * 0.36,
      cx + dx * size * capDist + dy * size * 0.36,
      cy + dy * size * capDist - dx * size * 0.36,
    );
  }
  for (let d = 0; d < 4; d++) {
    const [qx, qy] = DIR_VEC[d] ?? [0, 0];
    if (hasConn(qx, qy)) continue;
    const ex = -qy;
    const ey = qx;
    seg(
      cx + qx * size * 0.36 - ex * size * 0.36,
      cy + qy * size * 0.36 - ey * size * 0.36,
      cx + qx * size * 0.36 + ex * size * 0.36,
      cy + qy * size * 0.36 + ey * size * 0.36,
    );
  }
  // rails — tier 2+ gets bright rails so it reads at a glance. Every
  // connection arm carries rail stubs from the cell edge to the centre
  // square, aligning with the neighbouring lane's rails; the main
  // axis rails run through the square, but break where a branch opens
  // on that side, so a rail never slices across a merging lane.
  ctx.strokeStyle = railColor;
  ctx.lineWidth = Math.max(1.5, size * (fast ? 0.08 : 0.05));
  for (const [sx, sy] of conns) {
    const ex = -sy;
    const ey = sx;
    const reach = capped && sx === dx && sy === dy ? capDist : 0.5;
    for (const sign of [-1, 1]) {
      seg(
        cx + sx * size * 0.36 + ex * sign * size * 0.33,
        cy + sy * size * 0.36 + ey * sign * size * 0.33,
        cx + sx * size * reach + ex * sign * size * 0.33,
        cy + sy * size * reach + ey * sign * size * 0.33,
      );
    }
  }
  const px = -dy;
  const py = dx;
  for (const sign of [-1, 1]) {
    if (hasConn(px * sign, py * sign)) continue; // branch mouth: rail breaks
    seg(
      cx - dx * size * 0.36 + px * sign * size * 0.33,
      cy - dy * size * 0.36 + py * sign * size * 0.33,
      cx + dx * size * 0.36 + px * sign * size * 0.33,
      cy + dy * size * 0.36 + py * sign * size * 0.33,
    );
  }
  // moving chevrons (tier 2 visibly faster): discreet, well inside
  // the rails, fading at the cell edges so a chevron never pokes
  // into the next machine or reads as a deformed white slab behind
  // an item
  ctx.strokeStyle = chevronColor;
  ctx.lineWidth = Math.max(1.5, size * 0.045);
  ctx.lineCap = "round";
  const phase = (time * speed) % 0.5;
  for (let i = 0; i < 2; i++) {
    const t = -0.5 + phase + i * 0.5;
    const fade = Math.min(1, Math.max(0, ((capped ? capDist - 0.07 : 0.5) - Math.abs(t)) / 0.16));
    if (fade <= 0) continue;
    ctx.globalAlpha = fade;
    const bx = cx + dx * t * size;
    const by = cy + dy * t * size;
    ctx.beginPath();
    ctx.moveTo(bx - dx * size * 0.09 + px * size * 0.14, by - dy * size * 0.09 + py * size * 0.14);
    ctx.lineTo(bx + dx * size * 0.07, by + dy * size * 0.07);
    ctx.lineTo(bx - dx * size * 0.09 - px * size * 0.14, by - dy * size * 0.09 - py * size * 0.14);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- railway track ----------
// Same union principle that fixed the belts: each rail cell draws as
// ONE piece. A curve is a quarter-arc band around the inside corner,
// exactly the straight bed's width all the way round, sleepers radial
// along the arc and the twin steel rails as arcs whose endpoints land
// exactly on the straight rails at the joint — same thickness, same
// colour, no break, no crossing, no blob. Straight/T/cross/end cells
// are a centre square plus one arm per connection, bed edges only on
// the union's outer contour, sleepers regular (every third of a cell,
// branch arm included) under the steel, and the steel itself runs
// through junctions without slicing across a merging line: the main
// pair stays continuous and branch rails stop where they meet the
// main rail on their side, like a switch. An end of line gets a
// buffer stop, unless a station sits beyond the end — then the track
// runs flush to the station wall.

type Side = readonly [number, number];

/** Parallel lines touching side by side (two rail tracks or pipe runs
 *  one cell apart) used to draw as one glued slab with cross arms —
 *  an oval racetrack instead of two lines. A side connection is
 *  suppressed only when it is provably the seam between two parallel
 *  runs: a complete 2×2 block beside it AND a run of 3+ cells along
 *  the perpendicular axis. A genuine T branch (no parallel row), a
 *  staircase curve (no complete block) and a deliberate 2×2 loop
 *  (runs of 2) all keep their connections. Drawing only: the sim
 *  graph (train pathing, pipe flow) is unchanged. */
function parallelSeam(
  has: (x: number, y: number) => boolean,
  x: number,
  y: number,
  dx: number,
  dy: number,
): boolean {
  const px = -dy;
  const py = dx;
  const block = (sign: number) =>
    has(x + dx, y + dy) &&
    has(x + px * sign, y + py * sign) &&
    has(x + dx + px * sign, y + dy + py * sign);
  if (!block(1) && !block(-1)) return false;
  let run = 1;
  for (const sign of [1, -1]) {
    for (let i = 1; i <= 2; i++) {
      if (!has(x + px * sign * i, y + py * sign * i)) break;
      run += 1;
    }
  }
  return run >= 3;
}

/** Arc stroke for a curve cell: centre at the inside corner, radius
 *  in cell units, from connection side d0 to side d1. */
function strokeCellArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cell: number,
  d0: Side,
  d1: Side,
  radius: number,
) {
  const ccx = cx + (d0[0] + d1[0]) * cell * 0.5;
  const ccy = cy + (d0[1] + d1[1]) * cell * 0.5;
  const a0 = Math.atan2(-d1[1], -d1[0]);
  const a1 = Math.atan2(-d0[1], -d0[0]);
  const ccw = (-d1[0]) * (-d0[1]) - (-d1[1]) * (-d0[0]) < 0;
  ctx.beginPath();
  ctx.arc(ccx, ccy, radius * cell, a0, a1, ccw);
  ctx.stroke();
}

const RAIL_BED_W = 0.66;
const RAIL_STEEL_OFF = 0.17;
const RAIL_SLEEPER_LEN = 0.58;
const RAIL_SLEEPER_THICK = 0.14;

function drawRailCellShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  dirs: Side[],
  preview: boolean,
  stationDir: Side | null,
) {
  const cx = x + cell / 2;
  const cy = y + cell / 2;
  const shapeDirs: Side[] = stationDir ? [...dirs, stationDir] : [...dirs];
  const isolated = shapeDirs.length === 0;
  const effDirs: Side[] = isolated ? [[1, 0], [-1, 0]] : shapeDirs;
  const has = (dx: number, dy: number) => effDirs.some(([sx, sy]) => sx === dx && sy === dy);
  const bedColor = preview ? "rgba(255,201,60,0.5)" : caveTheme ? "rgba(46,42,60,0.95)" : "rgba(70,72,78,0.92)";
  const edgeColor = preview ? "rgba(122,90,10,0.65)" : "rgba(20,22,26,0.55)";
  const sleeperColor = preview ? "#a8842a" : caveTheme ? "#3a3f4a" : "#6e5233";
  const steelColor = preview ? "#ffe08a" : caveTheme ? "#b8e8e0" : "#c7d0d9";
  const steelWidth = Math.max(1.6, cell * 0.07);
  const curve =
    effDirs.length === 2 &&
    (effDirs[0]?.[0] ?? 0) * (effDirs[1]?.[0] ?? 0) +
      (effDirs[0]?.[1] ?? 0) * (effDirs[1]?.[1] ?? 0) === 0;
  if (curve) {
    const d0 = effDirs[0] ?? [1, 0];
    const d1 = effDirs[1] ?? [0, 1];
    // gravel bed: arc band, butt caps flush with the cell edges
    ctx.strokeStyle = bedColor;
    ctx.lineWidth = cell * RAIL_BED_W;
    ctx.lineCap = "butt";
    strokeCellArc(ctx, cx, cy, cell, d0, d1, 0.5);
    // bed edges on the band's real contour (inner/outer radius)
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = Math.max(1.2, cell * 0.035);
    strokeCellArc(ctx, cx, cy, cell, d0, d1, 0.5 - RAIL_BED_W / 2);
    strokeCellArc(ctx, cx, cy, cell, d0, d1, 0.5 + RAIL_BED_W / 2);
    // sleepers radial along the arc, evenly spaced, under the steel
    ctx.fillStyle = sleeperColor;
    for (const t of [1 / 6, 1 / 2, 5 / 6]) {
      const p = beltCurvePoint({ entry: [d0[0], d0[1]], exit: [d1[0], d1[1]] }, t);
      ctx.save();
      ctx.translate(x + p.x * cell, y + p.y * cell);
      ctx.rotate(Math.atan2(p.ty, p.tx));
      ctx.fillRect(
        -cell * RAIL_SLEEPER_THICK / 2,
        -cell * RAIL_SLEEPER_LEN / 2,
        cell * RAIL_SLEEPER_THICK,
        cell * RAIL_SLEEPER_LEN,
      );
      ctx.restore();
    }
    // twin steel rails as arcs: endpoints exactly on the straight
    // rails' lines at both joints, uniform thickness and colour
    ctx.strokeStyle = steelColor;
    ctx.lineWidth = steelWidth;
    ctx.lineCap = "butt";
    strokeCellArc(ctx, cx, cy, cell, d0, d1, 0.5 - RAIL_STEEL_OFF);
    strokeCellArc(ctx, cx, cy, cell, d0, d1, 0.5 + RAIL_STEEL_OFF);
    return;
  }
  // ---- straight / T / cross / end: centre square + arms, one union ----
  const armLen = isolated ? 0.43 : 0.5;
  ctx.fillStyle = bedColor;
  for (const [sx, sy] of effDirs) {
    const wdt = cell * RAIL_BED_W;
    if (sx !== 0) ctx.fillRect(sx > 0 ? cx : cx - armLen * cell, cy - wdt / 2, armLen * cell, wdt);
    else ctx.fillRect(cx - wdt / 2, sy > 0 ? cy : cy - armLen * cell, wdt, armLen * cell);
  }
  ctx.fillRect(cx - cell * RAIL_BED_W / 2, cy - cell * RAIL_BED_W / 2, cell * RAIL_BED_W, cell * RAIL_BED_W);
  // bed edges only on the union's outer contour
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = Math.max(1.2, cell * 0.035);
  ctx.lineCap = "butt";
  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const half = RAIL_BED_W / 2;
  for (const [sx, sy] of effDirs) {
    const ex = -sy;
    const ey = sx;
    for (const sign of [-1, 1]) {
      seg(
        cx + sx * cell * half + ex * sign * cell * half,
        cy + sy * cell * half + ey * sign * cell * half,
        cx + sx * cell * armLen + ex * sign * cell * half,
        cy + sy * cell * armLen + ey * sign * cell * half,
      );
    }
  }
  for (let d = 0; d < 4; d++) {
    const [qx, qy] = DIR_VEC[d] ?? [0, 0];
    if (has(qx, qy)) continue;
    const ex = -qy;
    const ey = qx;
    seg(
      cx + qx * cell * half - ex * cell * half,
      cy + qy * cell * half - ey * cell * half,
      cx + qx * cell * half + ex * cell * half,
      cy + qy * cell * half + ey * cell * half,
    );
  }
  if (isolated) {
    for (const sign of [-1, 1]) {
      seg(cx + sign * cell * armLen, cy - cell * half, cx + sign * cell * armLen, cy + cell * half);
    }
  }
  // sleepers: centre one across the main axis plus one per arm a
  // third of a cell out — regular spacing straight through junctions
  // and into the branch, always under the steel
  const horizontalMain = has(1, 0) && has(-1, 0);
  const verticalMain = has(0, 1) && has(0, -1);
  const mainHorizontal = horizontalMain || !verticalMain;
  ctx.fillStyle = sleeperColor;
  const sleeper = (px: number, py: number, horizontalArm: boolean) => {
    if (horizontalArm) {
      ctx.fillRect(px - cell * RAIL_SLEEPER_THICK / 2, py - cell * RAIL_SLEEPER_LEN / 2,
        cell * RAIL_SLEEPER_THICK, cell * RAIL_SLEEPER_LEN);
    } else {
      ctx.fillRect(px - cell * RAIL_SLEEPER_LEN / 2, py - cell * RAIL_SLEEPER_THICK / 2,
        cell * RAIL_SLEEPER_LEN, cell * RAIL_SLEEPER_THICK);
    }
  };
  sleeper(cx, cy, mainHorizontal);
  for (const [sx, sy] of effDirs) {
    sleeper(cx + sx * cell / 3, cy + sy * cell / 3, sx !== 0);
  }
  // twin steel rails, uniform thickness/colour everywhere
  ctx.strokeStyle = steelColor;
  ctx.lineWidth = steelWidth;
  ctx.lineCap = "butt";
  const off = RAIL_STEEL_OFF * cell;
  const endDir: Side | null = effDirs.length === 1 ? (effDirs[0] ?? null) : null;
  if (horizontalMain && verticalMain) {
    // cross: horizontal pair continuous; vertical pair meets it from
    // both sides instead of slicing across
    for (const sign of [-1, 1]) {
      seg(cx - cell / 2, cy + sign * off, cx + cell / 2, cy + sign * off);
      seg(cx + sign * off, cy - cell / 2, cx + sign * off, cy - off);
      seg(cx + sign * off, cy + off, cx + sign * off, cy + cell / 2);
    }
  } else if (horizontalMain || verticalMain) {
    // straight or T: main pair continuous edge to edge; a branch pair
    // runs from its edge to the main rail on the branch side
    const branch = effDirs.find(([sx, sy]) => (horizontalMain ? sy !== 0 : sx !== 0));
    for (const sign of [-1, 1]) {
      if (horizontalMain) seg(cx - cell / 2, cy + sign * off, cx + cell / 2, cy + sign * off);
      else seg(cx + sign * off, cy - cell / 2, cx + sign * off, cy + cell / 2);
    }
    if (branch) {
      const [bx, by] = branch;
      for (const sign of [-1, 1]) {
        if (horizontalMain) {
          seg(cx + sign * off, cy + by * cell / 2, cx + sign * off, cy + by * off);
        } else {
          seg(cx + bx * cell / 2, cy + sign * off, cx + bx * off, cy + sign * off);
        }
      }
    }
  } else if (endDir) {
    // end of line: rails from the connection edge to the buffer stop
    const [ex2, ey2] = endDir;
    for (const sign of [-1, 1]) {
      const px = -ey2 * sign;
      const py = ex2 * sign;
      seg(
        cx + ex2 * cell / 2 + px * off,
        cy + ey2 * cell / 2 + py * off,
        cx - ex2 * cell * 0.26 + px * off,
        cy - ey2 * cell * 0.26 + py * off,
      );
    }
  } else {
    // isolated piece: short straight with closed ends
    for (const sign of [-1, 1]) {
      seg(cx - cell * armLen, cy + sign * off, cx + cell * armLen, cy + sign * off);
    }
  }
  // buffer stop(s): beam across the rails at the end of the line
  const buffer = (bx: number, by: number, horizontalArm: boolean) => {
    ctx.fillStyle = preview ? "#a8842a" : "#8e3a3e";
    if (horizontalArm) ctx.fillRect(bx - cell * 0.06, by - cell * 0.26, cell * 0.12, cell * 0.52);
    else ctx.fillRect(bx - cell * 0.26, by - cell * 0.06, cell * 0.52, cell * 0.12);
    ctx.strokeStyle = "rgba(20,22,26,0.6)";
    ctx.lineWidth = Math.max(1, cell * 0.028);
    if (horizontalArm) ctx.strokeRect(bx - cell * 0.06, by - cell * 0.26, cell * 0.12, cell * 0.52);
    else ctx.strokeRect(bx - cell * 0.26, by - cell * 0.06, cell * 0.52, cell * 0.12);
  };
  if (endDir) {
    buffer(cx - endDir[0] * cell * 0.3, cy - endDir[1] * cell * 0.3, endDir[0] !== 0);
  } else if (isolated) {
    buffer(cx - cell * 0.37, cy, true);
    buffer(cx + cell * 0.37, cy, true);
  }
}

/** Batched wide-zoom paths for a cell network (rails/pipes): curve
 *  cells become true arcs, straights stop at a curve neighbour's edge
 *  so the arc meets them flush — no L-blob at any zoom. Entries carry
 *  their connection dirs; `target` dirs (station wall, machine, deck
 *  landing) draw an arm to the cell edge. */
interface BatchEntry {
  x: number;
  y: number;
  dirs: Array<{ dx: number; dy: number; target?: boolean }>;
  emit: boolean;
}
type BatchPath =
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "arc"; cx: number; cy: number; r: number; a0: number; a1: number; ccw: boolean };

function networkBatchPaths(
  entries: BatchEntry[],
  cell: number,
  centerOf: (x: number, y: number) => { x: number; y: number },
): BatchPath[] {
  const byKey = new Map(entries.map((e) => [nkey(e.x, e.y), e]));
  const curveOf = (e: BatchEntry) =>
    e.dirs.length === 2 &&
    (e.dirs[0]?.dx ?? 0) * (e.dirs[1]?.dx ?? 0) + (e.dirs[0]?.dy ?? 0) * (e.dirs[1]?.dy ?? 0) === 0;
  const paths: BatchPath[] = [];
  for (const e of entries) {
    if (!e.emit) continue;
    const c = centerOf(e.x, e.y);
    if (curveOf(e)) {
      const d0 = e.dirs[0] ?? { dx: 1, dy: 0 };
      const d1 = e.dirs[1] ?? { dx: 0, dy: 1 };
      paths.push({
        kind: "arc",
        cx: c.x + (d0.dx + d1.dx) * cell * 0.5,
        cy: c.y + (d0.dy + d1.dy) * cell * 0.5,
        r: cell * 0.5,
        a0: Math.atan2(-d1.dy, -d1.dx),
        a1: Math.atan2(-d0.dy, -d0.dx),
        ccw: (-d1.dx) * (-d0.dy) - (-d1.dy) * (-d0.dx) < 0,
      });
      continue;
    }
    let joined = false;
    for (const d of e.dirs) {
      const nb = byKey.get(nkey(e.x + d.dx, e.y + d.dy));
      if (d.target || !nb) {
        paths.push({ kind: "line", x1: c.x, y1: c.y, x2: c.x + d.dx * cell * 0.5, y2: c.y + d.dy * cell * 0.5 });
        joined = true;
      } else if (d.dx === 1 || d.dy === 1) {
        const toEdge = curveOf(nb);
        paths.push({
          kind: "line", x1: c.x, y1: c.y,
          x2: c.x + d.dx * cell * (toEdge ? 0.5 : 1),
          y2: c.y + d.dy * cell * (toEdge ? 0.5 : 1),
        });
        joined = true;
      } else if (curveOf(nb)) {
        paths.push({ kind: "line", x1: c.x, y1: c.y, x2: c.x + d.dx * cell * 0.5, y2: c.y + d.dy * cell * 0.5 });
        joined = true;
      } else {
        joined = true; // neighbour draws the shared segment
      }
    }
    if (!joined) {
      paths.push({ kind: "line", x1: c.x - cell * 0.3, y1: c.y, x2: c.x + cell * 0.3, y2: c.y });
    }
  }
  return paths;
}

function strokeBatchPaths(
  ctx: CanvasRenderingContext2D,
  paths: BatchPath[],
  style: string,
  width: number,
  liftY = 0,
  cap: CanvasLineCap = "round",
) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const p of paths) {
    if (p.kind === "line") {
      ctx.moveTo(p.x1, p.y1 - liftY);
      ctx.lineTo(p.x2, p.y2 - liftY);
    } else {
      // moveTo first: a bare arc() would draw a straight chord from
      // the previous subpath's end to the arc start
      ctx.moveTo(p.cx + Math.cos(p.a0) * p.r, p.cy - liftY + Math.sin(p.a0) * p.r);
      ctx.arc(p.cx, p.cy - liftY, p.r, p.a0, p.a1, p.ccw);
    }
  }
  ctx.stroke();
}

// ---------- pipes & elevador de carga (raised deck) ----------
// One coherent voxel-industrial language for every pipe cell: dark
// outline, steel body, top-left sheen, a glass sight-channel in the
// middle showing the fluid (colour + fill width + moving flow dashes),
// one continuous tube through pipe-to-pipe joints (flange only where
// the deck lands and at the machine port), a quarter-arc on curves
// (like the belts/rails) and a plain bolted hub on T/cross/end cells — no junction
// indicator marks, the drawing already explains itself. Raised deck pieces (belt/pipe bridge) draw lifted
// with pillars, a cast shadow and ramps where the span meets the ground.

/** Fluid colours for the sight-channel. Water/oil are the pipe fluids
 *  today; fuel/acid entries are ready if they ever become pipe fluids. */
const FLUID_STYLE: Record<string, { core: string; flow: string }> = {
  water: { core: "#2e7fd6", flow: "#a8dcff" },
  oil: { core: "#33200f", flow: "#c98a4b" },
  fuel: { core: "#c73e2e", flow: "#ffb03a" },
  acid: { core: "#7ac74f", flow: "#d8ffb0" },
};

/** Building kinds a pipe can join (mirrors the sim's fluid rules). */
const FLUID_BUILDINGS: ReadonlySet<string> = new Set([
  "waterPump", "extractor", "tank", "bigTank", "refinery",
  "hydroGenerator", "oilGenerator", "nuclearReactor",
]);

type PipeConnKind = "pipe" | "deck" | "ground" | "building" | "preview";
interface PipeConn { dx: number; dy: number; kind: PipeConnKind }

type PipePath =
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "arc"; cx: number; cy: number; r: number; a0: number; a1: number; ccw: boolean };

function strokePipePaths(
  ctx: CanvasRenderingContext2D,
  paths: PipePath[],
  style: string,
  width: number,
  ox = 0,
  oy = 0,
  dash?: { pattern: number[]; offset: number },
) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  // butt caps flush with the cell edges, like the belts/rails: a round
  // cap bulges half a tube into the neighbouring cell/machine
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  if (dash) {
    ctx.setLineDash(dash.pattern);
    ctx.lineDashOffset = dash.offset;
  }
  ctx.beginPath();
  for (const path of paths) {
    if (path.kind === "line") {
      ctx.moveTo(path.x1 + ox, path.y1 + oy);
      ctx.lineTo(path.x2 + ox, path.y2 + oy);
    } else {
      ctx.moveTo(
        path.cx + ox + Math.cos(path.a0) * path.r,
        path.cy + oy + Math.sin(path.a0) * path.r,
      );
      ctx.arc(path.cx + ox, path.cy + oy, path.r, path.a0, path.a1, path.ccw);
    }
  }
  ctx.stroke();
  if (dash) {
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
}

/** Flanged joint plate at a connection edge, with two bolts up close. */
function drawFlange(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  dx: number,
  dy: number,
  cell: number,
  preview: boolean,
  big = false,
) {
  const thick = cell * (big ? 0.17 : 0.13);
  const wide = cell * (big ? 0.62 : 0.54);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.fillStyle = preview ? "rgba(255,201,60,0.9)" : caveTheme ? "#55496e" : "#66727f";
  ctx.fillRect(-thick / 2, -wide / 2, thick, wide);
  ctx.fillStyle = preview ? "rgba(255,240,190,0.9)" : caveTheme ? "#b8aee0" : "#aeb9c4";
  ctx.fillRect(-thick / 2, -wide / 2, thick, wide * 0.3);
  ctx.strokeStyle = "rgba(20,26,34,0.75)";
  ctx.lineWidth = Math.max(1, cell * 0.03);
  ctx.strokeRect(-thick / 2, -wide / 2, thick, wide);
  if (cell >= 24 && !preview) {
    ctx.fillStyle = "#39434e";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(0, side * wide * 0.34, Math.max(1.3, cell * 0.045), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c9d4de";
      ctx.beginPath();
      ctx.arc(-cell * 0.015, side * wide * 0.34 - cell * 0.015, Math.max(0.7, cell * 0.02), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#39434e";
    }
  }
  ctx.restore();
}

/** Ramp wedge where a raised span meets the ground (entry/exit): a
 *  widening apron with chevrons pointing down-slope, out of the deck. */
function drawDeckRamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  cell: number,
  preview: boolean,
) {
  const px = -dy;
  const py = dx;
  const ex = cx + dx * cell * 0.52;
  const ey = cy + dy * cell * 0.52;
  ctx.fillStyle = preview ? "rgba(255,201,60,0.55)" : "#7d8894";
  ctx.beginPath();
  ctx.moveTo(cx + px * cell * 0.3, cy + py * cell * 0.3);
  ctx.lineTo(ex + px * cell * 0.46, ey + py * cell * 0.46);
  ctx.lineTo(ex - px * cell * 0.46, ey - py * cell * 0.46);
  ctx.lineTo(cx - px * cell * 0.3, cy - py * cell * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,26,34,0.6)";
  ctx.lineWidth = Math.max(1, cell * 0.03);
  ctx.stroke();
  ctx.strokeStyle = preview ? "#fff3c4" : "#ffd970";
  ctx.lineWidth = Math.max(1.6, cell * 0.055);
  ctx.lineCap = "round";
  for (const f of [0.16, 0.36]) {
    const bx = cx + dx * cell * f;
    const by = cy + dy * cell * f;
    ctx.beginPath();
    ctx.moveTo(bx - dx * cell * 0.09 + px * cell * 0.2, by - dy * cell * 0.09 + py * cell * 0.2);
    ctx.lineTo(bx + dx * cell * 0.07, by + dy * cell * 0.07);
    ctx.lineTo(bx - dx * cell * 0.09 - px * cell * 0.2, by - dy * cell * 0.09 - py * cell * 0.2);
    ctx.stroke();
  }
}

/** Pillars + cast shadow under a raised deck cell. */
function drawDeckSupports(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  dir: Dir,
  preview: boolean,
) {
  const cx = x + cell / 2;
  const cy = y + cell / 2;
  const [dx, dy] = DIR_VEC[dir] ?? [1, 0];
  const px = -dy;
  const py = dx;
  // cast shadow on the ground line below, shifted down-right
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(cx + cell * 0.1, cy + cell * 0.34, cell * 0.46, cell * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  if (preview) return;
  for (const side of [-1, 1]) {
    const lx = cx + px * side * cell * 0.34;
    const ly = cy + py * side * cell * 0.34;
    ctx.fillStyle = "#4c565f";
    ctx.fillRect(lx - cell * 0.07, ly - cell * 0.1, cell * 0.14, cell * 0.42);
    ctx.fillStyle = "#79858f";
    ctx.fillRect(lx - cell * 0.07, ly - cell * 0.1, cell * 0.055, cell * 0.42);
    ctx.strokeStyle = "rgba(20,26,34,0.65)";
    ctx.lineWidth = Math.max(1, cell * 0.028);
    ctx.strokeRect(lx - cell * 0.07, ly - cell * 0.1, cell * 0.14, cell * 0.42);
    // foot pad
    ctx.fillStyle = "#39434e";
    ctx.fillRect(lx - cell * 0.13, ly + cell * 0.3, cell * 0.26, cell * 0.09);
  }
  // cross brace between the pillars
  ctx.strokeStyle = "rgba(57,67,78,0.9)";
  ctx.lineWidth = Math.max(1.6, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx - px * cell * 0.34, cy - py * cell * 0.34 + cell * 0.24);
  ctx.lineTo(cx + px * cell * 0.34, cy + py * cell * 0.34 + cell * 0.24);
  ctx.stroke();
}

interface PipeDrawOpts {
  conns: PipeConn[];
  /** 0..1 fill of the cell */
  fill: number;
  fluid: string | null;
  preview: boolean;
  elev: boolean;
  dir: Dir;
  time: number;
  /** world cell coords, for continuous flow phase across cells */
  wx: number;
  wy: number;
  /** flow direction sign along the path (+1 default, -1 reversed) */
  flowSign: number;
}

/** One pipe cell, detailed zoom: straight, arc curve, T, cross, end
 *  cap — the same union principle as belts/rails. The curve is a
 *  quarter-arc band around the inside corner, the straight tube's
 *  width all the way round, butt caps flush with the cell edges so
 *  the outline/steel/channel lines meet the neighbouring straight
 *  exactly. Junction arms meet at a hub no wider than the tube, the
 *  sheen/shade layers only run on single-path cells (on a T/cross
 *  their offset copies sliced across the other arms), and a flange
 *  plate only appears where it means something: where the raised
 *  deck lands on a ground pipe (the machine wall keeps its own
 *  flanged port, drawn over the building). Pipe-to-pipe joints are
 *  one continuous tube, like the belts. */
function drawPipeCellShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  o: PipeDrawOpts,
) {
  const cx = x + cell / 2;
  const cy = y + cell / 2 - (o.elev ? cell * 0.09 : 0);
  const dirs = o.conns;
  const isCurve =
    dirs.length === 2 &&
    (dirs[0]?.dx ?? 0) * (dirs[1]?.dx ?? 0) + (dirs[0]?.dy ?? 0) * (dirs[1]?.dy ?? 0) === 0;
  const straight =
    dirs.length === 2 &&
    (dirs[0]?.dx ?? 0) === -(dirs[1]?.dx ?? 0) &&
    (dirs[0]?.dy ?? 0) === -(dirs[1]?.dy ?? 0);
  const junction = dirs.length >= 3;
  const paths: PipePath[] = [];
  if (isCurve) {
    const d0 = dirs[0] ?? { dx: 1, dy: 0 };
    const d1 = dirs[1] ?? { dx: 0, dy: 1 };
    paths.push({
      kind: "arc",
      cx: cx + (d0.dx + d1.dx) * cell * 0.5,
      cy: cy + (d0.dy + d1.dy) * cell * 0.5,
      r: cell * 0.5,
      a0: Math.atan2(-d1.dy, -d1.dx),
      a1: Math.atan2(-d0.dy, -d0.dx),
      ccw: (-d1.dx) * (-d0.dy) - (-d1.dy) * (-d0.dx) < 0,
    });
  } else if (dirs.length === 0) {
    paths.push({ kind: "line", x1: cx - cell * 0.3, y1: cy, x2: cx + cell * 0.3, y2: cy });
  } else {
    for (const d of dirs) {
      // a deck span landing on a ground pipe slopes down to ground
      // level at the shared edge, meeting the ground tube flush
      const drop = o.elev && d.kind === "ground" ? cell * 0.09 : 0;
      paths.push({
        kind: "line",
        x1: cx,
        y1: cy,
        x2: cx + d.dx * cell * 0.5,
        y2: cy + d.dy * cell * 0.5 + drop,
      });
    }
  }
  const detail = cell >= 22;
  // ramps under the tube where the deck meets the ground/building
  if (o.elev) {
    for (const d of dirs) {
      if (d.kind === "ground" || d.kind === "building") {
        drawDeckRamp(ctx, cx, cy + cell * 0.09, d.dx, d.dy, cell, o.preview);
      }
    }
  }
  // layered body: shadow, outline, steel, sheen/shade (single path only)
  strokePipePaths(ctx, paths, "rgba(0,0,0,0.30)", cell * 0.46, cell * 0.02, cell * (o.elev ? 0.13 : 0.045));
  strokePipePaths(ctx, paths, o.preview ? "rgba(122,90,10,0.9)" : caveTheme ? "#2c2838" : "#323b45", cell * 0.46);
  strokePipePaths(
    ctx, paths,
    o.preview ? "rgba(255,201,60,0.88)" : caveTheme ? (o.elev ? "#9a8fc0" : "#6e6488") : o.elev ? "#a3b0bc" : "#93a1ae",
    cell * 0.4,
  );
  if (detail && !junction) {
    strokePipePaths(
      ctx, paths,
      o.preview ? "rgba(255,243,196,0.85)" : caveTheme ? "rgba(160,240,230,0.75)" : "rgba(216,228,238,0.8)",
      cell * 0.16, -cell * 0.05, -cell * 0.065,
    );
    // lower shade for the voxel bevel
    strokePipePaths(ctx, paths, "rgba(40,50,60,0.35)", cell * 0.12, cell * 0.055, cell * 0.075);
  }
  // glass sight-channel + fluid + flow dashes following the same path
  const style = o.fluid ? FLUID_STYLE[o.fluid] : undefined;
  strokePipePaths(ctx, paths, o.preview ? "rgba(90,64,8,0.55)" : "#26313c", cell * 0.21);
  if (style && o.fill > 0.02 && !o.preview) {
    const wdt = cell * 0.21 * Math.min(1, 0.35 + o.fill * 0.65);
    strokePipePaths(ctx, paths, style.core, wdt);
    if (detail) {
      const period = cell * 0.36;
      const phaseCoord = dirs.length === 2 && dirs[0]?.dy !== 0 && dirs[1]?.dy !== 0
        ? o.wy
        : dirs.length === 2 && dirs[0]?.dx !== 0 && dirs[1]?.dx !== 0
          ? o.wx
          : o.wx + o.wy;
      const offset = -((o.time * cell * 0.55 * o.flowSign + phaseCoord * cell) % period);
      strokePipePaths(ctx, paths, style.flow, Math.max(1.6, cell * 0.09), 0, 0, {
        pattern: [cell * 0.14, cell * 0.22],
        offset,
      });
      if (!junction) {
        // glass glint along the channel
        strokePipePaths(ctx, paths, "rgba(255,255,255,0.35)", Math.max(1, cell * 0.035), -cell * 0.04, -cell * 0.045);
      }
    }
  } else if (!o.preview && detail && !junction) {
    // empty pipe: faint hollow centre so it reads as waiting, not broken
    strokePipePaths(ctx, paths, "rgba(190,205,218,0.28)", Math.max(1.2, cell * 0.05));
  }
  // flange only where the deck lands on a ground pipe
  if (o.elev) {
    for (const d of dirs) {
      if (d.kind !== "ground") continue;
      drawFlange(
        ctx,
        cx + d.dx * cell * 0.5,
        cy + d.dy * cell * 0.5 + cell * 0.09,
        d.dx, d.dy, cell, o.preview,
      );
    }
  }
  // hub on junction / end / isolated cells, no wider than the tube
  // (straight and curve stay clean, one continuous surface)
  if (!straight && !isCurve) {
    const r = cell * 0.21;
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.arc(cx + cell * 0.02, cy + cell * 0.04, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.preview ? "#ffc93c" : o.elev ? "#a3b0bc" : "#93a1ae";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = o.preview ? "rgba(122,90,10,0.9)" : caveTheme ? "#2c2838" : "#323b45";
    ctx.lineWidth = Math.max(1.4, cell * 0.04);
    ctx.stroke();
    ctx.fillStyle = style && o.fill > 0.02 && !o.preview ? style.core : "#26313c";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    if (detail && !o.preview) {
      ctx.fillStyle = "#39434e";
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, Math.max(1.1, cell * 0.035), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawItemShape(
  ctx: CanvasRenderingContext2D,
  item: ItemId,
  cx: number,
  cy: number,
  size: number,
) {
  const u = size;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(cx - u * 0.3, cy + u * 0.18, u * 0.62, u * 0.16);
  ctx.fillStyle = ITEM_COLOR[item];
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = Math.max(1, u * 0.05);
  if (item === "lunarCore" || item === "beachCore") {
    // finais das expansões: núcleo prateado com anel / farol em miniatura
    if (item === "lunarCore") {
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, u * 0.42);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.55, "#c9d4e2");
      grad.addColorStop(1, "#7d8aa0");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#ffd94a";
      ctx.lineWidth = Math.max(2, u * 0.07);
      ctx.beginPath();
      ctx.ellipse(cx, cy, u * 0.46, u * 0.18, -0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#5d6a80";
      ctx.beginPath();
      ctx.arc(cx - u * 0.12, cy - u * 0.08, u * 0.07, 0, Math.PI * 2);
      ctx.arc(cx + u * 0.14, cy + u * 0.1, u * 0.055, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#f5f0e6";
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.2, cy + u * 0.38);
      ctx.lineTo(cx - u * 0.12, cy - u * 0.18);
      ctx.lineTo(cx + u * 0.12, cy - u * 0.18);
      ctx.lineTo(cx + u * 0.2, cy + u * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e5484d";
      ctx.fillRect(cx - u * 0.155, cy - u * 0.02, u * 0.31, u * 0.13);
      ctx.fillRect(cx - u * 0.185, cy + u * 0.24, u * 0.37, u * 0.13);
      ctx.fillStyle = "#2e3238";
      ctx.fillRect(cx - u * 0.16, cy - u * 0.32, u * 0.32, u * 0.14);
      ctx.fillStyle = "#ffd94a";
      ctx.beginPath();
      ctx.arc(cx, cy - u * 0.25, u * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,217,74,0.4)";
      ctx.beginPath();
      ctx.moveTo(cx + u * 0.08, cy - u * 0.28);
      ctx.lineTo(cx + u * 0.48, cy - u * 0.42);
      ctx.lineTo(cx + u * 0.48, cy - u * 0.08);
      ctx.closePath();
      ctx.fill();
    }
  } else if (item === "factoryCore") {
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, u * 0.42);
    grad.addColorStop(0, "#fff6c8");
    grad.addColorStop(0.55, "#ffd94a");
    grad.addColorStop(1, "#c9a227");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#8a6d1f";
    ctx.lineWidth = Math.max(2, u * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.44, 0.4, 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.44, 3.5, 5.5);
    ctx.stroke();
  } else if (item === "exoticMatter" || item === "antimatterCell" || item === "uraniumCell") {
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(cx - u * 0.11, cy - u * 0.12, u * 0.1, 0, Math.PI * 2);
    ctx.fill();
    if (item !== "exoticMatter") {
      ctx.strokeStyle = item === "uraniumCell" ? "#1f6e2e" : "#e85ad0";
      ctx.lineWidth = Math.max(2, u * 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (item === "ice") {
    ctx.fillRect(cx - u * 0.3, cy - u * 0.28, u * 0.6, u * 0.56);
    ctx.strokeRect(cx - u * 0.3, cy - u * 0.28, u * 0.6, u * 0.56);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.fillRect(cx - u * 0.3, cy - u * 0.28, u * 0.6, u * 0.18);
    ctx.strokeStyle = "rgba(90,160,200,0.8)";
    ctx.lineWidth = Math.max(1.2, u * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.18, cy + u * 0.02);
    ctx.lineTo(cx + u * 0.02, cy + u * 0.14);
    ctx.lineTo(cx + u * 0.2, cy - u * 0.02);
    ctx.stroke();
  } else if (item === "battery") {
    ctx.fillRect(cx - u * 0.2, cy - u * 0.32, u * 0.4, u * 0.64);
    ctx.strokeRect(cx - u * 0.2, cy - u * 0.32, u * 0.4, u * 0.64);
    ctx.fillStyle = "#8a6d1f";
    ctx.fillRect(cx - u * 0.09, cy - u * 0.42, u * 0.18, u * 0.1);
    ctx.fillStyle = "#3fae6a";
    ctx.fillRect(cx - u * 0.14, cy - u * 0.05, u * 0.28, u * 0.3);
  } else if (item === "quantumComputer" || item === "advancedCircuit") {
    ctx.fillRect(cx - u * 0.38, cy - u * 0.3, u * 0.76, u * 0.6);
    ctx.strokeRect(cx - u * 0.38, cy - u * 0.3, u * 0.76, u * 0.6);
    ctx.fillStyle = item === "quantumComputer" ? "#3ad6e8" : "#ffd94a";
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = Math.max(1.5, u * 0.05);
    for (const ox of [-0.26, 0.26]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox * u, cy - u * 0.2);
      ctx.lineTo(cx + ox * u, cy + u * 0.2);
      ctx.stroke();
    }
  } else if (item === "nuclearWaste") {
    ctx.fillRect(cx - u * 0.26, cy - u * 0.34, u * 0.52, u * 0.68);
    ctx.strokeRect(cx - u * 0.26, cy - u * 0.34, u * 0.52, u * 0.68);
    ctx.fillStyle = "#2e3238";
    ctx.fillRect(cx - u * 0.26, cy - u * 0.1, u * 0.52, u * 0.18);
    ctx.fillStyle = "#ffd94a";
    ctx.font = `bold ${Math.max(9, u * 0.34)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("☢", cx, cy);
  } else if (item === "regolith" || item === "ilmenite" || item === "salt" || item === "palmWood" || item === "pearl" || item === "coral" || item === "helium3") {
    if (item === "palmWood") {
      // tronco de palmeira com anéis e copa
      ctx.fillRect(cx - u * 0.13, cy - u * 0.18, u * 0.26, u * 0.52);
      ctx.strokeRect(cx - u * 0.13, cy - u * 0.18, u * 0.26, u * 0.52);
      ctx.fillStyle = "#7a5a2e";
      for (const f of [-0.05, 0.1, 0.24]) ctx.fillRect(cx - u * 0.13, cy + u * f, u * 0.26, u * 0.05);
      ctx.strokeStyle = "#2f8e4a";
      ctx.lineWidth = Math.max(2, u * 0.08);
      ctx.lineCap = "round";
      for (const a of [-2.6, -1.9, -1.2, -0.5]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - u * 0.2);
        ctx.quadraticCurveTo(cx + Math.cos(a) * u * 0.3, cy - u * 0.2 + Math.sin(a) * u * 0.24, cx + Math.cos(a) * u * 0.42, cy - u * 0.08 + Math.sin(a) * u * 0.2);
        ctx.stroke();
      }
    } else if (item === "pearl") {
      ctx.fillStyle = "#e8a8bc";
      ctx.beginPath();
      ctx.ellipse(cx, cy + u * 0.08, u * 0.38, u * 0.26, 0, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff0f6";
      ctx.beginPath();
      ctx.arc(cx, cy - u * 0.06, u * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.arc(cx - u * 0.07, cy - u * 0.14, u * 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === "coral") {
      ctx.strokeStyle = ITEM_COLOR.coral;
      ctx.lineWidth = Math.max(2.5, u * 0.13);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx, cy + u * 0.36);
      ctx.quadraticCurveTo(cx - u * 0.05, cy, cx + u * 0.04, cy - u * 0.36);
      ctx.moveTo(cx, cy + u * 0.05);
      ctx.quadraticCurveTo(cx - u * 0.24, cy - u * 0.08, cx - u * 0.3, cy - u * 0.28);
      ctx.moveTo(cx, cy - u * 0.12);
      ctx.quadraticCurveTo(cx + u * 0.22, cy - u * 0.2, cx + u * 0.3, cy - u * 0.38);
      ctx.stroke();
      ctx.fillStyle = "#ffe8f0";
      for (const [ox, oy] of [[0.04, -0.36], [-0.3, -0.28], [0.3, -0.38]] as const) {
        ctx.beginPath();
        ctx.arc(cx + ox * u, cy + oy * u, u * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item === "helium3") {
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, u * 0.4);
      grad.addColorStop(0, "#fff6c8");
      grad.addColorStop(0.6, "#ffd94a");
      grad.addColorStop(1, "#d9a91f");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(160,110,20,0.8)";
      ctx.lineWidth = Math.max(1.5, u * 0.05);
      ctx.beginPath();
      ctx.ellipse(cx, cy, u * 0.42, u * 0.16, -0.4, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // regolito/ilmenita/sal: montinho com grãos
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.38, cy + u * 0.28);
      ctx.quadraticCurveTo(cx, cy - u * 0.44, cx + u * 0.38, cy + u * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = item === "ilmenite" ? "#c4aaff" : item === "salt" ? "#9ad4e8" : "#ffffff";
      for (const [ox, oy] of [[-0.16, 0.06], [0.06, -0.12], [0.2, 0.14], [-0.02, 0.18]] as const) {
        ctx.fillRect(cx + ox * u, cy + oy * u, u * 0.08, u * 0.08);
      }
    }
  } else if (item === "ironOre" || item === "copperOre" || item === "coal" || item === "quartz" || item === "goldOre" || item === "titaniumOre" || item === "uraniumOre") {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.34, cy + u * 0.22);
    ctx.lineTo(cx - u * 0.16, cy - u * 0.26);
    ctx.lineTo(cx + u * 0.14, cy - u * 0.34);
    ctx.lineTo(cx + u * 0.36, cy + u * 0.05);
    ctx.lineTo(cx + u * 0.2, cy + u * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = item === "coal" ? "#55555e" : item === "ironOre" ? "#f2d3ae" : item === "quartz" ? "#ffffff" : item === "goldOre" ? "#fff0a0" : item === "titaniumOre" ? "#ffffff" : item === "uraniumOre" ? "#c8ffc0" : "#3fb8a6";
    ctx.fillRect(cx - u * 0.12, cy - u * 0.14, u * 0.16, u * 0.13);
    ctx.fillRect(cx + u * 0.1, cy + u * 0.02, u * 0.13, u * 0.11);
  } else if (item === "crystal" || item === "energyCrystal") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - u * 0.4);
    ctx.lineTo(cx + u * 0.22, cy - u * 0.05);
    ctx.lineTo(cx + u * 0.12, cy + u * 0.36);
    ctx.lineTo(cx - u * 0.12, cy + u * 0.36);
    ctx.lineTo(cx - u * 0.22, cy - u * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    ctx.moveTo(cx, cy - u * 0.4);
    ctx.lineTo(cx, cy + u * 0.36);
    ctx.stroke();
  } else if (item === "plastic" || item === "rubber") {
    ctx.fillRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    ctx.strokeRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    ctx.fillStyle = item === "rubber" ? "#55555e" : "#c9ccd4";
    ctx.fillRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.14);
  } else if (item === "circuit") {
    ctx.fillRect(cx - u * 0.38, cy - u * 0.3, u * 0.76, u * 0.6);
    ctx.strokeRect(cx - u * 0.38, cy - u * 0.3, u * 0.76, u * 0.6);
    ctx.strokeStyle = "#ffd94a";
    ctx.lineWidth = Math.max(1.5, u * 0.05);
    for (const oy of [-0.16, 0, 0.16]) {
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.3, cy + oy * u);
      ctx.lineTo(cx + u * 0.05, cy + oy * u);
      ctx.lineTo(cx + u * 0.18, cy + (oy + 0.12) * u);
      ctx.stroke();
    }
    ctx.fillStyle = "#22262c";
    ctx.fillRect(cx - u * 0.12, cy - u * 0.12, u * 0.24, u * 0.24);
  } else if (item === "fuel") {
    ctx.fillRect(cx - u * 0.26, cy - u * 0.34, u * 0.52, u * 0.68);
    ctx.strokeRect(cx - u * 0.26, cy - u * 0.34, u * 0.52, u * 0.68);
    ctx.fillStyle = "#8a2328";
    ctx.fillRect(cx - u * 0.26, cy - u * 0.34, u * 0.52, u * 0.16);
    ctx.strokeStyle = "#ffd970";
    ctx.lineWidth = Math.max(2, u * 0.07);
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.16, cy - u * 0.05);
    ctx.lineTo(cx + u * 0.16, cy + u * 0.24);
    ctx.moveTo(cx + u * 0.16, cy - u * 0.05);
    ctx.lineTo(cx - u * 0.16, cy + u * 0.24);
    ctx.stroke();
  } else if (item === "ironIngot" || item === "copperIngot" || item === "goldIngot" || item === "titaniumIngot") {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.38, cy + u * 0.2);
    ctx.lineTo(cx - u * 0.24, cy - u * 0.2);
    ctx.lineTo(cx + u * 0.24, cy - u * 0.2);
    ctx.lineTo(cx + u * 0.38, cy + u * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(cx - u * 0.24, cy - u * 0.2, u * 0.48, u * 0.1);
  } else if (item === "shieldPlate" || item === "moonAlloy" || item === "sailCloth" || item === "compass") {
    if (item === "compass") {
      ctx.fillStyle = "#c9a227";
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f5f0e6";
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e5484d";
      ctx.beginPath();
      ctx.moveTo(cx, cy - u * 0.26);
      ctx.lineTo(cx + u * 0.08, cy);
      ctx.lineTo(cx - u * 0.08, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#3a6ab5";
      ctx.beginPath();
      ctx.moveTo(cx, cy + u * 0.26);
      ctx.lineTo(cx + u * 0.08, cy);
      ctx.lineTo(cx - u * 0.08, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#2e3238";
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.055, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === "sailCloth") {
      // vela triangular no mastro
      ctx.strokeStyle = "#7a5a2e";
      ctx.lineWidth = Math.max(2, u * 0.07);
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.3, cy - u * 0.4);
      ctx.lineTo(cx - u * 0.3, cy + u * 0.38);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.26, cy - u * 0.36);
      ctx.quadraticCurveTo(cx + u * 0.3, cy - u * 0.05, cx - u * 0.26, cy + u * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = Math.max(1, u * 0.05);
      ctx.stroke();
      ctx.strokeStyle = "rgba(160,120,60,0.7)";
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.26, cy - u * 0.1);
      ctx.quadraticCurveTo(cx + u * 0.12, cy - u * 0.02, cx - u * 0.26, cy + u * 0.08);
      ctx.stroke();
    } else {
      // placa de blindagem / liga lunar: placa com anel de escudo ou lua
      ctx.fillRect(cx - u * 0.38, cy - u * 0.3, u * 0.76, u * 0.6);
      ctx.strokeRect(cx - u * 0.38, cy - u * 0.3, u * 0.76, u * 0.6);
      if (item === "shieldPlate") {
        ctx.strokeStyle = "#7ad6f5";
        ctx.lineWidth = Math.max(2, u * 0.08);
        ctx.beginPath();
        ctx.arc(cx, cy, u * 0.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#dff6ff";
        ctx.beginPath();
        ctx.arc(cx, cy, u * 0.07, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#f5f0d8";
        ctx.beginPath();
        ctx.arc(cx + u * 0.04, cy, u * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ITEM_COLOR.moonAlloy;
        ctx.beginPath();
        ctx.arc(cx + u * 0.13, cy - u * 0.05, u * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#5d6a76";
      for (const [ox, oy] of [[-0.28, -0.18], [0.28, -0.18], [-0.28, 0.18], [0.28, 0.18]] as const) {
        ctx.beginPath();
        ctx.arc(cx + ox * u, cy + oy * u, u * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (item === "ironPlate" || item === "reinforcedPlate" || item === "titaniumAlloy") {
    ctx.fillRect(cx - u * 0.38, cy - u * 0.28, u * 0.76, u * 0.56);
    ctx.strokeRect(cx - u * 0.38, cy - u * 0.28, u * 0.76, u * 0.56);
    if (item === "reinforcedPlate") {
      ctx.strokeStyle = "#5d7186";
      ctx.lineWidth = Math.max(2, u * 0.09);
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.38, cy - u * 0.28);
      ctx.lineTo(cx + u * 0.38, cy + u * 0.28);
      ctx.moveTo(cx + u * 0.38, cy - u * 0.28);
      ctx.lineTo(cx - u * 0.38, cy + u * 0.28);
      ctx.stroke();
    }
    ctx.fillStyle = "#5d6a76";
    for (const [ox, oy] of [[-0.26, -0.16], [0.26, -0.16], [-0.26, 0.16], [0.26, 0.16]] as const) {
      ctx.beginPath();
      ctx.arc(cx + ox * u, cy + oy * u, u * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item === "screw") {
    // little bolt: hex head + threaded shaft
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const hx = cx - u * 0.14 + Math.cos(a) * u * 0.17;
      const hy = cy - u * 0.12 + Math.sin(a) * u * 0.17;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(cx - u * 0.05, cy - u * 0.02, u * 0.16, u * 0.34);
    ctx.strokeStyle = "#8a9099";
    ctx.lineWidth = Math.max(1.5, u * 0.05);
    for (const f of [0.08, 0.18, 0.28]) {
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.07, cy + u * f);
      ctx.lineTo(cx + u * 0.13, cy + u * (f + 0.05));
      ctx.stroke();
    }
  } else if (item === "modularFrame") {
    ctx.lineWidth = Math.max(2.5, u * 0.13);
    ctx.strokeStyle = ITEM_COLOR.modularFrame;
    ctx.strokeRect(cx - u * 0.32, cy - u * 0.32, u * 0.64, u * 0.64);
    ctx.lineWidth = Math.max(2, u * 0.09);
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.32, cy);
    ctx.lineTo(cx + u * 0.32, cy);
    ctx.moveTo(cx, cy - u * 0.32);
    ctx.lineTo(cx, cy + u * 0.32);
    ctx.stroke();
  } else if (item === "orePowder" || item === "sand" || item === "sulfur") {
    // little heap of powder/grains
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.36, cy + u * 0.26);
    ctx.quadraticCurveTo(cx, cy - u * 0.42, cx + u * 0.36, cy + u * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (const [ox, oy] of [[-0.14, 0.05], [0.08, -0.08], [0.18, 0.12]] as const) {
      ctx.fillRect(cx + ox * u, cy + oy * u, u * 0.07, u * 0.07);
    }
  } else if (item === "glass" || item === "temperedGlass" || item === "lunarGlass" || item === "seaGlass") {
    ctx.globalAlpha = item === "glass" || item === "seaGlass" ? 0.8 : 0.95;
    ctx.fillRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    ctx.globalAlpha = 1;
    ctx.strokeRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(1.5, u * 0.06);
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.2, cy + u * 0.2);
    ctx.lineTo(cx + u * 0.05, cy - u * 0.22);
    ctx.stroke();
    if (item === "temperedGlass") {
      ctx.strokeStyle = "#2e6e8e";
      ctx.strokeRect(cx - u * 0.26, cy - u * 0.22, u * 0.52, u * 0.44);
    }
  } else if (item === "steel" || item === "steelStructure") {
    if (item === "steel") {
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.38, cy + u * 0.2);
      ctx.lineTo(cx - u * 0.24, cy - u * 0.2);
      ctx.lineTo(cx + u * 0.24, cy - u * 0.2);
      ctx.lineTo(cx + u * 0.38, cy + u * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#d8ecf5";
      ctx.fillRect(cx - u * 0.24, cy - u * 0.2, u * 0.48, u * 0.1);
    } else {
      ctx.lineWidth = Math.max(2.5, u * 0.13);
      ctx.strokeStyle = ITEM_COLOR.steelStructure;
      ctx.strokeRect(cx - u * 0.34, cy - u * 0.32, u * 0.68, u * 0.64);
      ctx.lineWidth = Math.max(2, u * 0.09);
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.34, cy + u * 0.32);
      ctx.lineTo(cx + u * 0.34, cy - u * 0.32);
      ctx.stroke();
      ctx.fillStyle = "#bfe8f5";
      ctx.fillRect(cx - u * 0.12, cy - u * 0.1, u * 0.24, u * 0.2);
    }
  } else if (item === "acid") {
    ctx.fillRect(cx - u * 0.2, cy - u * 0.18, u * 0.4, u * 0.5);
    ctx.strokeRect(cx - u * 0.2, cy - u * 0.18, u * 0.4, u * 0.5);
    ctx.fillStyle = "#5d7a1f";
    ctx.fillRect(cx - u * 0.1, cy - u * 0.34, u * 0.2, u * 0.16);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    ctx.arc(cx - u * 0.06, cy + u * 0.12, u * 0.06, 0, Math.PI * 2);
    ctx.arc(cx + u * 0.08, cy + u * 0.22, u * 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === "quartzLens") {
    ctx.beginPath();
    ctx.ellipse(cx, cy, u * 0.18, u * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(1.5, u * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.05, cy - u * 0.24);
    ctx.lineTo(cx - u * 0.05, cy + u * 0.1);
    ctx.stroke();
  } else if (item === "magnet") {
    ctx.lineWidth = Math.max(3, u * 0.2);
    ctx.strokeStyle = ITEM_COLOR.magnet;
    ctx.beginPath();
    ctx.arc(cx, cy - u * 0.02, u * 0.24, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.24, cy - u * 0.02);
    ctx.lineTo(cx - u * 0.24, cy + u * 0.3);
    ctx.moveTo(cx + u * 0.24, cy - u * 0.02);
    ctx.lineTo(cx + u * 0.24, cy + u * 0.3);
    ctx.stroke();
    ctx.fillStyle = "#e8e8ec";
    ctx.fillRect(cx - u * 0.34, cy + u * 0.2, u * 0.2, u * 0.14);
    ctx.fillRect(cx + u * 0.14, cy + u * 0.2, u * 0.2, u * 0.14);
  } else if (item === "titaniumScrew") {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const hx = cx - u * 0.14 + Math.cos(a) * u * 0.17;
      const hy = cy - u * 0.12 + Math.sin(a) * u * 0.17;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(cx - u * 0.05, cy - u * 0.02, u * 0.16, u * 0.34);
    ctx.strokeStyle = "#7fc4de";
    ctx.lineWidth = Math.max(1.5, u * 0.05);
    for (const f of [0.08, 0.18, 0.28]) {
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.07, cy + u * f);
      ctx.lineTo(cx + u * 0.13, cy + u * (f + 0.05));
      ctx.stroke();
    }
  } else if (item === "carbonFiber" || item === "industrialFabric" || item === "polymer") {
    ctx.fillRect(cx - u * 0.36, cy - u * 0.28, u * 0.72, u * 0.56);
    ctx.strokeRect(cx - u * 0.36, cy - u * 0.28, u * 0.72, u * 0.56);
    ctx.strokeStyle = item === "carbonFiber" ? "#5a626c" : "rgba(255,255,255,0.65)";
    ctx.lineWidth = Math.max(1.2, u * 0.045);
    for (const f of [-0.14, 0, 0.14]) {
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.36, cy + u * f);
      ctx.lineTo(cx + u * 0.36, cy + u * f);
      ctx.stroke();
    }
    if (item !== "polymer") {
      for (const f of [-0.18, 0, 0.18]) {
        ctx.beginPath();
        ctx.moveTo(cx + u * f, cy - u * 0.28);
        ctx.lineTo(cx + u * f, cy + u * 0.28);
        ctx.stroke();
      }
    }
  } else if (item === "memoryChip" || item === "solidFuel") {
    ctx.fillRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    ctx.strokeRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    if (item === "memoryChip") {
      ctx.fillStyle = "#1f6e5a";
      ctx.fillRect(cx - u * 0.16, cy - u * 0.14, u * 0.32, u * 0.28);
      ctx.strokeStyle = "#ffd94a";
      ctx.lineWidth = Math.max(1.5, u * 0.05);
      for (const ox of [-0.24, -0.08, 0.08, 0.24]) {
        ctx.beginPath();
        ctx.moveTo(cx + ox * u, cy - u * 0.3);
        ctx.lineTo(cx + ox * u, cy - u * 0.14);
        ctx.moveTo(cx + ox * u, cy + u * 0.14);
        ctx.lineTo(cx + ox * u, cy + u * 0.3);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = "#e8863f";
      ctx.beginPath();
      ctx.moveTo(cx, cy - u * 0.18);
      ctx.quadraticCurveTo(cx + u * 0.16, cy + u * 0.02, cx + u * 0.08, cy + u * 0.18);
      ctx.quadraticCurveTo(cx, cy + u * 0.26, cx - u * 0.08, cy + u * 0.18);
      ctx.quadraticCurveTo(cx - u * 0.16, cy + u * 0.02, cx, cy - u * 0.18);
      ctx.fill();
    }
  } else if (item === "gear") {
    // toothed gear
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const a2 = a + Math.PI / 8;
      ctx.lineTo(cx + Math.cos(a) * u * 0.38, cy + Math.sin(a) * u * 0.38);
      ctx.lineTo(cx + Math.cos(a2) * u * 0.29, cy + Math.sin(a2) * u * 0.29);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2b2f36";
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === "electricMotor") {
    ctx.fillRect(cx - u * 0.36, cy - u * 0.26, u * 0.56, u * 0.52);
    ctx.strokeRect(cx - u * 0.36, cy - u * 0.26, u * 0.56, u * 0.52);
    ctx.strokeStyle = "#e8b23a";
    ctx.lineWidth = Math.max(1.5, u * 0.06);
    for (const f of [-0.14, 0, 0.14]) {
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.3, cy + u * f);
      ctx.lineTo(cx + u * 0.14, cy + u * f);
      ctx.stroke();
    }
    ctx.fillStyle = "#d8d8de";
    ctx.fillRect(cx + u * 0.2, cy - u * 0.07, u * 0.2, u * 0.14);
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = Math.max(1, u * 0.04);
    ctx.strokeRect(cx + u * 0.2, cy - u * 0.07, u * 0.2, u * 0.14);
  } else if (item === "microprocessor" || item === "moduleOverclock" || item === "moduleEfficiency") {
    // chip / module card: pins + glyph (bolt = overclock, leaf-ish arc = efficiency)
    ctx.fillRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    ctx.strokeRect(cx - u * 0.34, cy - u * 0.3, u * 0.68, u * 0.6);
    ctx.strokeStyle = "#ffd94a";
    ctx.lineWidth = Math.max(1.5, u * 0.05);
    for (const ox of [-0.2, 0, 0.2]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox * u, cy - u * 0.42);
      ctx.lineTo(cx + ox * u, cy - u * 0.3);
      ctx.moveTo(cx + ox * u, cy + u * 0.3);
      ctx.lineTo(cx + ox * u, cy + u * 0.42);
      ctx.stroke();
    }
    if (item === "moduleOverclock") {
      ctx.fillStyle = "#fff3c4";
      ctx.beginPath();
      ctx.moveTo(cx + u * 0.06, cy - u * 0.2);
      ctx.lineTo(cx - u * 0.12, cy + u * 0.03);
      ctx.lineTo(cx - u * 0.01, cy + u * 0.03);
      ctx.lineTo(cx - u * 0.06, cy + u * 0.2);
      ctx.lineTo(cx + u * 0.12, cy - u * 0.03);
      ctx.lineTo(cx + u * 0.01, cy - u * 0.03);
      ctx.closePath();
      ctx.fill();
    } else if (item === "moduleEfficiency") {
      ctx.strokeStyle = "#eaffea";
      ctx.lineWidth = Math.max(2, u * 0.07);
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.16, Math.PI * 0.15, Math.PI * 1.55);
      ctx.stroke();
      ctx.fillStyle = "#eaffea";
      ctx.beginPath();
      ctx.arc(cx + u * 0.13, cy - u * 0.13, u * 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#123524";
      ctx.fillRect(cx - u * 0.15, cy - u * 0.13, u * 0.3, u * 0.26);
    }
  } else if (item === "compositeArmor") {
    // shield plate
    ctx.beginPath();
    ctx.moveTo(cx, cy - u * 0.4);
    ctx.lineTo(cx + u * 0.32, cy - u * 0.24);
    ctx.lineTo(cx + u * 0.32, cy + u * 0.08);
    ctx.quadraticCurveTo(cx + u * 0.3, cy + u * 0.3, cx, cy + u * 0.42);
    ctx.quadraticCurveTo(cx - u * 0.3, cy + u * 0.3, cx - u * 0.32, cy + u * 0.08);
    ctx.lineTo(cx - u * 0.32, cy - u * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = Math.max(1.5, u * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx, cy - u * 0.3);
    ctx.lineTo(cx, cy + u * 0.3);
    ctx.stroke();
  } else if (item === "reprocessedIsotope") {
    // glowing capsule with atom rings
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#eaffea";
    ctx.lineWidth = Math.max(1.2, u * 0.045);
    for (const rot of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, u * 0.24, u * 0.1, rot, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.06, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === "silicon" || item === "aluminumIngot") {
    // wafer / light ingot slab with sheen
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.34, cy + u * 0.22);
    ctx.lineTo(cx - u * 0.2, cy - u * 0.24);
    ctx.lineTo(cx + u * 0.34, cy - u * 0.24);
    ctx.lineTo(cx + u * 0.2, cy + u * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = Math.max(1.2, u * 0.045);
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.16, cy + u * 0.1);
    ctx.lineTo(cx + u * 0.04, cy - u * 0.16);
    ctx.stroke();
  } else if (item === "bauxite") {
    // rusty aluminium-ore lumps, same read as the terrain node
    for (const [ox, oy, r] of [[-0.16, 0.1, 0.22], [0.14, 0.14, 0.19], [0, -0.14, 0.24]] as const) {
      ctx.fillStyle = "#8e4630";
      ctx.beginPath();
      ctx.arc(cx + ox * u, cy + oy * u, r * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#d98a63";
      ctx.beginPath();
      ctx.arc(cx + (ox - r * 0.3) * u, cy + (oy - r * 0.3) * u, r * u * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item === "lithium") {
    // pale yellow lithium crystals, same read as the terrain node
    for (const [ox, oy, r] of [[-0.18, 0.08, 0.2], [0.16, 0.12, 0.17], [0.02, -0.16, 0.23]] as const) {
      ctx.fillStyle = "#efe6b8";
      ctx.strokeStyle = "#b3a05e";
      ctx.beginPath();
      ctx.moveTo(cx + ox * u, cy + (oy - r * 1.3) * u);
      ctx.lineTo(cx + (ox + r) * u, cy + oy * u);
      ctx.lineTo(cx + ox * u, cy + (oy + r * 1.3) * u);
      ctx.lineTo(cx + (ox - r) * u, cy + oy * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (item === "caveCrystal") {
    // twin glowing shards, cyan + violet
    for (const [ox, oy, hh, col] of [[-0.14, 0.3, 0.62, "#35d6c4"], [0.16, 0.32, 0.48, "#8a6ee8"]] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx + ox * u, cy + (oy - hh) * u);
      ctx.lineTo(cx + (ox + 0.17) * u, cy + oy * u);
      ctx.lineTo(cx + (ox - 0.17) * u, cy + oy * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = Math.max(1, u * 0.04);
      ctx.beginPath();
      ctx.moveTo(cx + ox * u, cy + (oy - hh) * u);
      ctx.lineTo(cx + ox * u, cy + oy * u);
      ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
    }
  } else if (item === "obsidian") {
    // black-violet glass shard with a bright edge
    ctx.beginPath();
    ctx.moveTo(cx, cy - u * 0.42);
    ctx.lineTo(cx + u * 0.26, cy + u * 0.3);
    ctx.lineTo(cx - u * 0.26, cy + u * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(196,170,255,0.9)";
    ctx.lineWidth = Math.max(1.5, u * 0.06);
    ctx.beginPath();
    ctx.moveTo(cx, cy - u * 0.42);
    ctx.lineTo(cx + u * 0.26, cy + u * 0.3);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(cx - u * 0.14, cy - u * 0.08, u * 0.07, u * 0.07);
  } else if (item === "thermalCore") {
    // molten heart in a dark stone ring: the cave finale
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, u * 0.4);
    grad.addColorStop(0, "#fff0b0");
    grad.addColorStop(0.5, "#ff8a2e");
    grad.addColorStop(1, "#c73e12");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3a2b52";
    ctx.lineWidth = Math.max(2.5, u * 0.11);
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.42, 0.3, 2.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.42, 3.4, 5.6);
    ctx.stroke();
    ctx.fillStyle = "#4ae8d8";
    ctx.beginPath();
    ctx.moveTo(cx, cy - u * 0.52);
    ctx.lineTo(cx + u * 0.09, cy - u * 0.36);
    ctx.lineTo(cx - u * 0.09, cy - u * 0.36);
    ctx.closePath();
    ctx.fill();
  } else {
    // copper wire / cable coil (cable is thicker and darker)
    ctx.lineWidth = Math.max(2, u * (item === "cable" ? 0.17 : 0.11));
    ctx.strokeStyle = ITEM_COLOR[item];
    for (const r of [0.3, 0.18]) {
      ctx.beginPath();
      ctx.arc(cx, cy, u * r, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (item === "cable") {
      ctx.fillStyle = "#8a4a1f";
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const BUILDING_STYLE: Record<BuildingKind, { body: string; top: string; trim: string }> = {
  miner: { body: "#8a6d3b", top: "#c9a227", trim: "#5d4a26" },
  furnace: { body: "#6b6f76", top: "#8b9097", trim: "#43464c" },
  constructor: { body: "#3e6e8e", top: "#5b93b5", trim: "#2a4c63" },
  generator: { body: "#7a4a2b", top: "#a0683c", trim: "#523118" },
  chest: { body: "#9a6a35", top: "#b98548", trim: "#6e4a22" },
  splitter: { body: "#4a7a5c", top: "#63a37b", trim: "#2f5240" },
  merger: { body: "#6a5a8e", top: "#8a76b5", trim: "#463a63" },
  extractor: { body: "#3a3f47", top: "#565d68", trim: "#22262c" },
  tank: { body: "#7d8894", top: "#a7b2bd", trim: "#525c66" },
  refinery: { body: "#8e5a3e", top: "#b57a52", trim: "#5f3a26" },
  fuelGenerator: { body: "#8e3a3e", top: "#b55255", trim: "#5f2629" },
  dronePad: { body: "#3e5a8e", top: "#527ab5", trim: "#263a5f" },
  delivery: { body: "#7a6a2b", top: "#a68f3c", trim: "#524618" },
  lamp: { body: "#4a4f57", top: "#666d78", trim: "#2e3238" },
  fence: { body: "#8a6a45", top: "#a9855a", trim: "#5f472c" },
  sign: { body: "#9a7a4a", top: "#bfa06a", trim: "#6e552f" },
  wall: { body: "#7d8894", top: "#a7b2bd", trim: "#454e59" },
  banner: { body: "#6e5638", top: "#c9a227", trim: "#46371f" },
  waterPump: { body: "#3e6e9e", top: "#5b93c4", trim: "#2a4c6e" },
  hydroGenerator: { body: "#2e7a8e", top: "#45a3b8", trim: "#1f5463" },
  oilGenerator: { body: "#4a3a2b", top: "#6e563c", trim: "#33261a" },
  assembler: { body: "#5c4a8e", top: "#7d66b5", trim: "#3a2e5f" },
  advancedAssembler: { body: "#6e2e7a", top: "#9445a3", trim: "#47204f" },
  nuclearReactor: { body: "#5c6e5a", top: "#7d947a", trim: "#3a4738" },
  fusionReactor: { body: "#2e5c7a", top: "#4580a3", trim: "#1f3d52" },
  voidGenerator: { body: "#33244a", top: "#4a3568", trim: "#1e1430" },
  accumulator: { body: "#7a6a2e", top: "#a38f45", trim: "#524618" },
  solarPanel: { body: "#2b4a7a", top: "#3a6ab5", trim: "#1c3254" },
  batteryBank: { body: "#4a5a3a", top: "#6a7f52", trim: "#33402a" },
  batteryBank2: { body: "#2e5a6e", top: "#45809a", trim: "#1f3d4a" },
  storageTerminal: { body: "#8a5a2b", top: "#b57a3c", trim: "#5f3a1a" },
  wasteStorage: { body: "#8e8a3a", top: "#b5b052", trim: "#5f5c26" },
  powerPole: { body: "#7a5a38", top: "#9a7448", trim: "#523d24" },
  bigPowerPole: { body: "#6e5638", top: "#8f7448", trim: "#46371f" },
  silo: { body: "#8d99a2", top: "#b5c2cb", trim: "#5c686f" },
  bigTank: { body: "#7d8894", top: "#a7b2bd", trim: "#525c66" },
  trainStation: { body: "#5c4a38", top: "#7d6650", trim: "#3d2f22" },
  crusher: { body: "#7a5a3a", top: "#a07a4e", trim: "#524026" },
  arcFurnace: { body: "#4a5a6e", top: "#64788e", trim: "#2e3a48" },
  particleAccelerator: { body: "#3a2456", top: "#55357e", trim: "#241539" },
  lavaGenerator: { body: "#4a3226", top: "#6e4a33", trim: "#2e1e14" },
  solarArray: { body: "#24365e", top: "#33549a", trim: "#16233e" },
  powerCentral: { body: "#3a4a63", top: "#52688c", trim: "#26334a" },
  tideGenerator: { body: "#1e6e7a", top: "#2e96a8", trim: "#144a52" },
  windTurbine: { body: "#e8e2d4", top: "#f5f0e6", trim: "#b5ab94" },
  port: { body: "#7a5a38", top: "#9a7448", trim: "#523d24" },
};

function drawArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: Dir,
  size: number,
  color: string,
  dist = 0.42,
) {
  const [dx, dy] = DIR_VEC[dir] ?? [1, 0];
  const ax = cx + dx * size * dist;
  const ay = cy + dy * size * dist;
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ax + dx * size * 0.14, ay + dy * size * 0.14);
  ctx.lineTo(ax - dy * size * 0.11 - dx * size * 0.05, ay + dx * size * 0.11 - dy * size * 0.05);
  ctx.lineTo(ax + dy * size * 0.11 - dx * size * 0.05, ay - dx * size * 0.11 - dy * size * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Intake pipe from a shore pump/extractor/hydro into its lake, with
 *  gentle ripples where it dips in. Classic wells keep the old look.
 *  The intake only ever enters a FREE lake cell: a neighbour pump/hydro
 *  standing in the water is not a junction, so when every lake neighbour
 *  is occupied the pipe stops at this machine's own edge (shore) or the
 *  ripples stay under the machine itself (standing in the lake). */
function drawIntakePipe(
  ctx: CanvasRenderingContext2D,
  b: Building,
  x: number,
  y: number,
  size: number,
  time: number,
  kind: "water" | "oilLake",
  occupied?: (x: number, y: number) => boolean,
) {
  const onLake = terrainAt(b.x, b.y) === kind;
  const freeDir = lakeDirAt(b.x, b.y, kind, occupied);
  // shore machine whose lake neighbours are all taken: short intake to
  // its own edge toward the water, never into the neighbour's cell
  const dir = freeDir ?? (onLake ? null : lakeDirAt(b.x, b.y, kind));
  if (dir === null && !onLake) return;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const fluid = kind === "water" ? "#2e7fd6" : "#3a2410";
  const ripple = (rx: number, ry: number) => {
    for (let i = 0; i < 2; i++) {
      const phase = (time * 0.55 + i * 0.5 + (b.id % 7) * 0.13) % 1;
      ctx.strokeStyle = kind === "water"
        ? `rgba(200,235,255,${0.55 * (1 - phase)})`
        : `rgba(190,160,230,${0.45 * (1 - phase)})`;
      ctx.lineWidth = Math.max(1.4, size * 0.04);
      ctx.beginPath();
      ctx.ellipse(rx, ry, size * (0.1 + phase * 0.3), size * (0.06 + phase * 0.18), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
  if (dir !== null) {
    const [dx, dy] = DIR_VEC[dir] ?? [0, 0];
    const reach = freeDir !== null ? 0.98 : 0.5;
    const ex = cx + dx * size * reach;
    const ey = cy + dy * size * reach;
    // same pipe language as the network: outline, steel, sheen, glass
    // channel with flow dashes running INTO the machine, flanged joint
    // at the machine wall and a screened intake bell in the lake
    const path: PipePath[] = [{ kind: "line", x1: cx, y1: cy, x2: ex, y2: ey }];
    const style = FLUID_STYLE[kind === "water" ? "water" : "oil"] ?? { core: fluid, flow: "#fff" };
    strokePipePaths(ctx, path, "rgba(0,0,0,0.3)", size * 0.34, size * 0.02, size * 0.05);
    strokePipePaths(ctx, path, "#323b45", size * 0.34);
    strokePipePaths(ctx, path, "#93a1ae", size * 0.27);
    strokePipePaths(ctx, path, "rgba(216,228,238,0.8)", size * 0.12, -size * 0.04, -size * 0.05);
    strokePipePaths(ctx, path, "#26313c", size * 0.16);
    strokePipePaths(ctx, path, style.core, size * 0.13);
    const period = size * 0.3;
    strokePipePaths(ctx, path, style.flow, Math.max(1.6, size * 0.07), 0, 0, {
      pattern: [size * 0.11, size * 0.19],
      // path runs centre->lake; positive offset walks dashes back in
      offset: (time * size * 0.45) % period,
    });
    drawFlange(ctx, cx + dx * size * 0.44, cy + dy * size * 0.44, dx, dy, size, false, true);
    ctx.fillStyle = "#66727f";
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#323b45";
    ctx.lineWidth = Math.max(1.4, size * 0.04);
    ctx.stroke();
    ctx.fillStyle = style.core;
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
    if (freeDir !== null) ripple(ex, ey);
  } else {
    ripple(cx, cy + size * 0.34);
  }
}

/** Floor variant colours at wide zoom (LOD / overview). */
const FLOOR_LOD: Record<FloorKind, [string, string]> = {
  concrete: ["#757c85", "#6a7078"],
  metal: ["#5d7186", "#52657a"],
  wood: ["#9a6a35", "#8a5f2e"],
  caveStone: ["#554e66", "#4a4458"],
  crystal: ["#2e7a9e", "#256b8a"],
  moonStone: ["#8d94a4", "#7d8494"],
  deck: ["#b5854d", "#a8793c"],
};

/**
 * One painted floor cell in the game's voxel language. `same` says which
 * neighbours wear the SAME variant: the sector contour (dark edge + gold
 * or crystal-cyan trim on the south) only draws where the sector really
 * ends, so a painted area reads as one floor, never striped per tile.
 */
function drawFloorTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  kind: FloorKind,
  gx: number,
  gy: number,
  same: { n: boolean; s: boolean; w: boolean; e: boolean } = { n: false, s: false, w: false, e: false },
) {
  const parity = (gx + gy) % 2 === 0;
  const detail = size >= 18;
  if (kind === "concrete") {
    ctx.fillStyle = caveTheme ? (parity ? "#4c465c" : "#443e54") : parity ? "#767d86" : "#6d747d";
    ctx.fillRect(x, y, size + 1, size + 1);
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(x, y, size + 1, Math.max(1.5, size * 0.07));
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(x, y + size - Math.max(1.5, size * 0.08), size + 1, Math.max(1.5, size * 0.08));
    if (detail) {
      speckle(ctx, x, y, size, gx, gy, caveTheme ? ["#5a5470", "#3a3548", "#655e7d"] : ["#868e98", "#5f666f", "#7d848d"], 6);
      ctx.strokeStyle = "rgba(0,0,0,0.20)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + size * 0.14, y + size * 0.14, size * 0.72, size * 0.72);
    }
  } else if (kind === "metal") {
    ctx.fillStyle = parity ? "#5d7186" : "#52657a";
    ctx.fillRect(x, y, size + 1, size + 1);
    const sheen = ctx.createLinearGradient(x, y, x + size, y + size);
    sheen.addColorStop(0, "rgba(255,255,255,0.20)");
    sheen.addColorStop(0.45, "rgba(255,255,255,0.02)");
    sheen.addColorStop(1, "rgba(0,0,0,0.20)");
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, size + 1, size + 1);
    ctx.strokeStyle = "rgba(20,28,38,0.55)";
    ctx.lineWidth = Math.max(1, size * 0.035);
    ctx.strokeRect(x + size * 0.08, y + size * 0.08, size * 0.84, size * 0.84);
    if (detail) {
      ctx.strokeStyle = "rgba(216,228,238,0.35)";
      ctx.lineWidth = 1;
      for (const f of [0.34, 0.5, 0.66]) {
        ctx.beginPath();
        ctx.moveTo(x + size * 0.12, y + size * f);
        ctx.lineTo(x + size * 0.88, y + size * f);
        ctx.stroke();
      }
      for (const [ox, oy] of [[0.16, 0.16], [0.84, 0.16], [0.16, 0.84], [0.84, 0.84]] as const) {
        drawRivet(ctx, x + ox * size, y + oy * size, Math.max(1.6, size * 0.045));
      }
    }
  } else if (kind === "wood") {
    const planks = ["#a06a35", "#96652f", "#aa733b", "#8f5f2c"];
    const ph = size / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = planks[(i + (parity ? 0 : 1)) % planks.length] ?? "#96652f";
      ctx.fillRect(x, y + i * ph, size + 1, ph + 1);
      ctx.fillStyle = "rgba(255,230,190,0.13)";
      ctx.fillRect(x, y + i * ph, size + 1, Math.max(1, ph * 0.16));
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(x, y + (i + 1) * ph - Math.max(1, size * 0.025), size + 1, Math.max(1, size * 0.025));
    }
    if (detail) {
      ctx.strokeStyle = "rgba(90,55,20,0.55)";
      ctx.lineWidth = Math.max(1, size * 0.028);
      for (let i = 0; i < 4; i++) {
        const gy0 = y + (i + 0.5) * ph;
        const wob = (hash(gx * 7 + i, gy * 11) - 0.5) * ph * 0.3;
        ctx.beginPath();
        ctx.moveTo(x + size * 0.06, gy0 + wob);
        ctx.quadraticCurveTo(x + size * 0.5, gy0 - wob, x + size * 0.94, gy0 + wob * 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = "#5d4020";
      for (const [ox, oy] of [[0.1, 0.12], [0.9, 0.12], [0.1, 0.88], [0.9, 0.88]] as const) {
        ctx.beginPath();
        ctx.arc(x + ox * size, y + oy * size, Math.max(1.2, size * 0.032), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === "caveStone") {
    ctx.fillStyle = parity ? "#554e66" : "#4a4458";
    ctx.fillRect(x, y, size + 1, size + 1);
    ctx.fillStyle = "rgba(165,243,252,0.10)";
    ctx.fillRect(x, y, size + 1, Math.max(1.5, size * 0.07));
    if (detail) {
      speckle(ctx, x, y, size, gx, gy, ["#655e7d", "#3d374c", "#71688c"], 6);
      ctx.strokeStyle = "rgba(24,20,36,0.65)";
      ctx.lineWidth = Math.max(1, size * 0.032);
      const jx = 0.3 + hash(gx, gy) * 0.4;
      ctx.beginPath();
      ctx.moveTo(x + size * jx, y);
      ctx.lineTo(x + size * (jx + 0.12), y + size * 0.45);
      ctx.lineTo(x + size * (jx - 0.05), y + size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y + size * 0.62);
      ctx.lineTo(x + size * (jx + 0.05), y + size * 0.55);
      ctx.lineTo(x + size, y + size * 0.7);
      ctx.stroke();
      ctx.fillStyle = "rgba(103,232,249,0.8)";
      const sx = x + (0.2 + hash(gx * 3, gy * 5) * 0.6) * size;
      const sy = y + (0.2 + hash(gx * 5, gy * 3) * 0.6) * size;
      ctx.fillRect(sx, sy, Math.max(1.6, size * 0.045), Math.max(1.6, size * 0.045));
    }
  } else if (kind === "moonStone") {
    // piso lunar: laje cinza com craterinhas e brilho de poeira
    ctx.fillStyle = parity ? "#8d94a4" : "#7d8494";
    ctx.fillRect(x, y, size + 1, size + 1);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(x, y, size + 1, Math.max(1.5, size * 0.07));
    if (detail) {
      speckle(ctx, x, y, size, gx, gy, ["#a8aebc", "#5d6474", "#c0c6d0"], 6);
      const cx = x + size * (0.34 + hash(gx * 3, gy * 5) * 0.32);
      const cy = y + size * (0.38 + hash(gx * 5, gy * 3) * 0.3);
      ctx.fillStyle = "rgba(70,76,90,0.55)";
      ctx.beginPath();
      ctx.ellipse(cx, cy, size * 0.2, size * 0.14, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(240,246,255,0.7)";
      ctx.lineWidth = Math.max(1.2, size * 0.04);
      ctx.beginPath();
      ctx.ellipse(cx, cy, size * 0.2, size * 0.14, 0.2, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
  } else if (kind === "deck") {
    // piso de deck: tábuas claras de píer com veios e pregos
    const planks = ["#c49a5e", "#b5854d", "#cda66c", "#ad7c42"];
    const ph = size / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = planks[(i + (parity ? 0 : 2)) % planks.length] ?? "#b5854d";
      ctx.fillRect(x, y + i * ph, size + 1, ph + 1);
      ctx.fillStyle = "rgba(255,240,210,0.2)";
      ctx.fillRect(x, y + i * ph, size + 1, Math.max(1, ph * 0.18));
      ctx.fillStyle = "rgba(70,45,18,0.4)";
      ctx.fillRect(x, y + (i + 1) * ph - Math.max(1, size * 0.028), size + 1, Math.max(1, size * 0.028));
    }
    if (detail) {
      ctx.strokeStyle = "rgba(120,80,35,0.55)";
      ctx.lineWidth = Math.max(1, size * 0.028);
      for (let i = 0; i < 4; i++) {
        const gy0 = y + (i + 0.5) * ph;
        ctx.beginPath();
        ctx.moveTo(x + size * 0.05, gy0);
        ctx.quadraticCurveTo(x + size * 0.5, gy0 + (hash(gx * 7 + i, gy * 11) - 0.5) * ph * 0.35, x + size * 0.95, gy0);
        ctx.stroke();
      }
      ctx.fillStyle = "#6e4a22";
      for (const [ox, oy] of [[0.1, 0.12], [0.9, 0.12], [0.1, 0.88], [0.9, 0.88]] as const) {
        ctx.beginPath();
        ctx.arc(x + ox * size, y + oy * size, Math.max(1.2, size * 0.034), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // crystal: faceted cyan/violet slab with a controlled glow
    ctx.fillStyle = parity ? "#2a5a7a" : "#264e6e";
    ctx.fillRect(x, y, size + 1, size + 1);
    const cx = x + size / 2;
    const cy = y + size / 2;
    const facets: Array<[string, Array<[number, number]>]> = [
      ["#3aa8c9", [[0, 0], [1, 0], [0.5, 0.5]]],
      ["#7a5ae8", [[1, 0], [1, 1], [0.5, 0.5]]],
      ["#2e7a9e", [[1, 1], [0, 1], [0.5, 0.5]]],
      ["#4ac9d8", [[0, 1], [0, 0], [0.5, 0.5]]],
    ];
    for (const [color, pts] of facets) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      pts.forEach(([fx, fy], i) => {
        if (i === 0) ctx.moveTo(x + fx * size, y + fy * size);
        else ctx.lineTo(x + fx * size, y + fy * size);
      });
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(190,250,255,0.65)";
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(cx, cy); ctx.lineTo(x + size, y);
    ctx.moveTo(x, y + size); ctx.lineTo(cx, cy); ctx.lineTo(x + size, y + size);
    ctx.stroke();
    if (detail) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      const sx = x + (0.25 + hash(gx * 7, gy * 3) * 0.5) * size;
      const sy = y + (0.2 + hash(gx * 3, gy * 7) * 0.45) * size;
      const r = Math.max(1.6, size * 0.05);
      ctx.beginPath();
      ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r * 0.35, sy); ctx.lineTo(sx, sy + r); ctx.lineTo(sx - r * 0.35, sy);
      ctx.closePath();
      ctx.fill();
    }
  }
  // sector contour: only where this variant really ends
  const trim = caveTheme || kind === "crystal" || kind === "caveStone" ? "rgba(74,232,216,0.65)"
    : moonTheme || kind === "moonStone" ? "rgba(160,200,255,0.7)"
    : beachTheme || kind === "deck" ? "rgba(64,200,220,0.65)"
    : "rgba(255,201,60,0.55)";
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  const edge = Math.max(1.5, size * 0.045);
  if (!same.n) ctx.fillRect(x, y, size + 1, edge);
  if (!same.w) ctx.fillRect(x, y, edge, size + 1);
  if (!same.e) ctx.fillRect(x + size - edge + 1, y, edge, size + 1);
  if (!same.s) {
    ctx.fillStyle = trim;
    ctx.fillRect(x, y + size - Math.max(2, size * 0.07) + 1, size + 1, Math.max(2, size * 0.07));
  }
}

/** Neighbour directions for a connected decor piece (wall/fence):
 *  [east, south, west, north] — same kind touching that side. */
type DecorDirs = [boolean, boolean, boolean, boolean];

/**
 * Wall / fence as ONE continuous piece: arms reach the shared cell edge
 * wherever the same kind touches, corners/T/crosses join with no gap and
 * no double post; a free end gets a finished cap/post. Isolated pieces
 * draw as a short finished segment.
 */
function drawConnectedDecor(
  ctx: CanvasRenderingContext2D,
  kind: "wall" | "fence",
  x: number,
  y: number,
  size: number,
  dirs: DecorDirs,
  time: number,
  id: number,
) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const any = dirs.some(Boolean);
  const eff: DecorDirs = any ? dirs : [true, false, true, false];
  const vec: Array<[number, number]> = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // ground shadow under the whole union
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  const shadowArm = (wdt: number, ox: number, oy: number) => {
    ctx.fillRect(cx - wdt / 2 + ox, cy - wdt / 2 + oy, wdt, wdt);
    eff.forEach((on, d) => {
      if (!on) return;
      const [vx, vy] = vec[d] ?? [0, 0];
      const reach = any ? size / 2 : size * 0.44;
      if (vx !== 0) ctx.fillRect(vx > 0 ? cx + ox : cx - reach + ox, cy - wdt / 2 + oy, reach, wdt);
      else ctx.fillRect(cx - wdt / 2 + ox, vy > 0 ? cy + oy : cy - reach + oy, wdt, reach);
    });
  };
  if (kind === "wall") {
    const bodyW = size * 0.6;
    const capW = size * 0.44;
    shadowArm(bodyW, size * 0.05, size * 0.09);
    const arm = (wdt: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(cx - wdt / 2, cy - wdt / 2, wdt, wdt);
      eff.forEach((on, d) => {
        if (!on) return;
        const [vx, vy] = vec[d] ?? [0, 0];
        const reach = any ? size / 2 + 1 : size * 0.44;
        if (vx !== 0) ctx.fillRect(vx > 0 ? cx : cx - reach, cy - wdt / 2, reach, wdt);
        else ctx.fillRect(cx - wdt / 2, vy > 0 ? cy : cy - reach, wdt, reach);
      });
    };
    arm(bodyW, caveTheme ? "#4a425e" : "#6e7885");
    arm(capW, caveTheme ? "#655a80" : "#93a1ae");
    // top sheen along the cap
    ctx.fillStyle = caveTheme ? "rgba(165,243,252,0.28)" : "rgba(255,255,255,0.28)";
    const sheenW = size * 0.16;
    ctx.fillRect(cx - capW / 2, cy - capW / 2, capW, sheenW);
    eff.forEach((on, d) => {
      if (!on) return;
      const [vx, vy] = vec[d] ?? [0, 0];
      const reach = any ? size / 2 + 1 : size * 0.44;
      if (vx !== 0) ctx.fillRect(vx > 0 ? cx : cx - reach, cy - capW / 2, reach, sheenW);
      else if (vy < 0) ctx.fillRect(cx - capW / 2, cy - reach, sheenW, reach);
      else ctx.fillRect(cx - capW / 2, cy, sheenW, reach);
    });
    // outer contour only (never a line across a joint)
    ctx.strokeStyle = caveTheme ? "rgba(20,16,32,0.8)" : "rgba(24,30,38,0.75)";
    ctx.lineWidth = Math.max(1.4, size * 0.04);
    ctx.lineCap = "butt";
    const half = bodyW / 2;
    const seg = (x1: number, y1: number, x2: number, y2: number) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };
    eff.forEach((on, d) => {
      const [vx, vy] = vec[d] ?? [0, 0];
      const px = -vy;
      const py = vx;
      const reach = any ? size / 2 + 1 : size * 0.44;
      if (on) {
        for (const sign of [-1, 1]) {
          seg(cx + vx * half + px * sign * half, cy + vy * half + py * sign * half,
              cx + vx * reach + px * sign * half, cy + vy * reach + py * sign * half);
        }
        if (!any) seg(cx + vx * reach - px * half, cy + vy * reach - py * half,
                      cx + vx * reach + px * half, cy + vy * reach + py * half);
      } else {
        seg(cx + vx * half - px * half, cy + vy * half - py * half,
            cx + vx * half + px * half, cy + vy * half + py * half);
      }
    });
    if (size >= 20) {
      // brick joints on the cap + a rivet/crystal stud at the centre
      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.lineWidth = 1;
      eff.forEach((on, d) => {
        if (!on) return;
        const [vx, vy] = vec[d] ?? [0, 0];
        const px = -vy;
        const py = vx;
        const jx = cx + vx * size * 0.32;
        const jy = cy + vy * size * 0.32;
        seg(jx - px * capW / 2, jy - py * capW / 2, jx + px * capW / 2, jy + py * capW / 2);
      });
      if (caveTheme) {
        ctx.fillStyle = `rgba(103,232,249,${0.65 + Math.sin(time * 2.4 + id) * 0.25})`;
        ctx.beginPath();
        ctx.moveTo(cx, cy - size * 0.09);
        ctx.lineTo(cx + size * 0.06, cy);
        ctx.lineTo(cx, cy + size * 0.09);
        ctx.lineTo(cx - size * 0.06, cy);
        ctx.closePath();
        ctx.fill();
      } else {
        drawRivet(ctx, cx, cy, Math.max(1.8, size * 0.05));
      }
    }
    return;
  }
  // fence: two wooden rails per connection + posts on the shared edges
  shadowArm(size * 0.52, size * 0.04, size * 0.08);
  const railOff = size * 0.17;
  const railW = size * 0.13;
  const rail = (d: number) => {
    const [vx, vy] = vec[d] ?? [0, 0];
    const px = -vy;
    const py = vx;
    const reach = any ? size / 2 + 1 : size * 0.44;
    for (const sign of [-1, 1]) {
      const ox = px * sign * railOff;
      const oy = py * sign * railOff;
      ctx.fillStyle = caveTheme ? "#5a4a68" : "#a9855a";
      if (vx !== 0) ctx.fillRect(vx > 0 ? cx : cx - reach, cy + oy - railW / 2, reach, railW);
      else ctx.fillRect(cx + ox - railW / 2, vy > 0 ? cy : cy - reach, railW, reach);
      ctx.fillStyle = caveTheme ? "rgba(165,243,252,0.30)" : "rgba(255,235,200,0.35)";
      if (vx !== 0) ctx.fillRect(vx > 0 ? cx : cx - reach, cy + oy - railW / 2, reach, Math.max(1, railW * 0.3));
      else ctx.fillRect(cx + ox - railW / 2, vy > 0 ? cy : cy - reach, Math.max(1, railW * 0.3), reach);
    }
  };
  eff.forEach((on, d) => { if (on) rail(d); });
  const post = (px: number, py: number) => {
    const wdt = size * 0.17;
    ctx.fillStyle = caveTheme ? "#463a56" : "#6e4f2e";
    ctx.fillRect(px - wdt / 2, py - wdt / 2, wdt, wdt);
    ctx.fillStyle = caveTheme ? "#6a5a84" : "#8a6a45";
    ctx.fillRect(px - wdt / 2, py - wdt / 2, wdt, wdt * 0.38);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeRect(px - wdt / 2, py - wdt / 2, wdt, wdt);
    if (size >= 22) {
      ctx.fillStyle = caveTheme ? "#67e8f9" : "#d8dee6";
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.2, size * 0.032), 0, Math.PI * 2);
      ctx.fill();
    }
  };
  post(cx, cy);
  eff.forEach((on, d) => {
    const [vx, vy] = vec[d] ?? [0, 0];
    if (on && any) post(cx + vx * size / 2, cy + vy * size / 2);
    else if (on && !any) post(cx + vx * size * 0.44, cy + vy * size * 0.44);
  });
}

/** Sign with the player's own text, wrapped and shrunk to stay legible. */
function drawSignDecor(ctx: CanvasRenderingContext2D, b: Building, x: number, y: number, size: number) {
  const cx = x + size / 2;
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.beginPath();
  ctx.ellipse(cx + size * 0.06, y + size * 0.9, size * 0.3, size * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = caveTheme ? "#463a56" : "#6e4f2e";
  ctx.fillRect(cx - size * 0.05, y + size * 0.52, size * 0.1, size * 0.4);
  ctx.fillStyle = caveTheme ? "#5a4a68" : "#8a6a45";
  ctx.fillRect(cx - size * 0.05, y + size * 0.52, size * 0.04, size * 0.4);
  const bx = x + size * 0.07;
  const by = y + size * 0.08;
  const bw = size * 0.86;
  const bh = size * 0.5;
  ctx.fillStyle = caveTheme ? "#3d3450" : "#7a5a34";
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = caveTheme ? "#e8e2f5" : "#f2e3b3";
  ctx.fillRect(bx + size * 0.045, by + size * 0.045, bw - size * 0.09, bh - size * 0.09);
  ctx.strokeStyle = caveTheme ? "rgba(103,232,249,0.55)" : "rgba(90,60,20,0.65)";
  ctx.lineWidth = Math.max(1.2, size * 0.032);
  ctx.strokeRect(bx + size * 0.045, by + size * 0.045, bw - size * 0.09, bh - size * 0.09);
  const text = (b.decorText ?? "").trim();
  if (!text || size < 15) {
    ctx.fillStyle = caveTheme ? "rgba(90,74,120,0.8)" : "rgba(122,90,52,0.75)";
    ctx.fillRect(bx + bw * 0.16, by + bh * 0.3, bw * 0.68, Math.max(2, size * 0.055));
    ctx.fillRect(bx + bw * 0.16, by + bh * 0.58, bw * 0.46, Math.max(2, size * 0.055));
    return;
  }
  const maxW = bw - size * 0.16;
  let fontPx = Math.max(8, size * 0.21);
  const wrap = (px: number): string[] => {
    ctx.font = `bold ${px}px Verdana, sans-serif`;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word;
      if (ctx.measureText(trial).width <= maxW || !line) line = trial;
      else { lines.push(line); line = word; }
      if (lines.length >= 3) break;
    }
    if (line && lines.length < 3) lines.push(line);
    return lines.slice(0, 3);
  };
  let lines = wrap(fontPx);
  while (fontPx > 7 && (lines.length > 2 || lines.some((l) => ctx.measureText(l).width > maxW))) {
    fontPx -= 1;
    lines = wrap(fontPx);
  }
  ctx.font = `bold ${fontPx}px Verdana, sans-serif`;
  ctx.fillStyle = caveTheme ? "#2c2440" : "#4a3418";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lineH = fontPx * 1.12;
  const startY = by + bh / 2 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((line, i) => {
    const shown = ctx.measureText(line).width > maxW ? `${line.slice(0, Math.max(1, Math.floor(line.length * maxW / ctx.measureText(line).width) - 1))}…` : line;
    ctx.fillText(shown, cx, startY + i * lineH);
  });
}

/** Coloured banner/standard marking a sector, cloth waving gently. */
function drawBannerDecor(ctx: CanvasRenderingContext2D, b: Building, x: number, y: number, size: number, time: number) {
  const color = bannerColor(b.decorColor);
  const mx = x + size * 0.3;
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.beginPath();
  ctx.ellipse(x + size * 0.52, y + size * 0.92, size * 0.36, size * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // stone/metal base
  ctx.fillStyle = caveTheme ? "#4a425e" : "#6e7885";
  ctx.fillRect(mx - size * 0.16, y + size * 0.8, size * 0.32, size * 0.13);
  ctx.fillStyle = caveTheme ? "#655a80" : "#93a1ae";
  ctx.fillRect(mx - size * 0.16, y + size * 0.8, size * 0.32, size * 0.05);
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = Math.max(1, size * 0.03);
  ctx.strokeRect(mx - size * 0.16, y + size * 0.8, size * 0.32, size * 0.13);
  // mast + finial + crossbar
  ctx.fillStyle = caveTheme ? "#463a56" : "#6e4f2e";
  ctx.fillRect(mx - size * 0.035, y + size * 0.1, size * 0.07, size * 0.72);
  ctx.fillStyle = caveTheme ? "#67e8f9" : "#ffd94a";
  ctx.beginPath();
  ctx.arc(mx, y + size * 0.08, Math.max(2, size * 0.055), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = caveTheme ? "#463a56" : "#6e4f2e";
  ctx.fillRect(mx, y + size * 0.14, size * 0.58, size * 0.05);
  // waving cloth with folds and a light emblem
  const wave = Math.sin(time * 2.6 + b.id * 1.7) * size * 0.035;
  const top = y + size * 0.19;
  const bottom = y + size * 0.62;
  const right = x + size * 0.9;
  ctx.fillStyle = color.hex;
  ctx.beginPath();
  ctx.moveTo(mx + size * 0.03, top);
  ctx.quadraticCurveTo(x + size * 0.62, top + wave, right, top + size * 0.05 + wave);
  ctx.quadraticCurveTo(x + size * 0.66, (top + bottom) / 2 + wave * 0.6, right - size * 0.04, bottom + wave);
  ctx.quadraticCurveTo(x + size * 0.6, bottom - size * 0.04 - wave, mx + size * 0.03, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = color.dark;
  ctx.lineWidth = Math.max(1.2, size * 0.035);
  ctx.stroke();
  ctx.fillStyle = color.dark;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.moveTo(x + size * 0.52, top + size * 0.02);
  ctx.quadraticCurveTo(x + size * 0.56, (top + bottom) / 2, x + size * 0.52, bottom - size * 0.02);
  ctx.lineTo(x + size * 0.62, bottom - size * 0.03);
  ctx.quadraticCurveTo(x + size * 0.66, (top + bottom) / 2, x + size * 0.62, top + size * 0.03);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color.light;
  const ex = x + size * 0.62;
  const ey = (top + bottom) / 2 + wave * 0.4;
  const er = size * 0.11;
  ctx.beginPath();
  ctx.moveTo(ex, ey - er);
  ctx.lineTo(ex + er * 0.72, ey);
  ctx.lineTo(ex, ey + er);
  ctx.lineTo(ex - er * 0.72, ey);
  ctx.closePath();
  ctx.fill();
  if (caveTheme) {
    ctx.strokeStyle = "rgba(103,232,249,0.5)";
    ctx.lineWidth = Math.max(1, size * 0.025);
    ctx.beginPath();
    ctx.moveTo(mx + size * 0.03, top);
    ctx.quadraticCurveTo(x + size * 0.62, top + wave, right, top + size * 0.05 + wave);
    ctx.stroke();
  }
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  b: Building,
  x: number,
  y: number,
  size: number,
  time: number,
  powered: boolean,
  selected: boolean,
  sun = 0.7,
  showBottlenecks = true,
  occupied?: (x: number, y: number) => boolean,
  decorDirs?: DecorDirs,
) {
  const st = BUILDING_STYLE[b.kind];
  if (b.kind === "wall" || b.kind === "fence" || b.kind === "sign" || b.kind === "banner") {
    if (b.kind === "wall" || b.kind === "fence") {
      drawConnectedDecor(ctx, b.kind, x, y, size, decorDirs ?? [false, false, false, false], time, b.id);
    } else if (b.kind === "sign") drawSignDecor(ctx, b, x, y, size);
    else drawBannerDecor(ctx, b, x, y, size, time);
    if (selected) {
      ctx.strokeStyle = "#ffc93c";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
      ctx.setLineDash([]);
    }
    return;
  }
  if (b.kind === "powerPole" || b.kind === "bigPowerPole") {
    // wooden pole with crossarm + insulators; no box, cables do the talking
    const big = b.kind === "bigPowerPole";
    const cxp = x + size / 2;
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.ellipse(cxp + size * 0.08, y + size * 0.9, size * 0.3, size * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = st.body;
    const postW = size * (big ? 0.17 : 0.13);
    ctx.fillRect(cxp - postW / 2, y + size * (big ? 0.06 : 0.14), postW, size * (big ? 0.84 : 0.76));
    ctx.fillStyle = st.top;
    ctx.fillRect(cxp - postW / 2, y + size * (big ? 0.06 : 0.14), postW * 0.45, size * (big ? 0.84 : 0.76));
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(1.2, size * 0.035);
    ctx.strokeRect(cxp - postW / 2, y + size * (big ? 0.06 : 0.14), postW, size * (big ? 0.84 : 0.76));
    const arms = big ? [0.16, 0.34] : [0.24];
    for (const ay of arms) {
      const armW = size * (big ? 0.92 : 0.78);
      ctx.fillStyle = st.body;
      ctx.fillRect(cxp - armW / 2, y + size * ay, armW, size * 0.09);
      ctx.strokeRect(cxp - armW / 2, y + size * ay, armW, size * 0.09);
      for (const ox of [-0.38, 0, 0.38]) {
        ctx.fillStyle = powered ? (caveTheme ? "#4ae8d8" : moonTheme ? "#a8d8ff" : beachTheme ? "#40c8dc" : "#ffd94a") : "#c7d0d9";
        ctx.beginPath();
        ctx.arc(cxp + ox * size * (big ? 1.1 : 1), y + size * ay - size * 0.035, size * 0.055, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.4)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    if (big) {
      ctx.strokeStyle = st.trim;
      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.beginPath();
      ctx.moveTo(cxp - size * 0.3, y + size * 0.9);
      ctx.lineTo(cxp, y + size * 0.55);
      ctx.lineTo(cxp + size * 0.3, y + size * 0.9);
      ctx.stroke();
    }
    if (selected) {
      ctx.strokeStyle = "#ffc93c";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
      ctx.setLineDash([]);
    }
    return;
  }
  // one-cell unit for decorations: a 2×2 building's seals, module
  // chip, tier badge and recipe icon keep 1×1 scale instead of
  // doubling, and its inset matches its neighbours' gap
  const foot = buildingSize(b.kind);
  const u = size / foot;
  const inset = u * 0.06;
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  // shadow stays inside the footprint: buildings touching in a row
  // never paint over the neighbour drawn before them
  ctx.fillRect(
    x + inset + u * 0.07, y + inset + u * 0.1,
    size - inset * 2 - u * 0.07, size - inset * 2 - u * 0.1,
  );
  ctx.fillStyle = st.body;
  ctx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(x + inset, y + size - inset - size * 0.14, size - inset * 2, size * 0.14);
  ctx.fillStyle = st.top;
  ctx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2 - size * 0.14);
  ctx.strokeStyle = st.trim;
  ctx.lineWidth = Math.max(1.5, size * 0.045);
  ctx.strokeRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
  if (caveTheme) {
    // cave finish: crystal-cyan rim light inside the trim + a warm
    // lava-lit base edge, same on every machine so the factory reads
    // as one themed set underground
    ctx.strokeStyle = "rgba(74,232,216,0.38)";
    ctx.lineWidth = Math.max(1, size * 0.028);
    ctx.strokeRect(x + inset + size * 0.045, y + inset + size * 0.045, size - inset * 2 - size * 0.09, size - inset * 2 - size * 0.09);
    ctx.fillStyle = "rgba(255,122,46,0.30)";
    ctx.fillRect(x + inset, y + size - inset - Math.max(2, size * 0.05), size - inset * 2, Math.max(2, size * 0.05));
  }
  if (moonTheme) {
    // lua: fio prateado-azulado por dentro da moldura + base de poeira
    ctx.strokeStyle = "rgba(160,200,255,0.4)";
    ctx.lineWidth = Math.max(1, size * 0.028);
    ctx.strokeRect(x + inset + size * 0.045, y + inset + size * 0.045, size - inset * 2 - size * 0.09, size - inset * 2 - size * 0.09);
    ctx.fillStyle = "rgba(200,210,228,0.35)";
    ctx.fillRect(x + inset, y + size - inset - Math.max(2, size * 0.05), size - inset * 2, Math.max(2, size * 0.05));
  }
  if (beachTheme) {
    // praia: fio turquesa + base areia, o conjunto lê como um só
    ctx.strokeStyle = "rgba(64,200,220,0.4)";
    ctx.lineWidth = Math.max(1, size * 0.028);
    ctx.strokeRect(x + inset + size * 0.045, y + inset + size * 0.045, size - inset * 2 - size * 0.09, size - inset * 2 - size * 0.09);
    ctx.fillStyle = "rgba(242,226,176,0.4)";
    ctx.fillRect(x + inset, y + size - inset - Math.max(2, size * 0.05), size - inset * 2, Math.max(2, size * 0.05));
  }

  const cx = x + size / 2;
  const cy = y + size / 2 - size * 0.05;
  const active =
    powered &&
    (b.state === "trabalhando" || b.state === "minerando" || b.state.startsWith("gerando energia") ||
      b.state === "repartindo" || b.state === "juntando" || b.state === "bombeando petróleo" ||
      b.state === "refinando" || b.state === "bombeando água");

  if (b.kind === "miner") {
    const a = active ? time * 6 : 0.6;
    ctx.strokeStyle = "#4a4a50";
    ctx.lineWidth = Math.max(2, size * 0.09);
    for (let i = 0; i < 3; i++) {
      const ang = a + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * size * 0.3, cy + Math.sin(ang) * size * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = "#d8d8de";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4a4a50";
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.stroke();
    if (b.resource) drawItemShape(ctx, b.resource, x + size - u * 0.2, y + u * 0.3, u * 0.3);
  } else if (b.kind === "furnace") {
    const flick = active ? 0.75 + Math.sin(time * 11 + b.id) * 0.25 : 0.15;
    ctx.fillStyle = "#2e2e33";
    ctx.fillRect(cx - size * 0.26, cy - size * 0.24, size * 0.52, size * 0.48);
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.34);
    grad.addColorStop(0, `rgba(255,214,90,${flick})`);
    grad.addColorStop(0.55, `rgba(240,110,30,${flick * 0.85})`);
    grad.addColorStop(1, "rgba(120,30,10,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - size * 0.3, cy - size * 0.28, size * 0.6, size * 0.56);
    ctx.fillStyle = "#565b64";
    ctx.fillRect(x + size * 0.72, y + size * 0.1, size * 0.16, size * 0.16);
  } else if (b.kind === "crusher") {
    // hopper funnel + two toothed rollers turning against each other
    ctx.fillStyle = "#3a3f47";
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.34, cy - size * 0.36);
    ctx.lineTo(cx + size * 0.34, cy - size * 0.36);
    ctx.lineTo(cx + size * 0.16, cy - size * 0.08);
    ctx.lineTo(cx - size * 0.16, cy - size * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c98f5f";
    ctx.fillRect(cx - size * 0.26, cy - size * 0.36, size * 0.52, size * 0.09);
    const a = active ? time * 5 : 0.5;
    for (const side of [-1, 1]) {
      const rx = cx + side * size * 0.16;
      const ry = cy + size * 0.14;
      ctx.fillStyle = "#d8dee6";
      ctx.beginPath();
      ctx.arc(rx, ry, size * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#4a4a50";
      ctx.lineWidth = Math.max(1.5, size * 0.05);
      for (let i = 0; i < 6; i++) {
        const ang = side * a + (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + Math.cos(ang) * size * 0.15, ry + Math.sin(ang) * size * 0.15);
        ctx.stroke();
      }
    }
    if (b.recipe) drawItemShape(ctx, b.recipe, x + size - u * 0.2, y + u * 0.3, u * 0.3);
  } else if (b.kind === "arcFurnace") {
    // furnace mouth with a blue-white electric arc crackling inside
    ctx.fillStyle = "#232a33";
    ctx.fillRect(cx - size * 0.28, cy - size * 0.26, size * 0.56, size * 0.52);
    const flick = active ? 0.7 + Math.sin(time * 17 + b.id * 3) * 0.3 : 0.18;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.36);
    grad.addColorStop(0, `rgba(210,240,255,${flick})`);
    grad.addColorStop(0.5, `rgba(90,170,240,${flick * 0.8})`);
    grad.addColorStop(1, "rgba(30,60,120,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - size * 0.32, cy - size * 0.3, size * 0.64, size * 0.6);
    ctx.strokeStyle = "#d8dee6";
    ctx.lineWidth = Math.max(2, size * 0.06);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * size * 0.2, cy - size * 0.34);
      ctx.lineTo(cx + side * size * 0.07, cy - size * 0.08);
      ctx.stroke();
    }
    if (b.recipe) drawItemShape(ctx, b.recipe, x + size - u * 0.2, y + u * 0.3, u * 0.3);
  } else if (b.kind === "constructor") {
    const a = active ? time * 3 : 0.4;
    ctx.fillStyle = "#d8dee6";
    for (let i = 0; i < 8; i++) {
      const ang = a + (i * Math.PI) / 4;
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * size * 0.24, cy + Math.sin(ang) * size * 0.24);
      ctx.rotate(ang);
      ctx.fillRect(-size * 0.05, -size * 0.05, size * 0.1, size * 0.1);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a4c63";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
    if (b.recipe) drawItemShape(ctx, b.recipe, x + size - u * 0.2, y + u * 0.3, u * 0.3);
  } else if (b.kind === "generator" || b.kind === "fuelGenerator") {
    ctx.fillStyle = "#4a4a50";
    ctx.beginPath();
    ctx.arc(cx - size * 0.18, cy - size * 0.12, size * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.burnLeft > 0 ? "#ffb03a" : "#26262b";
    ctx.beginPath();
    ctx.arc(cx - size * 0.18, cy - size * 0.12, size * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.06);
    for (const off of [0.08, 0.24]) {
      ctx.beginPath();
      ctx.moveTo(cx + off * size, y + inset + 2);
      ctx.lineTo(cx + off * size, y + size - inset - size * 0.14);
      ctx.stroke();
    }
    if (b.burnLeft > 0) {
      for (let i = 0; i < 3; i++) {
        const ph = (time * 0.45 + i / 3 + (b.id % 5) * 0.13) % 1;
        ctx.fillStyle = `rgba(235,235,240,${0.4 * (1 - ph)})`;
        ctx.beginPath();
        ctx.arc(
          cx - size * 0.18 + ph * size * 0.22,
          cy - size * 0.12 - ph * size * 0.55,
          size * (0.1 + ph * 0.17),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  } else if (b.kind === "splitter" || b.kind === "merger") {
    // flow arrows: splitter 1 in → 3 out; merger 3 in → 1 out
    const front = b.dir;
    const left = ((b.dir + 3) % 4) as Dir;
    const right = ((b.dir + 1) % 4) as Dir;
    const back = ((b.dir + 2) % 4) as Dir;
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.1, 0, Math.PI * 2);
    ctx.fill();
    // arrows stay inside the cell (tip at 0.44) instead of poking
    // into the neighbouring belt/building
    if (b.kind === "splitter") {
      drawArrow(ctx, cx, cy, back, size, "#bfe3ff", 0.3); // input side marker (points out = entry)
      drawArrow(ctx, cx, cy, front, size, "#ffc93c", 0.3);
      drawArrow(ctx, cx, cy, left, size, "#ffc93c", 0.3);
      drawArrow(ctx, cx, cy, right, size, "#ffc93c", 0.3);
    } else {
      drawArrow(ctx, cx, cy, back, size, "#bfe3ff", 0.3);
      drawArrow(ctx, cx, cy, left, size, "#bfe3ff", 0.3);
      drawArrow(ctx, cx, cy, right, size, "#bfe3ff", 0.3);
      drawArrow(ctx, cx, cy, front, size, "#ffc93c", 0.3);
    }
  } else if (b.kind === "extractor" || b.kind === "waterPump") {
    drawIntakePipe(ctx, b, x, y, size, time, b.kind === "waterPump" ? "water" : "oilLake", occupied);
    // pumpjack: rocking arm over the lake/well
    ctx.fillStyle = b.kind === "waterPump" ? "#2e7fd6" : "#17171c";
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.22, size * 0.3, size * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    const rock = active ? Math.sin(time * 3.2 + b.id) * 0.35 : 0.1;
    ctx.strokeStyle = b.kind === "waterPump" ? "#bfe3ff" : "#d8a03c";
    ctx.lineWidth = Math.max(3, size * 0.1);
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(rock) * size * 0.34, cy - size * 0.12 - Math.sin(rock) * size * 0.34);
    ctx.lineTo(cx + Math.cos(rock) * size * 0.34, cy - size * 0.12 + Math.sin(rock) * size * 0.34);
    ctx.stroke();
    ctx.strokeStyle = "#4a4a50";
    ctx.lineWidth = Math.max(2.5, size * 0.07);
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.16, cy + size * 0.3);
    ctx.lineTo(cx, cy - size * 0.12);
    ctx.lineTo(cx + size * 0.16, cy + size * 0.3);
    ctx.stroke();
    ctx.fillStyle = "#d8a03c";
    ctx.beginPath();
    ctx.arc(cx + Math.cos(rock) * size * 0.34, cy - size * 0.12 + Math.sin(rock) * size * 0.34, size * 0.11, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === "hydroGenerator" || b.kind === "oilGenerator") {
    drawIntakePipe(ctx, b, x, y, size, time, b.kind === "hydroGenerator" ? "water" : "oilLake", occupied);
    // turbine wheel (water = blue, oil = amber flame core)
    const a = b.burnLeft > 0 ? time * 4 : 0.5;
    ctx.strokeStyle = "#d8dee6";
    ctx.lineWidth = Math.max(2.5, size * 0.08);
    for (let i = 0; i < 6; i++) {
      const ang = a + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * size * 0.3, cy + Math.sin(ang) * size * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = b.kind === "hydroGenerator" ? "#2e7fd6" : "#e8863f";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.burnLeft > 0 ? "#ffd94a" : "#555b64";
    ctx.font = `bold ${Math.max(10, size * 0.24)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⚡", x + size - u * 0.18, y + u * 0.3);
  } else if (b.kind === "lavaGenerator") {
    // geothermal: stone base, molten core with turbine ring, heat pipe
    // reaching into the pool (free lava cell only, like the intakes)
    const lavaDir = lakeDirAt(b.x, b.y, "lava", occupied);
    if (lavaDir !== null) {
      const [ldx, ldy] = DIR_VEC[lavaDir] ?? [0, 0];
      ctx.strokeStyle = "#3a2e26";
      ctx.lineWidth = size * 0.3;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + ldx * size * 0.98, cy + ldy * size * 0.98);
      ctx.stroke();
      ctx.strokeStyle = "#e8541e";
      ctx.lineWidth = size * 0.15;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + ldx * size * 0.98, cy + ldy * size * 0.98);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,224,120,0.85)";
      ctx.lineWidth = Math.max(1.6, size * 0.06);
      ctx.setLineDash([size * 0.11, size * 0.19]);
      ctx.lineDashOffset = (time * size * 0.45) % (size * 0.3);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + ldx * size * 0.98, cy + ldy * size * 0.98);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }
    const generating = b.burnLeft > 0 && !b.off;
    const pulse = generating ? 0.8 + Math.sin(time * 5 + b.id) * 0.2 : 0.25;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.42);
    grad.addColorStop(0, `rgba(255,240,176,${pulse})`);
    grad.addColorStop(0.5, `rgba(255,122,46,${pulse * 0.9})`);
    grad.addColorStop(1, "rgba(160,40,10,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    const a = generating ? time * 4.5 : 0.5;
    ctx.strokeStyle = "#e8d8c8";
    ctx.lineWidth = Math.max(2.5, size * 0.08);
    for (let i = 0; i < 6; i++) {
      const ang = a + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * size * 0.3, cy + Math.sin(ang) * size * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = generating ? "#ff8a2e" : "#6e4a33";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2e1e14";
    ctx.lineWidth = Math.max(1.2, size * 0.04);
    ctx.stroke();
    // obsidian corner studs
    ctx.fillStyle = "#3a2b52";
    for (const [ox, oy] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]] as const) {
      ctx.beginPath();
      ctx.moveTo(x + size * ox, y + size * oy - size * 0.07);
      ctx.lineTo(x + size * ox + size * 0.06, y + size * oy + size * 0.05);
      ctx.lineTo(x + size * ox - size * 0.06, y + size * oy + size * 0.05);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = generating ? "#ffd94a" : "#8a8f96";
    ctx.font = `bold ${Math.max(10, size * 0.24)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⚡", x + size - u * 0.18, y + u * 0.3);
  } else if (b.kind === "tank") {
    // riveted steel drum: bolted rim, fluid disc with a sheen, level ticks
    ctx.fillStyle = "#c7d0d9";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.stroke();
    ctx.strokeStyle = "rgba(82,92,102,0.65)";
    ctx.lineWidth = Math.max(1.2, size * 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    const fill = Math.max(0, Math.min(1, b.oil / 200));
    const fluidStyle = b.fluid ? FLUID_STYLE[b.fluid] : undefined;
    ctx.fillStyle = fluidStyle?.core ?? "#2b1d10";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.36 * Math.sqrt(fill), 0, Math.PI * 2);
    ctx.fill();
    if (fill > 0.04) {
      ctx.strokeStyle = fluidStyle?.flow ?? "rgba(255,255,255,0.5)";
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(1.6, size * 0.045);
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.36 * Math.sqrt(fill) * 0.82, Math.PI * 1.05, Math.PI * 1.55);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "#525c66";
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * size * 0.335, cy + Math.sin(a) * size * 0.335, Math.max(1.2, size * 0.032), 0, Math.PI * 2);
      ctx.fill();
    }
    const tankLabel = String(Math.floor(b.oil));
    ctx.font = `bold ${Math.max(8, size * (tankLabel.length > 2 ? 0.17 : 0.22))}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(20,24,28,0.85)";
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.strokeText(tankLabel, cx, cy);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(tankLabel, cx, cy);
  } else if (b.kind === "refinery") {
    // two towers + flame
    for (const [ox, hh] of [[-0.2, 0.62], [0.16, 0.46]] as const) {
      ctx.fillStyle = "#d8dee6";
      ctx.fillRect(cx + ox * size - size * 0.11, cy - hh * size * 0.5, size * 0.22, hh * size);
      ctx.strokeStyle = st.trim;
      ctx.lineWidth = Math.max(1.5, size * 0.04);
      ctx.strokeRect(cx + ox * size - size * 0.11, cy - hh * size * 0.5, size * 0.22, hh * size);
      ctx.fillStyle = "#e5484d";
      ctx.fillRect(cx + ox * size - size * 0.11, cy - hh * size * 0.5, size * 0.22, size * 0.09);
    }
    if (active) {
      const flick = 0.7 + Math.sin(time * 10 + b.id) * 0.3;
      ctx.fillStyle = `rgba(255,150,40,${flick})`;
      ctx.beginPath();
      ctx.arc(cx - size * 0.2, cy - size * 0.42, size * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.recipe) drawItemShape(ctx, b.recipe, x + size - u * 0.2, y + u * 0.3, u * 0.3);
  } else if (b.kind === "dronePad") {
    // pair badge: ring + first letters of the pair name, in the pair's
    // colour — A with A, B with B reads straight off the map
    const channel = droneChannelOf(b);
    const channelColor = droneChannelColor(channel);
    ctx.strokeStyle = channelColor;
    ctx.lineWidth = Math.max(2.5, size * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = channelColor;
    const badge = channel.slice(0, 2).toUpperCase();
    ctx.font = `bold ${Math.max(10, size * (badge.length > 1 ? 0.27 : 0.36))}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badge, cx, cy);
    const waiting = Object.values(b.input).reduce((n, v) => n + (v ?? 0), 0);
    if (waiting > 0) {
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(9, size * 0.2)}px Verdana, sans-serif`;
      ctx.fillText(String(waiting), x + size - u * 0.18, y + u * 0.34);
    }
  } else if (b.kind === "delivery") {
    ctx.fillStyle = "#f2e3b3";
    ctx.fillRect(cx - size * 0.3, cy - size * 0.24, size * 0.6, size * 0.48);
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.strokeRect(cx - size * 0.3, cy - size * 0.24, size * 0.6, size * 0.48);
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.3, cy - size * 0.24);
    ctx.lineTo(cx, cy + size * 0.06);
    ctx.lineTo(cx + size * 0.3, cy - size * 0.24);
    ctx.stroke();
    ctx.fillStyle = "#c9a227";
    ctx.beginPath();
    ctx.arc(cx, cy + size * 0.12, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === "lamp") {
    ctx.fillStyle = "#2e3238";
    ctx.fillRect(cx - size * 0.045, cy - size * 0.1, size * 0.09, size * 0.42);
    ctx.fillStyle = "#ffe9a8";
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.2, size * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a6d1f";
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.stroke();
  } else if (b.kind === "assembler" || b.kind === "advancedAssembler") {
    // two robot arms over a work plate
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(cx - size * 0.3, cy + size * 0.12, size * 0.6, size * 0.16);
    const sway = active ? Math.sin(time * 4 + b.id) * size * 0.08 : 0;
    ctx.strokeStyle = "#d8dee6";
    ctx.lineWidth = Math.max(3, size * 0.09);
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sign * size * 0.34, cy - size * 0.32);
      ctx.lineTo(cx + sign * size * 0.16 + sway * sign, cy - size * 0.05);
      ctx.lineTo(cx + sway * sign, cy + size * 0.14);
      ctx.stroke();
      ctx.fillStyle = b.kind === "advancedAssembler" ? "#e85ad0" : "#ffd94a";
      ctx.beginPath();
      ctx.arc(cx + sign * size * 0.34, cy - size * 0.32, size * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.recipe) drawItemShape(ctx, b.recipe, x + size - u * 0.2, y + u * 0.3, u * 0.3);
  } else if (b.kind === "particleAccelerator") {
    // voxel collider ring: segmented torus, particles racing around it
    // while it crafts, antimatter core glowing in the middle
    const ringR = size * 0.34;
    ctx.strokeStyle = "#241539";
    ctx.lineWidth = Math.max(5, size * 0.17);
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + 0.06;
      const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.06;
      ctx.strokeStyle = i % 2 === 0 ? "#9fd8e8" : "#e85ad0";
      ctx.lineWidth = Math.max(3.5, size * 0.11);
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, a0, a1);
      ctx.stroke();
    }
    if (active) {
      for (let i = 0; i < 3; i++) {
        const a = time * 3.4 + (i * Math.PI * 2) / 3 + b.id;
        const px = cx + Math.cos(a) * ringR;
        const py = cy + Math.sin(a) * ringR;
        ctx.fillStyle = "rgba(232,90,208,0.35)";
        ctx.beginPath();
        ctx.arc(px, py, size * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(px, py, size * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const pulse = active ? 0.15 + Math.sin(time * 5 + b.id) * 0.035 : 0.1;
    ctx.fillStyle = active ? "#e85ad0" : "#6a4a8e";
    ctx.beginPath();
    ctx.arc(cx, cy, size * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, size * pulse * 0.45, 0, Math.PI * 2);
    ctx.fill();
    drawItemShape(ctx, "antimatterCell", x + size - u * 0.2, y + u * 0.3, u * 0.3);
  } else if (b.kind === "nuclearReactor") {
    // cooling tower + radiation core
    ctx.fillStyle = "#d8dee6";
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.3, cy + size * 0.36);
    ctx.lineTo(cx - size * 0.2, cy - size * 0.3);
    ctx.lineTo(cx + size * 0.2, cy - size * 0.3);
    ctx.lineTo(cx + size * 0.3, cy + size * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.stroke();
    ctx.fillStyle = b.burnLeft > 0 ? "#7ee06a" : "#8a9478";
    ctx.beginPath();
    ctx.arc(cx, cy + size * 0.05, size * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2e4a22";
    ctx.font = `bold ${Math.max(10, size * 0.26)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("☢", cx, cy + size * 0.06);
    if (b.burnLeft > 0) {
      for (let i = 0; i < 3; i++) {
        const ph = (time * 0.35 + i / 3 + (b.id % 5) * 0.13) % 1;
        ctx.fillStyle = `rgba(240,248,240,${0.45 * (1 - ph)})`;
        ctx.beginPath();
        ctx.arc(cx + ph * size * 0.18, cy - size * 0.3 - ph * size * 0.4, size * (0.11 + ph * 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (b.kind === "fusionReactor" || b.kind === "voidGenerator") {
    const ring = b.kind === "fusionReactor" ? "#3ad6e8" : "#e85ad0";
    const a = b.burnLeft > 0 ? time * 2.2 : 0.5;
    ctx.strokeStyle = ring;
    ctx.lineWidth = Math.max(3, size * 0.09);
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.32, a, a + Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.32, a + Math.PI, a + Math.PI * 2.5);
    ctx.stroke();
    const pulse = b.burnLeft > 0 ? 0.16 + Math.sin(time * 5 + b.id) * 0.04 : 0.1;
    ctx.fillStyle = b.burnLeft > 0 ? "#ffffff" : "#8a8a94";
    ctx.beginPath();
    ctx.arc(cx, cy, size * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, size * pulse * 0.55, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === "solarPanel" || b.kind === "solarArray") {
    // tilted blue photovoltaic panel on a stand; cells brighten with the
    // sun and a soft glint sweeps while it generates
    ctx.fillStyle = "#3a4149";
    ctx.fillRect(cx - size * 0.05, cy + size * 0.16, size * 0.1, size * 0.24);
    ctx.fillRect(cx - size * 0.22, cy + size * 0.38, size * 0.44, size * 0.07);
    const tilt = size * 0.16;
    const px0 = x + size * 0.1;
    const px1 = x + size * 0.9;
    const py0 = y + size * 0.14;
    const py1 = y + size * 0.72;
    const bright = 0.35 + sun * 0.65;
    ctx.beginPath();
    ctx.moveTo(px0, py0 + tilt);
    ctx.lineTo(px1, py0);
    ctx.lineTo(px1, py1 - tilt);
    ctx.lineTo(px0, py1);
    ctx.closePath();
    ctx.fillStyle = `rgb(${Math.round(28 + 40 * bright)},${Math.round(70 + 70 * bright)},${Math.round(150 + 90 * bright)})`;
    ctx.fill();
    ctx.strokeStyle = b.kind === "solarArray" ? "#ffd94a" : "#c7d0d9";
    ctx.lineWidth = Math.max(1.8, size * (b.kind === "solarArray" ? 0.06 : 0.045));
    ctx.stroke();
    // cell grid following the tilt (matriz lunar: grade mais densa)
    ctx.strokeStyle = "rgba(210,235,255,0.55)";
    ctx.lineWidth = Math.max(1, size * 0.025);
    const cols = b.kind === "solarArray" ? 6 : 4;
    for (let i = 1; i < cols; i++) {
      const fx = px0 + ((px1 - px0) * i) / cols;
      const drop = tilt * (1 - i / cols);
      ctx.beginPath();
      ctx.moveTo(fx, py0 + drop);
      ctx.lineTo(fx, py1 - tilt + drop);
      ctx.stroke();
    }
    const rows = b.kind === "solarArray" ? 4 : 3;
    for (let i = 1; i < rows; i++) {
      const fy = py0 + ((py1 - py0) * i) / rows;
      ctx.beginPath();
      ctx.moveTo(px0, fy + tilt * (1 - i / rows));
      ctx.lineTo(px1, fy - tilt * (i / rows));
      ctx.stroke();
    }
    if (sun > 0.04) {
      const glint = (time * 0.22 + (b.id % 9) * 0.11) % 1;
      const gx = px0 + (px1 - px0) * glint;
      ctx.strokeStyle = `rgba(255,246,200,${0.5 * sun * Math.sin(glint * Math.PI)})`;
      ctx.lineWidth = Math.max(2, size * 0.07);
      ctx.beginPath();
      ctx.moveTo(gx, py0 + tilt * (1 - glint));
      ctx.lineTo(gx - size * 0.12, py1 - tilt * glint);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,217,74,${0.75 * sun})`;
      ctx.beginPath();
      ctx.arc(px1 - size * 0.08, py0 + size * 0.02, size * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.kind === "accumulator" || b.kind === "batteryBank" || b.kind === "batteryBank2") {
    // storage with charge bars (battery = green unit, accumulator = gold)
    const cap = storageCapacity(b.kind);
    const fill = Math.max(0, Math.min(1, b.charge / cap));
    ctx.fillStyle = "#2e3238";
    ctx.fillRect(cx - size * 0.24, cy - size * 0.34, size * 0.48, size * 0.68);
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.strokeRect(cx - size * 0.24, cy - size * 0.34, size * 0.48, size * 0.68);
    ctx.fillStyle = "#d8dee6";
    if (b.kind === "batteryBank") {
      ctx.fillRect(cx - size * 0.1, cy - size * 0.44, size * 0.2, size * 0.1);
    } else {
      // N2/N3: two terminals on top
      ctx.fillRect(cx - size * 0.2, cy - size * 0.44, size * 0.13, size * 0.1);
      ctx.fillRect(cx + size * 0.07, cy - size * 0.44, size * 0.13, size * 0.1);
    }
    const bars = Math.round(fill * 4);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < bars ? (b.kind === "batteryBank" ? "#7ee08a" : b.kind === "batteryBank2" ? "#4ad6e8" : "#ffd94a") : "#454a52";
      ctx.fillRect(cx - size * 0.16, cy + size * 0.2 - i * size * 0.15, size * 0.32, size * 0.1);
    }
    if (fill > 0.02) {
      // percent on a dark plate inside the body, not spilling onto
      // the building's bottom band
      ctx.fillStyle = "rgba(18,20,24,0.82)";
      ctx.fillRect(cx - size * 0.2, cy + size * 0.3, size * 0.4, size * 0.17);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${Math.max(8, size * 0.13)}px Verdana, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${Math.round(fill * 100)}%`, cx, cy + size * 0.385);
    }
  } else if (b.kind === "storageTerminal") {
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(1.5, size * 0.05);
    for (const f of [0.4, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(x + inset + 2, y + size * f);
      ctx.lineTo(x + size - inset - 2, y + size * f);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffd94a";
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.18, size * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffd94a";
    ctx.lineWidth = Math.max(2, size * 0.05);
    for (const r of [0.22, 0.32]) {
      ctx.beginPath();
      ctx.arc(cx, cy - size * 0.18, size * r, -2.4, -0.7);
      ctx.stroke();
    }
    ctx.fillStyle = "#6e5510";
    ctx.fillRect(cx - size * 0.09, cy + size * 0.02, size * 0.18, size * 0.2);
  } else if (b.kind === "wasteStorage") {
    for (const ox of [-0.2, 0.16]) {
      ctx.fillStyle = "#c8d63a";
      ctx.fillRect(cx + ox * size - size * 0.14, cy - size * 0.28, size * 0.28, size * 0.56);
      ctx.strokeStyle = st.trim;
      ctx.lineWidth = Math.max(1.5, size * 0.04);
      ctx.strokeRect(cx + ox * size - size * 0.14, cy - size * 0.28, size * 0.28, size * 0.56);
      ctx.fillStyle = "#2e3238";
      ctx.fillRect(cx + ox * size - size * 0.14, cy - size * 0.06, size * 0.28, size * 0.12);
    }
    ctx.fillStyle = "#2e3238";
    ctx.font = `bold ${Math.max(9, size * 0.22)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("☢", cx, cy);
  } else if (b.kind === "silo") {
    // tall round silo (2×2): domed top, bands, fill level + count
    const total = Object.values(b.storage).reduce((n, v) => n + (v ?? 0), 0);
    const fill = Math.max(0, Math.min(1, total / SILO_CAPACITY));
    ctx.fillStyle = "#c7d0d9";
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.38, size * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.025);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.38, size * 0.42, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#e8b13c";
    ctx.fillRect(cx - size * 0.4, cy + size * 0.42 - fill * size * 0.84, size * 0.8, fill * size * 0.84);
    ctx.restore();
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = Math.max(1.5, size * 0.018);
    for (const f of [-0.22, 0, 0.22]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + f * size, size * 0.38, size * 0.1, 0, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
    ctx.fillStyle = st.top;
    ctx.beginPath();
    ctx.ellipse(cx, cy - size * 0.34, size * 0.2, size * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = st.trim;
    ctx.stroke();
    const siloLabel = String(total);
    ctx.font = `bold ${Math.max(9, size * (siloLabel.length > 3 ? 0.085 : 0.11))}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = Math.max(2, size * 0.02);
    ctx.strokeText(siloLabel, cx, cy + size * 0.08);
    ctx.fillStyle = "rgba(20,24,28,0.9)";
    ctx.fillText(siloLabel, cx, cy + size * 0.08);
  } else if (b.kind === "bigTank") {
    // big round tank (2×2): fluid disc grows with the fill
    ctx.fillStyle = "#c7d0d9";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.025);
    ctx.stroke();
    const fill = Math.max(0, Math.min(1, b.oil / BIG_TANK_CAPACITY));
    const fluidStyle = b.fluid ? FLUID_STYLE[b.fluid] : undefined;
    ctx.fillStyle = fluidStyle?.core ?? "#2b1d10";
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.4 * Math.sqrt(fill), 0, Math.PI * 2);
    ctx.fill();
    if (fill > 0.04) {
      ctx.strokeStyle = fluidStyle?.flow ?? "rgba(255,255,255,0.5)";
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(2, size * 0.022);
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.4 * Math.sqrt(fill) * 0.82, Math.PI * 1.05, Math.PI * 1.55);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = Math.max(1.5, size * 0.018);
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#525c66";
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6 + Math.PI / 12;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * size * 0.375, cy + Math.sin(a) * size * 0.375, Math.max(1.4, size * 0.016), 0, Math.PI * 2);
      ctx.fill();
    }
    const bigLabel = String(Math.floor(b.oil));
    ctx.font = `bold ${Math.max(9, size * (bigLabel.length > 3 ? 0.085 : 0.11))}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(20,24,28,0.85)";
    ctx.lineWidth = Math.max(2, size * 0.02);
    ctx.strokeText(bigLabel, cx, cy);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(bigLabel, cx, cy);
  } else if (b.kind === "powerCentral") {
    // central de energia: cofre de carga com anel de escudo pulsante e
    // núcleo dourado — o coração elétrico e antirradiação da base lunar
    const cap = storageCapacity(b.kind);
    const fill = Math.max(0, Math.min(1, b.charge / cap));
    ctx.fillStyle = "#232c3d";
    ctx.fillRect(cx - size * 0.3, cy - size * 0.36, size * 0.6, size * 0.72);
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(2, size * 0.05);
    ctx.strokeRect(cx - size * 0.3, cy - size * 0.36, size * 0.6, size * 0.72);
    // shield ring (pulsing, hex-ish ticks)
    const pulse = 0.55 + 0.3 * Math.sin(time * 2.2 + b.id);
    ctx.strokeStyle = `rgba(122,214,245,${pulse})`;
    ctx.lineWidth = Math.max(2.2, size * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.08, size * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(122,214,245,${pulse * 0.55})`;
    ctx.lineWidth = Math.max(1.4, size * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.08, size * 0.32, time * 0.7, time * 0.7 + Math.PI * 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.08, size * 0.32, time * 0.7 + Math.PI, time * 0.7 + Math.PI * 2.4);
    ctx.stroke();
    const coreGrad = ctx.createRadialGradient(cx, cy - size * 0.08, 1, cx, cy - size * 0.08, size * 0.16);
    coreGrad.addColorStop(0, "#fff6c8");
    coreGrad.addColorStop(0.6, "#ffd94a");
    coreGrad.addColorStop(1, "#c9a227");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.08, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a6d1f";
    ctx.lineWidth = Math.max(1.4, size * 0.04);
    ctx.stroke();
    // charge bar + percent
    ctx.fillStyle = "#141a26";
    ctx.fillRect(cx - size * 0.24, cy + size * 0.22, size * 0.48, size * 0.11);
    ctx.fillStyle = fill > 0.25 ? "#7ee08a" : "#ffb84a";
    ctx.fillRect(cx - size * 0.24, cy + size * 0.22, size * 0.48 * fill, size * 0.11);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - size * 0.24, cy + size * 0.22, size * 0.48, size * 0.11);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.max(8, size * 0.13)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${Math.round(fill * 100)}%`, cx, cy + size * 0.275);
  } else if (b.kind === "tideGenerator") {
    // gerador de maré: boia turquesa com turbina girando na água e
    // ondinhas saindo — a maré nunca para
    ctx.fillStyle = "rgba(30,127,168,0.5)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.3, size * 0.44, size * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 2; i++) {
      const phase = (time * 0.5 + i * 0.5 + (b.id % 5) * 0.17) % 1;
      ctx.strokeStyle = `rgba(220,248,255,${0.6 * (1 - phase)})`;
      ctx.lineWidth = Math.max(1.6, size * 0.045);
      ctx.beginPath();
      ctx.ellipse(cx, cy + size * 0.3, size * (0.2 + phase * 0.3), size * (0.07 + phase * 0.11), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const bob = Math.sin(time * 1.8 + b.id * 1.7) * size * 0.025;
    ctx.fillStyle = "#e5484d";
    ctx.fillRect(cx - size * 0.3, cy + size * 0.12 + bob, size * 0.6, size * 0.14);
    ctx.fillStyle = "#f5f0e6";
    ctx.fillRect(cx - size * 0.3, cy + size * 0.12 + bob, size * 0.6, size * 0.05);
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(1.6, size * 0.04);
    ctx.strokeRect(cx - size * 0.3, cy + size * 0.12 + bob, size * 0.6, size * 0.14);
    // turbine wheel
    const a = time * 2.6 + b.id;
    ctx.strokeStyle = "#dff6ff";
    ctx.lineWidth = Math.max(2.4, size * 0.07);
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const ang = a + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy - size * 0.08 + bob);
      ctx.lineTo(cx + Math.cos(ang) * size * 0.24, cy - size * 0.08 + bob + Math.sin(ang) * size * 0.24);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffd94a";
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.08 + bob, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a6d1f";
    ctx.lineWidth = Math.max(1.4, size * 0.04);
    ctx.stroke();
    ctx.fillStyle = "#3a4149";
    ctx.fillRect(cx - size * 0.04, cy + size * 0.02 + bob, size * 0.08, size * 0.12);
  } else if (b.kind === "windTurbine") {
    // turbina eólica: torre clara, três pás girando com o vento e
    // faixinha turquesa na base
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(cx + size * 0.06, y + size * 0.92, size * 0.3, size * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8e2d4";
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.09, y + size * 0.92);
    ctx.lineTo(cx - size * 0.035, cy - size * 0.05);
    ctx.lineTo(cx + size * 0.035, cy - size * 0.05);
    ctx.lineTo(cx + size * 0.09, y + size * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#b5ab94";
    ctx.lineWidth = Math.max(1.4, size * 0.035);
    ctx.stroke();
    ctx.fillStyle = "#2e96a8";
    ctx.fillRect(cx - size * 0.075, y + size * 0.78, size * 0.15, size * 0.07);
    const spin = powered ? time * 3.4 : time * 0.7;
    for (let i = 0; i < 3; i++) {
      const ang = spin + (i * Math.PI * 2) / 3 + b.id;
      const tipX = cx + Math.cos(ang) * size * 0.4;
      const tipY = cy - size * 0.12 + Math.sin(ang) * size * 0.4;
      ctx.fillStyle = "#f5f0e6";
      ctx.beginPath();
      ctx.moveTo(cx, cy - size * 0.12);
      ctx.lineTo(cx + Math.cos(ang + 0.32) * size * 0.16, cy - size * 0.12 + Math.sin(ang + 0.32) * size * 0.16);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(cx + Math.cos(ang - 0.18) * size * 0.16, cy - size * 0.12 + Math.sin(ang - 0.18) * size * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#b5ab94";
      ctx.lineWidth = Math.max(1.2, size * 0.03);
      ctx.stroke();
      ctx.fillStyle = "#e5484d";
      ctx.beginPath();
      ctx.arc(tipX, tipY, size * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#2e96a8";
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.12, size * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#144a52";
    ctx.lineWidth = Math.max(1.4, size * 0.04);
    ctx.stroke();
    ctx.fillStyle = "#dff6ff";
    ctx.beginPath();
    ctx.arc(cx - size * 0.03, cy - size * 0.15, size * 0.035, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === "port") {
    // porto: píer de deck sobre a margem, guindaste com caixas, bóia e
    // faixa CARGA/DESCARGA como a estação de trem
    const planks = ["#c49a5e", "#b5854d", "#cda66c", "#ad7c42"];
    const ph = size / 5;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = planks[i % planks.length] ?? "#b5854d";
      ctx.fillRect(x + size * 0.06, y + size * 0.08 + i * ph * 0.82, size * 0.88, ph * 0.82);
      ctx.fillStyle = "rgba(70,45,18,0.4)";
      ctx.fillRect(x + size * 0.06, y + size * 0.08 + (i + 1) * ph * 0.82 - Math.max(1, size * 0.025), size * 0.88, Math.max(1, size * 0.025));
    }
    for (const px of [0.12, 0.82]) {
      ctx.fillStyle = "#6e4a22";
      ctx.beginPath();
      ctx.arc(x + size * px, y + size * 0.16, size * 0.055, 0, Math.PI * 2);
      ctx.arc(x + size * px, y + size * 0.62, size * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#a8793c";
      ctx.beginPath();
      ctx.arc(x + size * px - size * 0.015, y + size * 0.145, size * 0.03, 0, Math.PI * 2);
      ctx.arc(x + size * px - size * 0.015, y + size * 0.605, size * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
    // crane
    ctx.strokeStyle = "#3a4149";
    ctx.lineWidth = Math.max(2.4, size * 0.07);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.26, cy + size * 0.24);
    ctx.lineTo(cx - size * 0.26, cy - size * 0.34);
    ctx.lineTo(cx + size * 0.3, cy - size * 0.34);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.6, size * 0.04);
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.26, cy - size * 0.1);
    ctx.lineTo(cx + size * 0.08, cy - size * 0.34);
    ctx.stroke();
    const sway = Math.sin(time * 1.3 + b.id) * size * 0.03;
    ctx.strokeStyle = "#2e3238";
    ctx.lineWidth = Math.max(1.4, size * 0.035);
    ctx.beginPath();
    ctx.moveTo(cx + size * 0.24, cy - size * 0.34);
    ctx.lineTo(cx + size * 0.24 + sway, cy - size * 0.1);
    ctx.stroke();
    ctx.fillStyle = "#9a6a35";
    ctx.fillRect(cx + size * 0.24 + sway - size * 0.11, cy - size * 0.1, size * 0.22, size * 0.2);
    ctx.strokeStyle = "#6e4a22";
    ctx.strokeRect(cx + size * 0.24 + sway - size * 0.11, cy - size * 0.1, size * 0.22, size * 0.2);
    ctx.fillStyle = "#b98548";
    ctx.fillRect(cx - size * 0.08, cy + size * 0.06, size * 0.24, size * 0.22);
    ctx.strokeRect(cx - size * 0.08, cy + size * 0.06, size * 0.24, size * 0.22);
    // mode stripe
    ctx.fillStyle = b.portMode === "unload" ? "#2ec4d6" : "#ffc93c";
    ctx.fillRect(x + size * 0.08, y + size * 0.74, size * 0.84, size * 0.17);
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    const portLabel = b.portMode === "unload" ? "DESCARGA" : "CARGA";
    let portFont = size * 0.15;
    ctx.font = `bold ${portFont}px Verdana, sans-serif`;
    while (portFont > 7 && ctx.measureText(portLabel).width > size * 0.78) {
      portFont -= 1;
      ctx.font = `bold ${portFont}px Verdana, sans-serif`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(portLabel, cx, y + size * 0.825);
  } else if (b.kind === "trainStation") {
    // platform canopy + crates; gold stripe = load, cyan = unload
    ctx.fillStyle = "#3d434c";
    ctx.fillRect(x + size * 0.08, y + size * 0.1, size * 0.84, size * 0.2);
    ctx.fillStyle = "#565d68";
    ctx.fillRect(x + size * 0.08, y + size * 0.1, size * 0.84, size * 0.07);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = Math.max(1.2, size * 0.035);
    ctx.strokeRect(x + size * 0.08, y + size * 0.1, size * 0.84, size * 0.2);
    for (const px of [0.16, 0.8]) {
      ctx.fillStyle = "#2e3238";
      ctx.fillRect(x + size * px, y + size * 0.3, size * 0.06, size * 0.34);
    }
    ctx.fillStyle = "#9a6a35";
    ctx.fillRect(cx - size * 0.3, cy + size * 0.02, size * 0.26, size * 0.26);
    ctx.fillRect(cx + size * 0.02, cy + size * 0.08, size * 0.22, size * 0.22);
    ctx.strokeStyle = "#6e4a22";
    ctx.strokeRect(cx - size * 0.3, cy + size * 0.02, size * 0.26, size * 0.26);
    ctx.strokeRect(cx + size * 0.02, cy + size * 0.08, size * 0.22, size * 0.22);
    ctx.fillStyle = b.trainMode === "unload" ? "#2ec4d6" : "#ffc93c";
    ctx.fillRect(x + size * 0.08, y + size * 0.74, size * 0.84, size * 0.17);
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    const stationLabel = b.trainMode === "unload" ? "DESCARGA" : "CARGA";
    let stationFont = size * 0.15;
    ctx.font = `bold ${stationFont}px Verdana, sans-serif`;
    while (stationFont > 7 && ctx.measureText(stationLabel).width > size * 0.78) {
      stationFont -= 1;
      ctx.font = `bold ${stationFont}px Verdana, sans-serif`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(stationLabel, cx, y + size * 0.825);
  } else {
    ctx.strokeStyle = st.trim;
    ctx.lineWidth = Math.max(1.5, size * 0.05);
    for (const f of [0.33, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(x + inset + 2, y + size * f);
      ctx.lineTo(x + size - inset - 2, y + size * f);
      ctx.stroke();
    }
    ctx.fillStyle = "#c9a227";
    ctx.fillRect(cx - size * 0.09, cy - size * 0.12, size * 0.18, size * 0.24);
    ctx.fillStyle = "#6e5510";
    ctx.fillRect(cx - size * 0.035, cy - size * 0.04, size * 0.07, size * 0.1);
  }

  if (b.kind === "miner" || b.kind === "furnace" || b.kind === "constructor" || b.kind === "refinery" || b.kind === "dronePad" || b.kind === "assembler" || b.kind === "advancedAssembler" || b.kind === "particleAccelerator" || b.kind === "nuclearReactor" || b.kind === "silo" || b.kind === "trainStation" || b.kind === "port" || b.kind === "crusher" || b.kind === "arcFurnace" || (b.kind === "storageTerminal" && b.centralOutput)) {
    drawArrow(ctx, cx, cy + u * 0.05, b.dir, u, "#ffc93c", foot > 1 ? 0.82 : 0.42);
  }
  if (b.level >= 2) {
    // golden trim + II/III badge: upgraded tier reads at a glance
    // (III gets a cyan-gold trim so extractor N3 stands out)
    ctx.strokeStyle = b.level === 3 ? "#3ad6e8" : "#ffd94a";
    ctx.lineWidth = Math.max(2.5, u * 0.07);
    ctx.strokeRect(x + inset + 2, y + inset + 2, size - inset * 2 - 4, size - inset * 2 - 4);
    ctx.fillStyle = b.level === 3 ? "#3ad6e8" : "#ffd94a";
    ctx.fillRect(x + size - u * 0.34, y + size - u * 0.3, u * 0.28, u * 0.21);
    ctx.fillStyle = "#5f4a00";
    ctx.font = `bold ${Math.max(8, u * 0.16)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.level === 3 ? "III" : "II", x + size - u * 0.2, y + size - u * 0.195);
  }

  if (b.module) {
    // module chip, top-left: orange bolt = overclock, green arc = efficiency
    const bx = x + u * 0.17;
    const by = y + u * 0.17;
    ctx.fillStyle = b.module === "overclock" ? "#e8762e" : "#3f9e4d";
    ctx.fillRect(bx - u * 0.11, by - u * 0.11, u * 0.22, u * 0.22);
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = Math.max(1, u * 0.03);
    ctx.strokeRect(bx - u * 0.11, by - u * 0.11, u * 0.22, u * 0.22);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.max(8, u * 0.15)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.module === "overclock" ? "»" : "−", bx, by + u * 0.01);
  }
  if ((b.zapLeft ?? 0) > 0) {
    // cosmic ray reboot: violet veil + spark badge with the countdown
    ctx.fillStyle = "rgba(58,36,110,0.42)";
    ctx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
    const bx = x + size - u * 0.17;
    const by = y + u * 0.17;
    ctx.fillStyle = "#7a4fd0";
    ctx.beginPath();
    ctx.arc(bx, by, u * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.max(8, u * 0.16)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${Math.ceil(b.zapLeft ?? 0)}`, bx, by + u * 0.01);
    // little sparks around the badge
    ctx.strokeStyle = "rgba(216,190,255,0.9)";
    ctx.lineWidth = Math.max(1.4, u * 0.035);
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const a = time * 5 + (i * Math.PI) / 2 + b.id;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * u * 0.19, by + Math.sin(a) * u * 0.19);
      ctx.lineTo(bx + Math.cos(a) * u * 0.26, by + Math.sin(a) * u * 0.26);
      ctx.stroke();
    }
  } else if (b.off) {
    // switched off: muted veil + discreet grey power seal, top-right
    ctx.fillStyle = "rgba(18,20,24,0.38)";
    ctx.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
    const bx = x + size - u * 0.17;
    const by = y + u * 0.17;
    ctx.fillStyle = "#3a3f47";
    ctx.beginPath();
    ctx.arc(bx, by, u * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = "#c9d1da";
    ctx.lineWidth = Math.max(1.6, u * 0.04);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(bx, by + u * 0.02, u * 0.075, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx, by - u * 0.09);
    ctx.lineTo(bx, by + u * 0.01);
    ctx.stroke();
  } else if (b.state === "sem ligação") {
    // amber badge with a crossed bolt: no pole/cable reaching this machine
    const bx = x + size - u * 0.17;
    const by = y + u * 0.17;
    ctx.fillStyle = "#f08c2e";
    ctx.beginPath();
    ctx.arc(bx, by, u * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(bx + u * 0.035, by - u * 0.1);
    ctx.lineTo(bx - u * 0.055, by + u * 0.015);
    ctx.lineTo(bx - u * 0.005, by + u * 0.015);
    ctx.lineTo(bx - u * 0.035, by + u * 0.1);
    ctx.lineTo(bx + u * 0.055, by - u * 0.015);
    ctx.lineTo(bx + u * 0.005, by - u * 0.015);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#c22e35";
    ctx.lineWidth = Math.max(1.6, u * 0.035);
    ctx.beginPath();
    ctx.moveTo(bx - u * 0.1, by + u * 0.1);
    ctx.lineTo(bx + u * 0.1, by - u * 0.1);
    ctx.stroke();
  } else if (b.state.includes("do tipo)")) {
    // amber badge with %: generating at reduced yield (4th+ of its type)
    ctx.fillStyle = "#f0a832";
    ctx.beginPath();
    ctx.arc(x + size - u * 0.17, y + u * 0.17, u * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.max(9, u * 0.19)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("%", x + size - u * 0.17, y + u * 0.18);
  } else if (b.state.startsWith("sem ")) {
    ctx.fillStyle = "#e5484d";
    ctx.beginPath();
    ctx.arc(x + size - u * 0.17, y + u * 0.17, u * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.max(9, u * 0.2)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", x + size - u * 0.17, y + u * 0.18);
  } else if (
    showBottlenecks &&
    (b.state === "saída cheia" || b.state === "resíduo aguardando saída" ||
      b.state === "saídas bloqueadas" || b.state === "saída bloqueada" ||
      b.state === "esperando ingredientes" || b.state === "sobrecarga: lenta")
  ) {
    // amber badge: the line is stuck here (full/blocked output, starved
    // or slowed by overload) — discreet, one small dot per machine
    ctx.fillStyle = "#f0a832";
    ctx.beginPath();
    ctx.arc(x + size - u * 0.17, y + u * 0.17, u * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.max(9, u * 0.2)}px Verdana, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", x + size - u * 0.17, y + u * 0.18);
  }

  if (caveTheme && heatAffects(b.kind) && u >= 16) {
    // medidor de calor seal: discreet thermometer bar, bottom-left —
    // blue cold, neutral warm, orange/red heated (panel has numbers)
    const heat = heatAt(b.x, b.y).heat;
    const bw = u * 0.36;
    const bh = Math.max(4, u * 0.13);
    const bx = x + u * 0.08;
    const by = y + size - u * 0.08 - bh;
    ctx.fillStyle = "rgba(14,16,22,0.78)";
    ctx.beginPath();
    ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, bh + 3, bh / 2 + 1.5);
    ctx.fill();
    ctx.fillStyle = heat >= 85 ? "#ff5a2e" : heat >= 65 ? "#ff8a2e" : heat >= 45 ? "#ffd94a" : heat >= 35 ? "#7ac7d9" : "#4a9fd8";
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(bh, bw * (heat / 100)), bh, bh / 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.arc(bx + bh / 2, by + bh / 2, Math.max(1.4, bh * 0.26), 0, Math.PI * 2);
    ctx.fill();
  }

  if (selected) {
    ctx.strokeStyle = "#ffc93c";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
    ctx.setLineDash([]);
  }
}

/** Fake building for texture icons: the exact map drawing, posed. */
function iconBuilding(kind: BuildingKind): Building {
  const recipes: Partial<Record<BuildingKind, ItemId>> = {
    constructor: "ironPlate",
    assembler: "titaniumAlloy",
    advancedAssembler: "factoryCore",
    particleAccelerator: "antimatterCell",
    crusher: "orePowder",
    arcFurnace: "steel",
    refinery: "plastic",
  };
  return {
    id: 7, kind, x: 0, y: 0, dir: 0, resource: kind === "miner" ? "ironOre" : null,
    input: {}, output: {}, storage: {}, fuel: 5, burnLeft: 30, progress: 0,
    crafting: null, recipe: recipes[kind] ?? null, splitIndex: 0,
    state: "trabalhando", level: 1, oil: kind === "tank" || kind === "bigTank" ? 120 : 10,
    fluid: kind === "tank" || kind === "bigTank" ? "water" : null,
    charge: kind === "powerCentral" ? 2400 : kind === "batteryBank" ? 400 : kind === "batteryBank2" ? 2000 : kind === "accumulator" ? 9000 : 0,
    portMode: kind === "port" ? "load" : undefined,
    decorText: kind === "sign" ? "Ferro" : undefined,
    decorColor: kind === "banner" ? "gold" : undefined,
  };
}

const FLOOR_TOOL_KIND: Record<string, FloorKind> = {
  floor: "concrete",
  floorMetal: "metal",
  floorWood: "wood",
  floorCaveStone: "caveStone",
  floorCrystal: "crystal",
  floorMoon: "moonStone",
  floorDeck: "deck",
};

/**
 * Menu/hotbar/creative/manual icon drawn with the SAME texture the piece
 * wears on the map (machine body + glyph, belt rails per tier, pipe
 * sight-channel, rail sleepers, sagging cable, floor material, connected
 * wall/fence segment, sign with text, banner cloth). Returns false for
 * pure UI actions (camera, demolish…), which keep their line icons.
 */
export function drawMapTextureIcon(
  ctx: CanvasRenderingContext2D,
  tool: string,
  size: number,
  cave: boolean | string = false,
): boolean {
  const prevThemes = { cave: caveTheme, moon: moonTheme, beach: beachTheme };
  setWorldThemes(typeof cave === "string" ? cave : cave ? "cave" : "classic");
  try {
    const pad = size * 0.04;
    const inner = size - pad * 2;
    // hasOwn, never a bare lookup: "constructor" is a real tool id and
    // FLOOR_TOOL_KIND["constructor"] would resolve through the prototype
    // to Object's constructor — truthy — painting the Construtora icon
    // as an abstract floor facet instead of the machine on the map
    const floorKind = Object.hasOwn(FLOOR_TOOL_KIND, tool) ? FLOOR_TOOL_KIND[tool] : undefined;
    if (floorKind) {
      drawFloorTile(ctx, pad, pad, inner, floorKind, 3, 5);
      return true;
    }
    if (tool === "floorRemove") {
      drawFloorTile(ctx, pad, pad, inner, "concrete", 3, 5);
      ctx.strokeStyle = "#e5484d";
      ctx.lineWidth = Math.max(2.5, size * 0.09);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(size * 0.24, size * 0.24);
      ctx.lineTo(size * 0.76, size * 0.76);
      ctx.moveTo(size * 0.76, size * 0.24);
      ctx.lineTo(size * 0.24, size * 0.76);
      ctx.stroke();
      return true;
    }
    if (tool === "belt" || tool === "belt2" || tool === "belt3" || tool === "belt4" || tool === "beltBridge") {
      const tier = (tool === "belt4" ? 4 : tool === "belt3" ? 3 : tool === "belt2" ? 2 : 1) as 1 | 2 | 3 | 4;
      const elev = tool === "beltBridge";
      const belt: Belt = { x: 0, y: 0, dir: 0, tier, elev: elev ? true : undefined };
      const map = new Map<number, Belt>([
        [nkey(-1, 0), { x: -1, y: 0, dir: 0, tier, elev: elev ? true : undefined }],
        [nkey(0, 0), belt],
        [nkey(1, 0), { x: 1, y: 0, dir: 0, tier, elev: elev ? true : undefined }],
      ]);
      if (elev) {
        drawDeckSupports(ctx, pad, pad, inner, 0, false);
        ctx.save();
        ctx.translate(0, -inner * 0.1);
        drawBeltShape(ctx, map, belt, pad, pad, inner, 0.35, false, undefined, true);
        ctx.restore();
      } else {
        drawBeltShape(ctx, map, belt, pad, pad, inner, 0.35, false, undefined, true);
      }
      return true;
    }
    if (tool === "pipe" || tool === "pipeBridge") {
      const elev = tool === "pipeBridge";
      if (elev) drawDeckSupports(ctx, pad, pad, inner, 0, false);
      drawPipeCellShape(ctx, pad, pad, inner, {
        conns: [
          { dx: 1, dy: 0, kind: elev ? "ground" : "pipe" },
          { dx: -1, dy: 0, kind: elev ? "ground" : "pipe" },
        ],
        fill: 0.85, fluid: "water", preview: false, elev, dir: 0, time: 0.4, wx: 0, wy: 0, flowSign: 1,
      });
      return true;
    }
    if (tool === "rail") {
      drawRailCellShape(ctx, pad, pad, inner, [[1, 0], [-1, 0]], false, null);
      return true;
    }
    if (tool === "cable") {
      // two pole tops with the real sagging cable between them
      for (const px of [size * 0.14, size * 0.86]) {
        ctx.fillStyle = caveTheme ? "#5a4a68" : moonTheme ? "#5d6a80" : beachTheme ? "#8a6a45" : "#7a5a38";
        ctx.fillRect(px - size * 0.035, size * 0.18, size * 0.07, size * 0.74);
        ctx.fillStyle = caveTheme ? "#6a5a84" : moonTheme ? "#7d8aa0" : beachTheme ? "#a9855a" : "#9a7448";
        ctx.fillRect(px - size * 0.035, size * 0.18, size * 0.03, size * 0.74);
        ctx.fillRect(px - size * 0.11, size * 0.24, size * 0.22, size * 0.06);
        ctx.fillStyle = caveTheme ? "#4ae8d8" : moonTheme ? "#a8d8ff" : beachTheme ? "#40c8dc" : "#ffd94a";
        ctx.beginPath();
        ctx.arc(px, size * 0.21, Math.max(2, size * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(24,18,12,0.95)";
      ctx.lineWidth = Math.max(2.5, size * 0.075);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(size * 0.14, size * 0.21);
      ctx.quadraticCurveTo(size * 0.5, size * 0.62, size * 0.86, size * 0.21);
      ctx.stroke();
      ctx.strokeStyle = caveTheme ? "rgba(74,232,216,0.85)" : moonTheme ? "rgba(168,216,255,0.9)" : beachTheme ? "rgba(64,200,220,0.9)" : "rgba(255,201,60,0.9)";
      ctx.lineWidth = Math.max(1.4, size * 0.035);
      ctx.beginPath();
      ctx.moveTo(size * 0.14, size * 0.2);
      ctx.quadraticCurveTo(size * 0.5, size * 0.6, size * 0.86, size * 0.2);
      ctx.stroke();
      return true;
    }
    if (Object.hasOwn(BUILDING_STYLE, tool)) {
      const kind = tool as BuildingKind;
      const dirs: DecorDirs = [true, false, true, false];
      drawBuilding(ctx, iconBuilding(kind), pad, pad, inner, 0.6, true, false, 0.7, false, undefined, dirs);
      return true;
    }
    return false;
  } finally {
    caveTheme = prevThemes.cave;
    moonTheme = prevThemes.moon;
    beachTheme = prevThemes.beach;
  }
}

/** Item icon with the exact shape the item wears riding a belt. */
export function drawItemTextureIcon(
  ctx: CanvasRenderingContext2D,
  item: ItemId,
  size: number,
): void {
  drawItemShape(ctx, item, size / 2, size / 2, size * 0.92);
}

/** Night lights: warm windows + furnace/generator glow over the dark veil. */
function drawNightLights(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  w: number,
  h: number,
  darkness: number,
  time: number,
) {
  if (darkness < 0.04) return;
  const cell = s.camera.cell;
  const strength = Math.min(1, darkness / 0.4);
  let drawn = 0;
  for (const b of s.buildings) {
    if (drawn >= 48) break; // gradient glows are the priciest draw call
    const c = buildingCenter(b);
    const p = worldToScreen(s, w, h, c.x, c.y);
    if (p.x < -cell * 2 || p.y < -cell * 2 || p.x > w + cell * 2 || p.y > h + cell * 2) continue;
    const hot = b.kind === "furnace" || b.kind === "arcFurnace" || b.kind === "generator" || b.kind === "fuelGenerator" || b.kind === "refinery" || b.kind === "oilGenerator" || b.kind === "hydroGenerator" || b.kind === "nuclearReactor" || b.kind === "fusionReactor" || b.kind === "voidGenerator" || b.kind === "particleAccelerator" || b.kind === "lavaGenerator";
    const lit = b.off ? false
      : b.kind === "lamp" ? true
      : b.kind === "powerPole" || b.kind === "bigPowerPole" ? b.state.includes("MW") && !b.state.includes(" 0/")
      : hot ? b.state === "trabalhando" || b.state === "refinando" || b.burnLeft > 0
      : b.kind !== "chest" && b.kind !== "fence" && b.kind !== "sign" && b.kind !== "wall" && b.kind !== "banner" && b.kind !== "tank" && b.kind !== "bigTank" && b.kind !== "silo" && b.kind !== "wasteStorage" && b.kind !== "storageTerminal" && b.kind !== "solarPanel" && b.kind !== "accumulator" && b.kind !== "batteryBank" && b.kind !== "batteryBank2" && b.kind !== "dronePad" && b.kind !== "splitter" && b.kind !== "merger" && b.kind !== "delivery" && b.kind !== "trainStation";
    if (!lit) continue;
    drawn += 1;
    const radius = cell * (b.kind === "lamp" ? 1.5 : hot ? 1.15 : 0.75);
    const flick = hot ? 0.85 + Math.sin(time * 9 + b.id * 2) * 0.15 : 1;
    const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, radius);
    grad.addColorStop(0, `rgba(255,${hot ? 150 : 205},70,${0.5 * strength * flick})`);
    grad.addColorStop(1, "rgba(255,170,60,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
    // two lit windows, only on buildings that have windows: the
    // generic pair used to stamp over solar panels, batteries, drone
    // pads, splitters and stations, covering their own glyphs
    const windowed = b.kind === "miner" || b.kind === "furnace" || b.kind === "constructor" ||
      b.kind === "crusher" || b.kind === "arcFurnace" || b.kind === "assembler" ||
      b.kind === "advancedAssembler" || b.kind === "refinery" || b.kind === "generator" ||
      b.kind === "fuelGenerator" || b.kind === "extractor" || b.kind === "waterPump";
    if (windowed) {
      ctx.fillStyle = `rgba(255,220,130,${0.95 * strength})`;
      const ww = Math.max(3, cell * 0.11);
      ctx.fillRect(p.x - cell * 0.24, p.y + cell * 0.08, ww, ww);
      ctx.fillRect(p.x + cell * 0.13, p.y + cell * 0.08, ww, ww);
    }
  }
}

let floorCache: { ref: string[]; len: number; cells: Array<{ x: number; y: number }> } | null = null;
function floorCellsCache(floors: string[]): Array<{ x: number; y: number }> {
  if (!floorCache || floorCache.ref !== floors || floorCache.len !== floors.length) {
    const cells: Array<{ x: number; y: number }> = [];
    for (const k of floors) {
      const comma = k.indexOf(",");
      if (comma < 0) continue;
      cells.push({ x: Number(k.slice(0, comma)), y: Number(k.slice(comma + 1)) });
    }
    floorCache = { ref: floors, len: floors.length, cells };
  }
  return floorCache.cells;
}

/** Whole-map terrain image, baked once per world (seed/ice): 4px per
 *  cell with the same speckles, node nuggets and trees the detailed
 *  per-cell drawing produces. Below TERRAIN_CACHE_CELL the frame draws
 *  ONE scaled region of this image instead of thousands of per-cell
 *  speckle rects — the single biggest wide-zoom saving. Water/lake
 *  shimmer freezes in the cache (it returns at detailed zoom). */
const TERRAIN_CACHE_PX = 4;
let terrainCache: HTMLCanvasElement | null = null;
let terrainCacheSeed = -1;
let terrainCacheIce = false;
let terrainCacheCave = false;
let terrainCacheType = "";
let terrainCacheCustomVersion = -1;
function terrainCacheCanvas(): HTMLCanvasElement | null {
  const type = getWorldType();
  const cave = type === "cave";
  const customVersion = getCustomTerrainVersion();
  if (terrainCache && terrainCacheSeed === getWorldSeed() && terrainCacheIce === getIceWorld() && terrainCacheCave === cave
    && terrainCacheType === type && terrainCacheCustomVersion === customVersion) {
    return terrainCache;
  }
  terrainCacheSeed = getWorldSeed();
  terrainCacheIce = getIceWorld();
  terrainCacheCave = cave;
  terrainCacheType = type;
  terrainCacheCustomVersion = customVersion;
  setWorldThemes(type);
  if (typeof document === "undefined") return null;
  const gw = worldWidthFor(getWorldType());
  const gh = worldHeightFor(getWorldType());
  terrainCache = document.createElement("canvas");
  terrainCache.width = gw * TERRAIN_CACHE_PX;
  terrainCache.height = gh * TERRAIN_CACHE_PX;
  const tctx = terrainCache.getContext("2d");
  if (!tctx) return terrainCache;
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      drawTerrainCell(tctx, gx, gy, gx * TERRAIN_CACHE_PX, gy * TERRAIN_CACHE_PX, TERRAIN_CACHE_PX, 0);
    }
  }
  return terrainCache;
}

/** Rivet: light steel head with a dark centre. */
function drawRivet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = "#9aa4ae";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Iron structure around the world: the playable terrain sits on a dark steel
 * platform. Outside the map the backdrop is riveted iron plates (world-
 * aligned, so it pans with the camera) instead of the old flat green.
 * Only plates outside the world are detailed; the loop is bounded by the
 * screen, so the wide zoom stays light.
 */
function drawIronBackdrop(ctx: CanvasRenderingContext2D, s: GameState, w: number, h: number) {
  const cell = s.camera.cell;
  const simple = cell < 8; // far zoom: flat plates, no rivets/braces
  const gw = worldWidthFor(s.worldType);
  const gh = worldHeightFor(s.worldType);
  ctx.fillStyle = caveTheme ? "#171a21" : moonTheme ? "#141821" : beachTheme ? "#1d2b33" : "#202329";
  ctx.fillRect(0, 0, w, h);
  // fixed 4-cell plates: clamping the pixel size made plates jump
  // scale/position mid-zoom when the clamp engaged
  const plate = cell * 4;
  const origin = worldToScreen(s, w, h, 0, 0);
  const i0 = Math.floor(-origin.x / plate);
  const i1 = Math.ceil((w - origin.x) / plate);
  const j0 = Math.floor(-origin.y / plate);
  const j1 = Math.ceil((h - origin.y) / plate);
  const plateCells = plate / cell;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      // skip plates fully under the terrain (nothing of them would show)
      const wx0 = i * plateCells;
      const wy0 = j * plateCells;
      if (wx0 >= 0 && wy0 >= 0 && wx0 + plateCells <= gw && wy0 + plateCells <= gh) continue;
      const x = origin.x + i * plate;
      const y = origin.y + j * plate;
      ctx.fillStyle = caveTheme ? ((i + j) % 2 === 0 ? "#1e222c" : "#1a1e27")
        : moonTheme ? ((i + j) % 2 === 0 ? "#1c212e" : "#181d28")
        : beachTheme ? ((i + j) % 2 === 0 ? "#24343e" : "#202e38")
        : (i + j) % 2 === 0 ? "#262a31" : "#22262d";
      ctx.fillRect(x, y, plate, plate);
      if (simple) continue;
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.75, y + 0.75, plate - 1.5, plate - 1.5);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(x + 2, y + 2, plate - 4, 2);
      ctx.fillRect(x + 2, y + 2, 2, plate - 4);
      // occasional diagonal brace, like a truss panel
      if (hash(i * 3 + 7, j * 5 + 1) > 0.72) {
        ctx.strokeStyle = "rgba(0,0,0,0.38)";
        ctx.lineWidth = Math.max(3, plate * 0.055);
        ctx.beginPath();
        if (hash(i, j) > 0.5) {
          ctx.moveTo(x + 6, y + plate - 6);
          ctx.lineTo(x + plate - 6, y + 6);
        } else {
          ctx.moveTo(x + 6, y + 6);
          ctx.lineTo(x + plate - 6, y + plate - 6);
        }
        ctx.stroke();
      }
      const inset = Math.max(7, plate * 0.09);
      const r = Math.min(3.4, Math.max(2, plate * 0.032));
      drawRivet(ctx, x + inset, y + inset, r);
      drawRivet(ctx, x + plate - inset, y + inset, r);
      drawRivet(ctx, x + inset, y + plate - inset, r);
      drawRivet(ctx, x + plate - inset, y + plate - inset, r);
    }
  }
}

/**
 * The iron frame hugging the whole map: a steel beam band just outside the
 * world edge, segment joints and rivets every 8 cells, reinforced corner
 * plates and a thin gold pinstripe against the terrain. Drawn over the
 * terrain edge but under buildings, at every zoom (thinner when far out).
 */
function drawIronFrame(ctx: CanvasRenderingContext2D, s: GameState, w: number, h: number) {
  const cell = s.camera.cell;
  const o = worldToScreen(s, w, h, 0, 0);
  const gw = worldWidthFor(s.worldType);
  const gh = worldHeightFor(s.worldType);
  const W = gw * cell;
  const H = gh * cell;
  const t = Math.min(32, Math.max(7, cell * 0.85)); // beam thickness
  if (o.x - t > w || o.y - t > h || o.x + W + t < 0 || o.y + H + t < 0) return;
  // beam band (fully outside the playable edge)
  ctx.fillStyle = caveTheme ? "#2b303c" : moonTheme ? "#2e3547" : beachTheme ? "#33505c" : "#33383f";
  ctx.fillRect(o.x - t, o.y - t, W + 2 * t, t);
  ctx.fillRect(o.x - t, o.y + H, W + 2 * t, t);
  ctx.fillRect(o.x - t, o.y, t, H);
  ctx.fillRect(o.x + W, o.y, t, H);
  // lighter inner strip + darker outer strip, for a machined edge
  const inner = t * 0.38;
  const outer = t * 0.26;
  ctx.fillStyle = "#454c55";
  ctx.fillRect(o.x - t, o.y - inner, W + 2 * t, inner);
  ctx.fillRect(o.x - t, o.y + H, W + 2 * t, inner);
  ctx.fillRect(o.x - inner, o.y, inner, H);
  ctx.fillRect(o.x + W, o.y, inner, H);
  ctx.fillStyle = "#262a30";
  ctx.fillRect(o.x - t, o.y - t, W + 2 * t, outer);
  ctx.fillRect(o.x - t, o.y + H + t - outer, W + 2 * t, outer);
  ctx.fillRect(o.x - t, o.y, outer, H);
  ctx.fillRect(o.x + W + t - outer, o.y, outer, H);
  if (cell < 8) {
    // far zoom: beam + gold pinstripe only (rivets would be sub-pixel)
    ctx.strokeStyle = caveTheme ? "rgba(74,232,216,0.8)" : moonTheme ? "rgba(160,200,255,0.85)" : beachTheme ? "rgba(64,200,220,0.85)" : "rgba(201,162,39,0.85)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(o.x - 1.5, o.y - 1.5, W + 3, H + 3);
    return;
  }
  // segment joints + rivets every 8 cells (only where on screen)
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = Math.max(1.5, t * 0.07);
  ctx.beginPath();
  for (let gx = 8; gx < gw; gx += 8) {
    const x = o.x + gx * cell;
    if (x < -t || x > w + t) continue;
    ctx.moveTo(x, o.y - t);
    ctx.lineTo(x, o.y);
    ctx.moveTo(x, o.y + H);
    ctx.lineTo(x, o.y + H + t);
  }
  for (let gy = 8; gy < gh; gy += 8) {
    const y = o.y + gy * cell;
    if (y < -t || y > h + t) continue;
    ctx.moveTo(o.x - t, y);
    ctx.lineTo(o.x, y);
    ctx.moveTo(o.x + W, y);
    ctx.lineTo(o.x + W + t, y);
  }
  ctx.stroke();
  const rr = Math.min(4.5, Math.max(1.6, t * 0.16));
  for (let gx = 4; gx < gw; gx += 8) {
    const x = o.x + gx * cell;
    if (x < -t || x > w + t) continue;
    if (o.y - t / 2 > -t && o.y - t / 2 < h + t) drawRivet(ctx, x, o.y - t / 2, rr);
    if (o.y + H + t / 2 > -t && o.y + H + t / 2 < h + t) drawRivet(ctx, x, o.y + H + t / 2, rr);
  }
  for (let gy = 4; gy < gh; gy += 8) {
    const y = o.y + gy * cell;
    if (y < -t || y > h + t) continue;
    if (o.x - t / 2 > -t && o.x - t / 2 < w + t) drawRivet(ctx, o.x - t / 2, y, rr);
    if (o.x + W + t / 2 > -t && o.x + W + t / 2 < w + t) drawRivet(ctx, o.x + W + t / 2, y, rr);
  }
  // reinforced corner plates with a diagonal brace
  const c = t * 2.1;
  for (const [cx, cy] of [[o.x, o.y], [o.x + W, o.y], [o.x, o.y + H], [o.x + W, o.y + H]] as const) {
    if (cx < -c || cy < -c || cx > w + c || cy > h + c) continue;
    ctx.fillStyle = "#3d434c";
    ctx.fillRect(cx - c / 2, cy - c / 2, c, c);
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - c / 2 + 1, cy - c / 2 + 1, c - 2, c - 2);
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = Math.max(2.5, t * 0.16);
    ctx.beginPath();
    ctx.moveTo(cx - c / 2 + 4, cy + c / 2 - 4);
    ctx.lineTo(cx + c / 2 - 4, cy - c / 2 + 4);
    ctx.stroke();
    const inset = c * 0.2;
    drawRivet(ctx, cx - c / 2 + inset, cy - c / 2 + inset, rr);
    drawRivet(ctx, cx + c / 2 - inset, cy - c / 2 + inset, rr);
    drawRivet(ctx, cx - c / 2 + inset, cy + c / 2 - inset, rr);
    drawRivet(ctx, cx + c / 2 - inset, cy + c / 2 - inset, rr);
  }
  // gold pinstripe against the terrain + dark outer edge
  ctx.strokeStyle = caveTheme ? "rgba(74,232,216,0.8)" : moonTheme ? "rgba(160,200,255,0.85)" : beachTheme ? "rgba(64,200,220,0.85)" : "rgba(201,162,39,0.85)";
  ctx.lineWidth = Math.min(3, Math.max(1.5, cell * 0.07));
  ctx.strokeRect(o.x - 1.5, o.y - 1.5, W + 3, H + 3);
  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.lineWidth = 2;
  ctx.strokeRect(o.x - t + 1, o.y - t + 1, W + 2 * t - 2, H + 2 * t - 2);
}

/** Marker colour per building family in the numbers overview. */
function overviewMarkerColor(kind: BuildingKind): string {
  switch (kind) {
    case "hydroGenerator": case "generator": case "oilGenerator": case "solarPanel":
    case "fuelGenerator": case "nuclearReactor": case "fusionReactor": case "voidGenerator": case "lavaGenerator":
    case "solarArray": case "tideGenerator": case "windTurbine":
      return "#ffc93c"; // generation: gold
    case "batteryBank": case "batteryBank2": case "accumulator": case "powerCentral":
      return "#ffe9a8"; // storage of energy: pale gold
    case "powerPole": case "bigPowerPole": case "lamp":
      return "#e8e8e8"; // poles: white dots
    case "miner": case "extractor": case "waterPump":
      return "#f08c2e"; // extraction: orange
    case "chest": case "silo": case "storageTerminal": case "delivery": case "wasteStorage":
      return "#c98a4b"; // storage: wood brown
    case "tank": case "bigTank": case "refinery":
      return "#4aa3c7"; // fluids: blue
    case "dronePad": case "trainStation": case "port":
      return "#b07fe8"; // transport hubs: violet
    case "fence": case "sign": case "wall": case "banner":
      return "#8a8f96"; // decor: grey
    default:
      return "#7fb069"; // machines: green
  }
}

/**
 * Static snapshot behind the numbers overview: flat backdrop, the cached
 * whole-map terrain image (one drawImage), a dark veil, then simple
 * batched markers — belts/pipes/rails as dots, cables as faint lines,
 * buildings as coloured squares with an alert dot. No animation, no
 * per-cell detail, no items/drones/trains/weather. The caller redraws
 * this ONLY when the camera, viewport or factory layout changes; while
 * the player just watches the numbers, the canvas is not touched at
 * all, so a TV-sized canvas costs nothing per frame.
 */
export function drawOverviewStatic(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  w: number,
  h: number,
) {
  setActiveWorld(s);
  setWorldThemes(s.worldType);
  const cell = s.camera.cell;
  ctx.fillStyle = caveTheme ? "#171a21" : moonTheme ? "#141821" : beachTheme ? "#1d2b33" : "#202329";
  ctx.fillRect(0, 0, w, h);
  const origin = worldToScreen(s, w, h, 0, 0);
  const mapW = worldWidthFor(s.worldType) * cell;
  const mapH = worldHeightFor(s.worldType) * cell;
  const cache = terrainCacheCanvas();
  if (cache) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cache, origin.x, origin.y, mapW, mapH);
    ctx.imageSmoothingEnabled = true;
  } else {
    ctx.fillStyle = caveTheme ? "#383e4a" : moonTheme ? "#8b919d" : beachTheme ? "#7fb069" : "#4f9c34";
    ctx.fillRect(origin.x, origin.y, mapW, mapH);
  }
  // veil: the map is a backdrop now, the numbers are the content
  ctx.fillStyle = "rgba(16,18,22,0.42)";
  ctx.fillRect(origin.x, origin.y, mapW, mapH);

  const dot = Math.max(1.5, cell * 0.55);
  const drawDots = (cells: Array<{ x: number; y: number }>, color: string, size: number) => {
    if (!cells.length) return;
    // thousands of belts: stride-sample — dotted lines still read as
    // routes on a backdrop, at half the rects
    const stride = cells.length > 3500 ? 2 : 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < cells.length; i += stride) {
      const c = cells[i];
      if (!c) continue;
      const p = worldToScreen(s, w, h, c.x + 0.5, c.y + 0.5);
      if (p.x < -4 || p.y < -4 || p.x > w + 4 || p.y > h + 4) continue;
      ctx.rect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.fill();
  };
  drawDots(s.belts.filter((b) => b.elev !== true), "rgba(128,136,146,0.95)", dot);
  drawDots(s.pipes.filter((pp) => pp.elev !== true && pp.fluid === "water"), "rgba(74,163,199,0.9)", dot);
  drawDots(s.pipes.filter((pp) => pp.elev !== true && pp.fluid === "oil"), "rgba(201,138,75,0.9)", dot);
  drawDots(s.pipes.filter((pp) => pp.elev !== true && pp.fluid === null), "rgba(154,164,174,0.8)", dot);
  drawDots(s.rails, "rgba(170,175,182,0.85)", dot);
  // raised deck (elevador) reads brighter, lifted a hair over the crossing
  const deckDot = Math.max(1.8, dot * 1.15);
  drawDots(s.belts.filter((b) => b.elev === true), "rgba(255,217,112,0.95)", deckDot);
  drawDots(s.pipes.filter((pp) => pp.elev === true), "rgba(168,220,255,0.95)", deckDot);

  if (s.cables.length) {
    const byId = new Map(s.buildings.map((b) => [b.id, b]));
    ctx.strokeStyle = "rgba(255,201,60,0.32)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const cable of s.cables) {
      const a = byId.get(cable.a);
      const b = byId.get(cable.b);
      if (!a || !b) continue;
      const pa = worldToScreen(s, w, h, a.x + buildingSize(a.kind) / 2, a.y + buildingSize(a.kind) / 2);
      const pb = worldToScreen(s, w, h, b.x + buildingSize(b.kind) / 2, b.y + buildingSize(b.kind) / 2);
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();
  }

  // buildings batched by family colour; alert dot for stopped machines
  const byColor = new Map<string, Array<{ x: number; y: number; size: number }>>();
  const alerts: Array<{ x: number; y: number; color: string }> = [];
  for (const b of s.buildings) {
    const size = Math.max(2.5, buildingSize(b.kind) * cell - 0.5);
    const p = worldToScreen(s, w, h, b.x, b.y);
    if (p.x < -size || p.y < -size || p.x > w + size || p.y > h + size) continue;
    const color = b.kind === "banner" ? bannerColor(b.decorColor).hex : overviewMarkerColor(b.kind);
    const list = byColor.get(color);
    if (list) list.push({ x: p.x, y: p.y, size });
    else byColor.set(color, [{ x: p.x, y: p.y, size }]);
    if (b.state === "sem ligação") alerts.push({ x: p.x + size, y: p.y, color: "#f08c2e" });
    else if (b.state.startsWith("sem ") || b.state.includes("bloquead") || b.state.includes("cheia")) {
      alerts.push({ x: p.x + size, y: p.y, color: "#e5484d" });
    }
  }
  for (const [color, rects] of byColor) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const r of rects) ctx.rect(r.x, r.y, r.size, r.size);
    ctx.fill();
  }
  for (const color of ["#f08c2e", "#e5484d"]) {
    const dots = alerts.filter((a) => a.color === color);
    if (!dots.length) continue;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const a of dots) ctx.arc(a.x, a.y, Math.max(1.6, cell * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }

  // gold frame so the world edge reads at a glance
  ctx.strokeStyle = caveTheme ? "rgba(74,232,216,0.8)" : moonTheme ? "rgba(160,200,255,0.85)" : beachTheme ? "rgba(64,200,220,0.85)" : "rgba(201,162,39,0.85)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(origin.x - 1.5, origin.y - 1.5, mapW + 3, mapH + 3);
}

/** Visual pose of a train on the drawn track. The simulation moves
 *  the train centre-to-centre along rail cells (unchanged); rendering
 *  maps the half-cell before and after a turn onto the same quarter
 *  arc the track is drawn with, tangent-continuous with the straights
 *  on both sides, so the locomotive rounds the bend instead of
 *  snapping 90 degrees at the cell centre. `arcCell` remembers the
 *  turn being taken so a T/cross exit keeps the entry it came from. */
export interface TrainPose {
  x: number;
  y: number;
  angle: number;
  /** set when the pose sits on a curve arc (for the wagon fallback) */
  arc?: { cellX: number; cellY: number; entry: Side; exit: Side; t: number };
}
export interface TrainTrail {
  arcCell: number | null;
  arcEntry: Side | null;
  points: TrainPose[];
  heading: [number, number] | null;
}

export function trainVisualPose(
  rails: Array<{ x: number; y: number }>,
  train: Train,
  trail?: TrainTrail,
): TrainPose {
  const railSet = new Set(rails.map((r) => nkey(r.x, r.y)));
  const arcPose = (cellX: number, cellY: number, entry: Side, exit: Side, t: number): TrainPose => {
    const p = beltCurvePoint(
      { entry: [entry[0], entry[1]], exit: [exit[0], exit[1]] },
      Math.min(1, Math.max(0, t)),
    );
    return {
      x: cellX + p.x, y: cellY + p.y, angle: Math.atan2(p.ty, p.tx),
      arc: { cellX, cellY, entry, exit, t: Math.min(1, Math.max(0, t)) },
    };
  };
  const next = train.path[0];
  if (train.phase === "travel" && next) {
    const vx = next.x + 0.5 - train.x;
    const vy = next.y + 0.5 - train.y;
    const dist = Math.hypot(vx, vy);
    if (dist > 1e-6 || train.path[1]) {
      const h: Side = dist <= 1e-6
        ? (Math.abs(Math.cos(train.angle)) >= Math.abs(Math.sin(train.angle))
          ? [Math.sign(Math.cos(train.angle)) || 1, 0]
          : [0, Math.sign(Math.sin(train.angle)) || 1])
        : Math.abs(vx) >= Math.abs(vy)
          ? [Math.sign(vx) || 1, 0]
          : [0, Math.sign(vy) || 1];
      const after = train.path[1];
      if (after) {
        const exit: Side = [after.x - next.x, after.y - next.y];
        if (exit[0] * h[0] + exit[1] * h[1] === 0 && dist <= 0.5) {
          // entering the turn: first half of the arc
          if (trail) {
            trail.arcCell = nkey(next.x, next.y);
            trail.arcEntry = [-h[0], -h[1]];
          }
          return arcPose(next.x, next.y, [-h[0], -h[1]], exit, 0.5 - dist);
        }
      }
      // leaving a turn: second half of the arc, inside the corner cell
      const cellX = Math.floor(train.x);
      const cellY = Math.floor(train.y);
      const u = (train.x - (cellX + 0.5)) * h[0] + (train.y - (cellY + 0.5)) * h[1];
      if (u >= -0.001 && u <= 0.5) {
        let entry: Side | null = null;
        if (trail && trail.arcCell === nkey(cellX, cellY) && trail.arcEntry) {
          entry = trail.arcEntry;
        } else if (!railSet.has(nkey(cellX - h[0], cellY - h[1]))) {
          const sides: Side[] = h[0] !== 0 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
          const found = sides.filter(([sx, sy]) => railSet.has(nkey(cellX + sx, cellY + sy)));
          if (found.length === 1) entry = found[0] ?? null;
        }
        if (entry && entry[0] * h[0] + entry[1] * h[1] === 0) {
          return arcPose(cellX, cellY, entry, h, 0.5 + u);
        }
      }
      if (trail && u > 0.5) {
        trail.arcCell = null;
        trail.arcEntry = null;
      }
      return { x: train.x, y: train.y, angle: dist > 1e-6 ? Math.atan2(vy, vx) : train.angle };
    }
  }
  // stopped: sit on the arc if docked in a curve cell
  const cellX = Math.floor(train.x);
  const cellY = Math.floor(train.y);
  const dirs: Side[] = [];
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIR_VEC[d] ?? [0, 0];
    if (railSet.has(nkey(cellX + dx, cellY + dy)) &&
        !parallelSeam((hx, hy) => railSet.has(nkey(hx, hy)), cellX, cellY, dx, dy)) {
      dirs.push([dx, dy]);
    }
  }
  if (
    dirs.length === 2 &&
    (dirs[0]?.[0] ?? 0) * (dirs[1]?.[0] ?? 0) + (dirs[0]?.[1] ?? 0) * (dirs[1]?.[1] ?? 0) === 0 &&
    Math.hypot(train.x - (cellX + 0.5), train.y - (cellY + 0.5)) < 0.51
  ) {
    const d0 = dirs[0] ?? [1, 0];
    const d1 = dirs[1] ?? [0, 1];
    const pose = arcPose(cellX, cellY, d0, d1, 0.5);
    const dot = Math.cos(pose.angle) * Math.cos(train.angle) +
      Math.sin(pose.angle) * Math.sin(train.angle);
    if (dot < 0) {
      pose.angle += Math.PI;
      if (pose.arc) {
        const entry = pose.arc.entry;
        pose.arc.entry = pose.arc.exit;
        pose.arc.exit = entry;
        pose.arc.t = 1 - pose.arc.t;
      }
    }
    return pose;
  }
  return { x: train.x, y: train.y, angle: train.angle };
}

/** Per-train render trail (visual only, keyed by the train object):
 *  the wagon follows the locomotive's drawn path around bends. */
const trainTrails = new WeakMap<Train, TrainTrail>();

function wagonPose(trail: TrainTrail, loco: TrainPose, behind: number): TrainPose {
  const pts = trail.points;
  let remaining = behind;
  for (let i = pts.length - 1; i > 0; i--) {
    const a = pts[i];
    const b = pts[i - 1];
    if (!a || !b) continue;
    const segLen = Math.hypot(a.x - b.x, a.y - b.y);
    if (segLen < 1e-6) continue;
    if (remaining <= segLen) {
      const t = remaining / segLen;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        angle: Math.atan2(a.y - b.y, a.x - b.x),
      };
    }
    remaining -= segLen;
  }
  const oldest = pts[0] ?? loco;
  if (oldest.arc && remaining > 0) {
    // no trail yet (spawned/loaded mid-curve): place the wagon back
    // along the same arc, then along the entry straight
    const { cellX, cellY, entry, exit, t } = oldest.arc;
    const arcLen = Math.PI / 4;
    const tw = t - remaining / arcLen;
    if (tw >= 0) {
      const p = beltCurvePoint(
        { entry: [entry[0], entry[1]], exit: [exit[0], exit[1]] }, tw,
      );
      return { x: cellX + p.x, y: cellY + p.y, angle: Math.atan2(p.ty, p.tx) };
    }
    const rest = -tw * arcLen;
    return {
      x: cellX + 0.5 + entry[0] * (0.5 + rest),
      y: cellY + 0.5 + entry[1] * (0.5 + rest),
      angle: Math.atan2(-entry[1], -entry[0]),
    };
  }
  return {
    x: oldest.x - Math.cos(oldest.angle) * remaining,
    y: oldest.y - Math.sin(oldest.angle) * remaining,
    angle: oldest.angle,
  };
}

export function drawWorld(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  w: number,
  h: number,
  opts: DrawOpts,
) {
  setActiveWorld(s);
  setWorldThemes(s.worldType);
  const cell = s.camera.cell;
  drawIronBackdrop(ctx, s, w, h);

  const tl = screenToWorld(s, w, h, 0, 0);
  const br = screenToWorld(s, w, h, w, h);
  const x0 = Math.max(0, Math.floor(tl.x));
  const y0 = Math.max(0, Math.floor(tl.y));
  const x1 = Math.min(worldWidthFor(s.worldType) - 1, Math.ceil(br.x));
  const y1 = Math.min(worldHeightFor(s.worldType) - 1, Math.ceil(br.y));

  const lod = cell < LOD_CELL;
  const beltDetail = cell >= BELT_DETAIL_CELL;
  if (cell < TERRAIN_CACHE_CELL) {
    const cache = terrainCacheCanvas();
    if (cache) {
      const origin = worldToScreen(s, w, h, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cache, origin.x, origin.y, worldWidthFor(s.worldType) * cell, worldHeightFor(s.worldType) * cell);
      ctx.imageSmoothingEnabled = true;
    }
  } else {
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const p = worldToScreen(s, w, h, gx, gy);
        drawTerrainCell(ctx, gx, gy, p.x, p.y, cell, opts.time);
      }
    }
  }

  // iron frame around the whole map (over the terrain edge, under buildings)
  drawIronFrame(ctx, s, w, h);

  // Construction grid (only while a build tool is selected and the player
  // left it on): soft minor lines, gold master lines every 5 cells, and a
  // highlighted ghost/cursor cell. Fades out at whole-map zoom so the
  // wide view stays clean.
  if (opts.showGrid && cell >= 10) {
    const drawLines = (step: number, style: string, width: number, offset = 0) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      const startX = Math.floor(x0 / step) * step;
      for (let gx = startX; gx <= x1 + 1; gx += step) {
        if (gx < x0) continue;
        const p = worldToScreen(s, w, h, gx, y0);
        ctx.moveTo(p.x + offset, p.y);
        ctx.lineTo(p.x + offset, p.y + (y1 - y0 + 1) * cell);
      }
      const startY = Math.floor(y0 / step) * step;
      for (let gy = startY; gy <= y1 + 1; gy += step) {
        if (gy < y0) continue;
        const p = worldToScreen(s, w, h, x0, gy);
        ctx.moveTo(p.x, p.y + offset);
        ctx.lineTo(p.x + (x1 - x0 + 1) * cell, p.y + offset);
      }
      ctx.stroke();
    };
    if (cell >= 13) {
      drawLines(1, "rgba(0,0,0,0.20)", 1, 1);
      drawLines(1, "rgba(255,255,255,0.20)", 1);
    }
    drawLines(5, "rgba(255,217,112,0.42)", 1.6);
    const focus = opts.ghost ?? opts.cursor;
    if (focus) {
      const size = opts.ghost && opts.ghost.kind !== "belt" && opts.ghost.kind !== "belt2" &&
        opts.ghost.kind !== "belt3" && opts.ghost.kind !== "belt4" && opts.ghost.kind !== "beltBridge" && opts.ghost.kind !== "pipe" && opts.ghost.kind !== "pipeBridge" && opts.ghost.kind !== "rail" &&
        opts.ghost.kind !== "floor" && opts.ghost.kind !== "floorMetal" && opts.ghost.kind !== "floorWood" && opts.ghost.kind !== "floorCaveStone" && opts.ghost.kind !== "floorCrystal" && opts.ghost.kind !== "floorMoon" && opts.ghost.kind !== "floorDeck" && opts.ghost.kind !== "floorRemove" && opts.ghost.kind !== "demolish" && opts.ghost.kind !== "cable" && opts.ghost.kind !== "terrainBrush"
        ? buildingSize(opts.ghost.kind)
        : 1;
      const p = worldToScreen(s, w, h, focus.x, focus.y);
      ctx.fillStyle = "rgba(255,217,112,0.16)";
      ctx.fillRect(p.x, p.y, cell * size, cell * size);
      ctx.strokeStyle = "rgba(255,217,112,0.85)";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(p.x + 0.9, p.y + 0.9, cell * size - 1.8, cell * size - 1.8);
    }
  }

  // factory floor tiles: iterate the floor list (culled), never scan the
  // whole visible grid; batched flat rects at wide zoom, full material
  // texture (concrete/metal/wood/cave stone/crystal) up close
  if (s.floors.length && cell >= 5) {
    const cells = floorCellsCache(s.floors);
    const kindOf = (cx: number, cy: number): FloorKind => {
      const k = s.floorTiles?.[`${cx},${cy}`];
      return isFloorKind(k) ? k : "concrete";
    };
    if (lod) {
      const byColor = new Map<string, Array<{ x: number; y: number }>>();
      for (const c of cells) {
        if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
        const color = FLOOR_LOD[kindOf(c.x, c.y)][(c.x + c.y) % 2] ?? "#757c85";
        const list = byColor.get(color);
        if (list) list.push(c);
        else byColor.set(color, [c]);
      }
      for (const [color, list] of byColor) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const c of list) {
          const p = worldToScreen(s, w, h, c.x, c.y);
          ctx.rect(p.x, p.y, cell + 0.5, cell + 0.5);
        }
        ctx.fill();
      }
    } else {
      const floorSet = new Set(s.floors);
      for (const c of cells) {
        if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
        const p = worldToScreen(s, w, h, c.x, c.y);
        const kind = kindOf(c.x, c.y);
        const sameKind = (nx: number, ny: number) => floorSet.has(`${nx},${ny}`) && kindOf(nx, ny) === kind;
        drawFloorTile(ctx, p.x, p.y, cell, kind, c.x, c.y, {
          n: sameKind(c.x, c.y - 1),
          s: sameKind(c.x, c.y + 1),
          w: sameKind(c.x - 1, c.y),
          e: sameKind(c.x + 1, c.y),
        });
      }
    }
  }

  // railway track: one union piece per cell (see drawRailCellShape) —
  // arc curves with radial sleepers and continuous twin steel rails,
  // T/cross/end/station joins without breaks or crossing lines.
  // Preview in gold, with the existing neighbours it touches redrawn
  // first so a traced branch already meets the main line cleanly.
  // Wide zoom: batched arcs/segments, curves stay curved.
  const stationCells = new Set<number>();
  for (const b of s.buildings) {
    if (b.kind === "trainStation") stationCells.add(nkey(b.x, b.y));
  }
  const railShape = (r: { x: number; y: number }, all: Set<number>) => {
    const dirs: Side[] = [];
    const stationDirs: Side[] = [];
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR_VEC[d] ?? [0, 0];
      if (all.has(nkey(r.x + dx, r.y + dy))) {
        // two parallel tracks one cell apart stay two lines
        if (!parallelSeam((hx, hy) => all.has(nkey(hx, hy)), r.x, r.y, dx, dy)) dirs.push([dx, dy]);
      } else if (stationCells.has(nkey(r.x + dx, r.y + dy))) stationDirs.push([dx, dy]);
    }
    // track runs flush to the station wall only beyond an end of line
    let stationDir: Side | null = null;
    if (dirs.length === 0) stationDir = stationDirs[0] ?? null;
    else if (dirs.length === 1) {
      const sole = dirs[0] ?? [1, 0];
      stationDir = stationDirs.find(([sx, sy]) => sx === -sole[0] && sy === -sole[1]) ?? null;
    }
    return { dirs, stationDir };
  };
  const drawRails = (cells: Array<{ x: number; y: number }>, preview: boolean) => {
    if (!cells.length) return;
    const cellSet = new Set(cells.map((c) => nkey(c.x, c.y)));
    const all = preview
      ? new Set([...s.rails.map((r) => nkey(r.x, r.y)), ...cellSet])
      : cellSet;
    if (lod) {
      const entries: BatchEntry[] = [];
      const seen = new Set<number>();
      const addEntry = (r: { x: number; y: number }, emit: boolean) => {
        const k = nkey(r.x, r.y);
        if (seen.has(k)) return;
        seen.add(k);
        const { dirs, stationDir } = railShape(r, all);
        entries.push({
          x: r.x, y: r.y, emit,
          dirs: [
            ...dirs.map(([dx, dy]) => ({ dx, dy })),
            ...(stationDir ? [{ dx: stationDir[0], dy: stationDir[1], target: true }] : []),
          ],
        });
      };
      for (const r of cells) {
        if (r.x < x0 - 1 || r.x > x1 + 1 || r.y < y0 - 1 || r.y > y1 + 1) continue;
        addEntry(r, true);
        if (preview) {
          for (let d = 0; d < 4; d++) {
            const [dx, dy] = DIR_VEC[d] ?? [0, 0];
            if (all.has(nkey(r.x + dx, r.y + dy)) && !cellSet.has(nkey(r.x + dx, r.y + dy))) {
              addEntry({ x: r.x + dx, y: r.y + dy }, false);
            }
          }
        }
      }
      const paths = networkBatchPaths(entries, cell, (ex, ey) => worldToScreen(s, w, h, ex + 0.5, ey + 0.5));
      if (preview) {
        strokeBatchPaths(ctx, paths, "rgba(255,201,60,0.9)", Math.max(1.4, cell * 0.4));
      } else {
        strokeBatchPaths(ctx, paths, caveTheme ? "#37304a" : "#4a4d54", Math.max(1.4, cell * 0.62));
        strokeBatchPaths(ctx, paths, caveTheme ? "#8fd8cc" : "#9aa2ac", Math.max(1, cell * 0.3));
      }
      return;
    }
    const drawOne = (r: { x: number; y: number }, asPreview: boolean) => {
      if (r.x < x0 - 1 || r.x > x1 + 1 || r.y < y0 - 1 || r.y > y1 + 1) return;
      const p = worldToScreen(s, w, h, r.x, r.y);
      const { dirs, stationDir } = railShape(r, all);
      drawRailCellShape(ctx, p.x, p.y, cell, dirs, asPreview, stationDir);
    };
    if (preview) {
      // existing neighbours first, redrawn seeing the traced cells, so
      // the branch steel already meets the main rail in the preview
      const redrawn = new Set<number>();
      for (const r of cells) {
        for (let d = 0; d < 4; d++) {
          const [dx, dy] = DIR_VEC[d] ?? [0, 0];
          const k = nkey(r.x + dx, r.y + dy);
          if (!all.has(k) || cellSet.has(k) || redrawn.has(k)) continue;
          redrawn.add(k);
          drawOne({ x: r.x + dx, y: r.y + dy }, false);
        }
      }
    }
    for (const r of cells) drawOne(r, preview);
  };
  drawRails(s.rails, false);
  if (opts.railPreview) drawRails(opts.railPreview, true);

  // Power networks are only needed for detailed building/cable drawing;
  // at wide zoom skip the recompute entirely (the HUD keeps its own).
  const nets = lod ? null : computePowerNetworks(s);
  const buildingMap = new Map<number, Building>();
  if (s.cables.length || opts.selectedId !== null || opts.optionsId !== null) {
    for (const b of s.buildings) buildingMap.set(b.id, b);
  }
  const netMap = new Map((nets?.networks ?? []).map((n) => [n.id, n]));
  const beltTime = opts.time; // belts draw no power; chevrons always flow
  if (!lod) {
    const coverage: Array<{ x: number; y: number; r: number; valid: boolean; shield?: boolean }> = [];
    const selectedBuilding = opts.selectedId !== null ? buildingMap.get(opts.selectedId) : undefined;
    if (selectedBuilding && (selectedBuilding.kind === "powerPole" || selectedBuilding.kind === "bigPowerPole")) {
      const c = buildingCenter(selectedBuilding);
      coverage.push({ x: c.x, y: c.y, r: poleRadius(selectedBuilding.kind), valid: true });
    }
    if (selectedBuilding && selectedBuilding.kind === "powerCentral") {
      const c = buildingCenter(selectedBuilding);
      coverage.push({ x: c.x, y: c.y, r: POWER_CENTRAL_SHIELD_RADIUS, valid: true, shield: true });
    }
    if (opts.ghost && (opts.ghost.kind === "powerPole" || opts.ghost.kind === "bigPowerPole")) {
      coverage.push({
        x: opts.ghost.x + 0.5,
        y: opts.ghost.y + 0.5,
        r: poleRadius(opts.ghost.kind),
        valid: opts.ghost.valid,
      });
    }
    if (opts.ghost && opts.ghost.kind === "powerCentral") {
      coverage.push({
        x: opts.ghost.x + 1,
        y: opts.ghost.y + 1,
        r: POWER_CENTRAL_SHIELD_RADIUS,
        valid: opts.ghost.valid,
        shield: true,
      });
    }
    for (const cov of coverage) {
      const p = worldToScreen(s, w, h, cov.x, cov.y);
      ctx.fillStyle = !cov.valid ? "rgba(229,72,77,0.13)" : cov.shield ? "rgba(122,214,245,0.12)" : "rgba(255,217,112,0.13)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, cov.r * cell, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = !cov.valid ? "rgba(229,72,77,0.8)" : cov.shield ? "rgba(122,214,245,0.85)" : "rgba(255,201,60,0.75)";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Layer maps: ground and raised deck (elevador de carga) share cells
  // at crossings, so every lookup is per layer.
  const beltMap = new Map<number, Belt>();
  const deckBeltMap = new Map<number, Belt>();
  for (const belt of s.belts) {
    (belt.elev === true ? deckBeltMap : beltMap).set(nkey(belt.x, belt.y), belt);
  }
  const groundPipeMap = new Map<number, (typeof s.pipes)[number]>();
  const deckPipeMap = new Map<number, (typeof s.pipes)[number]>();
  for (const pp of s.pipes) {
    (pp.elev === true ? deckPipeMap : groundPipeMap).set(nkey(pp.x, pp.y), pp);
  }
  // footprint cells for belt connections (detailed + batched zooms;
  // below item-drawing zoom the batched strokes no longer need them)
  const buildingCells = new Map<number, Building>();
  if (cell >= 9) {
    for (const b of s.buildings) {
      const size = buildingSize(b.kind);
      for (let dy = 0; dy < size; dy++)
        for (let dx = 0; dx < size; dx++) buildingCells.set(nkey(b.x + dx, b.y + dy), b);
    }
  }
  // fluid-machine footprint cells: where a pipe visually joins a machine
  const fluidBuildingCells = new Map<number, Building>();
  if (!lod) {
    for (const b of s.buildings) {
      if (!FLUID_BUILDINGS.has(b.kind)) continue;
      const size = buildingSize(b.kind);
      for (let dy = 0; dy < size; dy++)
        for (let dx = 0; dx < size; dx++) fluidBuildingCells.set(nkey(b.x + dx, b.y + dy), b);
    }
  }
  // cells an intake pipe must never enter: another fluid machine standing
  // in the lake (pump beside pump is not a junction) or a pipe crossing
  // the water — each intake dips into a free lake cell of its own
  const pipePreviewCells = new Set((opts.pipePreview ?? []).map((c) => nkey(c.x, c.y)));
  const intakeOccupied = (x: number, y: number): boolean =>
    fluidBuildingCells.has(nkey(x, y)) ||
    groundPipeMap.has(nkey(x, y)) ||
    deckPipeMap.has(nkey(x, y)) ||
    pipePreviewCells.has(nkey(x, y));

  // Batched belt strokes at wide zoom: the SAME union geometry as the
  // detailed shape (beltDrawConns) — curve cells are true arcs, arms
  // run centre-to-edge with butt caps, end of line caps inside its
  // cell — grouped per tier so thousands of belts cost a handful of
  // stroke calls. The old centre-to-centre round-cap segments bulged
  // half a cell past every end and glued parallel lanes into a blob
  // exactly in the 15–19px band a pinch-out lands in.
  const beltBatchPaths = (
    belts: Belt[],
    map: Map<number, Belt>,
    preview: boolean,
  ): BatchPath[][] => {
    const byTier: BatchPath[][] = [[], [], [], []];
    for (const belt of belts) {
      if (belt.x < x0 - 1 || belt.x > x1 + 1 || belt.y < y0 - 1 || belt.y > y1 + 1) continue;
      const [bdx, bdy] = DIR_VEC[belt.dir] ?? [1, 0];
      const frontConnected = belt.elev === true
        ? false
        : deckBeltMap.has(nkey(belt.x + bdx, belt.y + bdy));
      const { conns, curve, frontOpen } = beltDrawConns(map, belt, buildingCells, preview, frontConnected);
      const p = worldToScreen(s, w, h, belt.x + 0.5, belt.y + 0.5);
      const paths = byTier[belt.tier - 1] ?? [];
      if (curve) {
        const [enx, eny] = curve.entry;
        const [exx, exy] = curve.exit;
        paths.push({
          kind: "arc",
          cx: p.x + (enx + exx) * cell * 0.5,
          cy: p.y + (eny + exy) * cell * 0.5,
          r: cell * 0.5,
          a0: Math.atan2(-exy, -exx),
          a1: Math.atan2(-eny, -enx),
          ccw: (-exx) * (-eny) - (-exy) * (-enx) < 0,
        });
        continue;
      }
      for (const [sx, sy] of conns) {
        const reach = frontOpen && belt.elev !== true && sx === bdx && sy === bdy ? 0.42 : 0.5;
        paths.push({
          kind: "line",
          x1: p.x, y1: p.y,
          x2: p.x + sx * cell * reach, y2: p.y + sy * cell * reach,
        });
      }
    }
    return byTier;
  };
  const drawBatchedBelts = (belts: Belt[], elev: boolean) => {
    const tierColors = ["#59616c", "#f08c2e", "#2ec4d6", "#8a4fd0"];
    const byTier = beltBatchPaths(belts, elev ? deckBeltMap : beltMap, false);
    const lift = elev ? Math.max(1.5, cell * 0.14) : 0;
    // dark edge, dark body, tier stripe down the middle — the detailed
    // belt's language, instead of a solid tier-coloured slab
    const passes: Array<{ width: number; color: (tier: number) => string }> = cell < 6
      ? [{ width: 0.7, color: (tier) => tierColors[tier - 1] ?? "#59616c" }]
      : [
          { width: 0.8, color: () => (elev ? "rgba(0,0,0,0.45)" : "#20232a") },
          { width: 0.72, color: () => "#343942" },
          { width: 0.3, color: (tier) => tierColors[tier - 1] ?? "#59616c" },
        ];
    for (const pass of passes) {
      for (let tier = 1; tier <= 4; tier++) {
        const paths = byTier[tier - 1] ?? [];
        if (!paths.length) continue;
        strokeBatchPaths(ctx, paths, pass.color(tier), Math.max(1.2, cell * pass.width), lift, "butt");
      }
    }
    if (elev && cell >= 8) {
      // pale deck edge so the raised line reads above the crossing,
      // following the same arcs/arms instead of slicing across bends
      for (const paths of byTier) {
        if (paths.length) {
          strokeBatchPaths(ctx, paths, "rgba(220,232,242,0.75)", Math.max(1, cell * 0.09), lift + cell * 0.3, "butt");
        }
      }
    }
  };

  if (!beltDetail) {
    drawBatchedBelts(s.belts.filter((b) => b.elev !== true), false);
  } else {
    for (const belt of s.belts) {
      if (belt.elev === true) continue; // deck draws after buildings
      if (belt.x < x0 || belt.x > x1 || belt.y < y0 || belt.y > y1) continue;
      const p = worldToScreen(s, w, h, belt.x, belt.y);
      const [bdx, bdy] = DIR_VEC[belt.dir] ?? [1, 0];
      drawBeltShape(
        ctx, beltMap, belt, p.x, p.y, cell, beltTime, false, buildingCells,
        deckBeltMap.has(nkey(belt.x + bdx, belt.y + bdy)),
      );
    }
  }

  // ---- pipes: refined flanged tubes with a fluid sight-channel ----
  const pipeConns = (pp: (typeof s.pipes)[number]): PipeConn[] => {
    const conns: PipeConn[] = [];
    if (pp.elev === true) {
      const [dx, dy] = DIR_VEC[pp.dir ?? 0] ?? [1, 0];
      // ahead along the span (deck), entry from a deck cell pointing in,
      // and ground/building joins only on the axis (span ends)
      if (deckPipeMap.has(nkey(pp.x + dx, pp.y + dy))) conns.push({ dx, dy, kind: "deck" });
      else if (groundPipeMap.has(nkey(pp.x + dx, pp.y + dy))) conns.push({ dx, dy, kind: "ground" });
      else if (fluidBuildingCells.has(nkey(pp.x + dx, pp.y + dy))) conns.push({ dx, dy, kind: "building" });
      let entry: PipeConn | null = null;
      for (let d = 0; d < 4; d++) {
        const [vx, vy] = DIR_VEC[d] ?? [0, 0];
        const nb = deckPipeMap.get(nkey(pp.x - vx, pp.y - vy));
        if (nb && nb.dir === d) entry = { dx: -vx, dy: -vy, kind: "deck" };
      }
      if (entry) conns.push(entry);
      else if (groundPipeMap.has(nkey(pp.x - dx, pp.y - dy))) conns.push({ dx: -dx, dy: -dy, kind: "ground" });
      else if (fluidBuildingCells.has(nkey(pp.x - dx, pp.y - dy))) conns.push({ dx: -dx, dy: -dy, kind: "building" });
      return conns;
    }
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR_VEC[d] ?? [0, 0];
      if (groundPipeMap.has(nkey(pp.x + dx, pp.y + dy))) {
        // two parallel pipe runs one cell apart stay two tubes
        if (!parallelSeam((hx, hy) => groundPipeMap.has(nkey(hx, hy)), pp.x, pp.y, dx, dy)) {
          conns.push({ dx, dy, kind: "pipe" });
        }
      }
      else if (fluidBuildingCells.has(nkey(pp.x + dx, pp.y + dy))) conns.push({ dx, dy, kind: "building" });
      else {
        // a deck span ending on this ground pipe joins from above
        const deck = deckPipeMap.get(nkey(pp.x + dx, pp.y + dy));
        if (deck) {
          const [ddx, ddy] = DIR_VEC[deck.dir ?? 0] ?? [1, 0];
          if ((pp.x === deck.x + ddx && pp.y === deck.y + ddy) ||
              (pp.x === deck.x - ddx && pp.y === deck.y - ddy)) {
            conns.push({ dx, dy, kind: "deck" });
          }
        }
      }
    }
    return conns;
  };
  const pipeFlowSign = (pp: (typeof s.pipes)[number], conns: PipeConn[]): number => {
    // flow runs from fuller to emptier along a straight run; deck spans
    // flow along their direction; everything else defaults forward
    if (pp.elev === true) return 1;
    if (conns.length === 2) {
      const a = conns[0];
      const b = conns[1];
      if (a && b && a.dx === -b.dx && a.dy === -b.dy) {
        const na = groundPipeMap.get(nkey(pp.x + a.dx, pp.y + a.dy));
        const nb = groundPipeMap.get(nkey(pp.x + b.dx, pp.y + b.dy));
        if (na && nb && Math.abs(na.oil - nb.oil) > 0.4) {
          // path orientation runs west->east / north->south in the
          // dash phase; sign flips when the fuller side is downstream
          const downstream = a.dx + a.dy > 0 ? na : nb;
          const upstream = a.dx + a.dy > 0 ? nb : na;
          return downstream.oil > upstream.oil ? -1 : 1;
        }
      }
    }
    return 1;
  };
  const drawPipeLayer = (elev: boolean) => {
    for (const pp of s.pipes) {
      if ((pp.elev === true) !== elev) continue;
      if (pp.x < x0 - 1 || pp.x > x1 + 1 || pp.y < y0 - 1 || pp.y > y1 + 1) continue;
      const p = worldToScreen(s, w, h, pp.x, pp.y);
      const conns = pipeConns(pp);
      drawPipeCellShape(ctx, p.x, p.y, cell, {
        conns,
        fill: Math.max(0, Math.min(1, pp.oil / 10)),
        fluid: pp.fluid,
        preview: false,
        elev,
        dir: pp.dir ?? 0,
        time: opts.time,
        wx: pp.x,
        wy: pp.y,
        flowSign: pipeFlowSign(pp, conns),
      });
    }
  };
  const drawBatchedPipes = (elev: boolean) => {
    // wide zoom: batched arcs/segments grouped by fluid (curves stay
    // curved, straights stop at a curve neighbour's edge), dark
    // under-stroke first; deck lifted with a pale top edge
    const lift = elev ? Math.max(1.5, cell * 0.14) : 0;
    const byFluid = new Map<string, BatchEntry[]>();
    for (const pp of s.pipes) {
      if ((pp.elev === true) !== elev) continue;
      if (pp.x < x0 - 1 || pp.x > x1 + 1 || pp.y < y0 - 1 || pp.y > y1 + 1) continue;
      const color = pp.fluid === "water" ? "#2e7fd6" : pp.fluid === "oil" ? "#8a5a2e" : "#9aa4ae";
      const dirs = pipeConns(pp).map((d) => ({
        dx: d.dx, dy: d.dy,
        // arms to a machine / the other layer end at the cell edge
        target: d.kind === "building" || d.kind === "ground" ||
          (d.kind === "deck" && !elev),
      }));
      const arr = byFluid.get(color);
      const entry: BatchEntry = { x: pp.x, y: pp.y, dirs, emit: true };
      if (arr) arr.push(entry);
      else byFluid.set(color, [entry]);
    }
    // neighbour lookup must see every pipe of the layer, whatever its
    // fluid, or a curve next to another fluid would lose its joint
    const allEntries: BatchEntry[] = [];
    for (const arr of byFluid.values()) allEntries.push(...arr);
    const centerOf = (ex: number, ey: number) => worldToScreen(s, w, h, ex + 0.5, ey + 0.5);
    const groups = new Map<string, BatchPath[]>();
    for (const [color, entries] of byFluid) {
      const mine = new Set(entries.map((e) => nkey(e.x, e.y)));
      const scoped = allEntries.map((e) => ({ ...e, emit: mine.has(nkey(e.x, e.y)) }));
      groups.set(color, networkBatchPaths(scoped, cell, centerOf));
    }
    const passes = cell < 6 ? 1 : 2;
    for (let pass = 0; pass < passes; pass++) {
      const width = Math.max(1.2, cell * (passes === 1 ? 0.52 : pass === 0 ? 0.6 : 0.44));
      for (const [color, paths] of groups) {
        strokeBatchPaths(
          ctx, paths,
          passes === 2 && pass === 0 ? (elev ? "rgba(0,0,0,0.5)" : "#39434e") : color,
          width, lift,
        );
      }
    }
    if (elev && cell >= 8) {
      for (const paths of groups.values()) {
        strokeBatchPaths(ctx, paths, "rgba(220,232,242,0.8)", Math.max(1, cell * 0.09), lift + cell * 0.24);
      }
    }
  };
  if (lod) {
    drawBatchedPipes(false);
    if (opts.pipePreview?.length) {
      const previewSet = new Set(opts.pipePreview.map((c) => nkey(c.x, c.y)));
      const entries: BatchEntry[] = opts.pipePreview.map((c) => {
        const dirs: BatchEntry["dirs"] = [];
        for (let d = 0; d < 4; d++) {
          const [dx, dy] = DIR_VEC[d] ?? [0, 0];
          const seam = parallelSeam(
            (hx, hy) => previewSet.has(nkey(hx, hy)) || groundPipeMap.has(nkey(hx, hy)),
            c.x, c.y, dx, dy,
          );
          if (seam) continue;
          if (previewSet.has(nkey(c.x + dx, c.y + dy))) dirs.push({ dx, dy });
          else if (groundPipeMap.has(nkey(c.x + dx, c.y + dy))) dirs.push({ dx, dy, target: true });
          else if (fluidBuildingCells.has(nkey(c.x + dx, c.y + dy))) dirs.push({ dx, dy, target: true });
        }
        return { x: c.x, y: c.y, dirs, emit: true };
      });
      const paths = networkBatchPaths(entries, cell, (ex, ey) => worldToScreen(s, w, h, ex + 0.5, ey + 0.5));
      strokeBatchPaths(ctx, paths, "rgba(255,201,60,0.9)", Math.max(1.4, cell * 0.44));
    }
  } else {
    drawPipeLayer(false);
    if (opts.pipePreview) {
      const previewSet = new Set(opts.pipePreview.map((c) => nkey(c.x, c.y)));
      // existing neighbours redrawn seeing the traced cells, so a
      // branch preview already meets the main tube's channel cleanly
      const redrawn = new Set<number>();
      for (const c of opts.pipePreview) {
        for (let d = 0; d < 4; d++) {
          const [dx, dy] = DIR_VEC[d] ?? [0, 0];
          const nb = groundPipeMap.get(nkey(c.x + dx, c.y + dy));
          if (!nb || redrawn.has(nkey(nb.x, nb.y))) continue;
          redrawn.add(nkey(nb.x, nb.y));
          const conns = pipeConns(nb);
          if (!conns.some((q) => q.dx === -dx && q.dy === -dy)) {
            conns.push({ dx: -dx, dy: -dy, kind: "preview" });
          }
          const p = worldToScreen(s, w, h, nb.x, nb.y);
          drawPipeCellShape(ctx, p.x, p.y, cell, {
            conns,
            fill: Math.max(0, Math.min(1, nb.oil / 10)),
            fluid: nb.fluid,
            preview: false,
            elev: false,
            dir: nb.dir ?? 0,
            time: opts.time,
            wx: nb.x,
            wy: nb.y,
            flowSign: pipeFlowSign(nb, conns),
          });
        }
      }
      for (const c of opts.pipePreview) {
        const conns: PipeConn[] = [];
        for (let d = 0; d < 4; d++) {
          const [dx, dy] = DIR_VEC[d] ?? [0, 0];
          const seam = parallelSeam(
            (hx, hy) => previewSet.has(nkey(hx, hy)) || groundPipeMap.has(nkey(hx, hy)),
            c.x, c.y, dx, dy,
          );
          if (seam) continue;
          if (previewSet.has(nkey(c.x + dx, c.y + dy))) conns.push({ dx, dy, kind: "preview" });
          else if (groundPipeMap.has(nkey(c.x + dx, c.y + dy))) conns.push({ dx, dy, kind: "pipe" });
          else if (fluidBuildingCells.has(nkey(c.x + dx, c.y + dy))) conns.push({ dx, dy, kind: "building" });
        }
        const p = worldToScreen(s, w, h, c.x, c.y);
        drawPipeCellShape(ctx, p.x, p.y, cell, {
          conns, fill: 0, fluid: null, preview: true, elev: false, dir: 0,
          time: opts.time, wx: c.x, wy: c.y, flowSign: 1,
        });
      }
    }
  }

  if (opts.beltPreview && opts.beltPreview.some((b) => b.elev !== true)) {
    const groundPreview = opts.beltPreview.filter((b) => b.elev !== true);
    if (beltDetail) {
      // preview cells see each other (and the placed belts), so a
      // traced curve/junction previews with the same clean union
      // shape it will have once placed
      const previewMap = new Map(beltMap);
      for (const belt of groundPreview) previewMap.set(nkey(belt.x, belt.y), belt);
      for (const belt of groundPreview) {
        const p = worldToScreen(s, w, h, belt.x, belt.y);
        const [bdx, bdy] = DIR_VEC[belt.dir] ?? [1, 0];
        drawBeltShape(
          ctx, previewMap, belt, p.x, p.y, cell, opts.time, true, buildingCells,
          deckBeltMap.has(nkey(belt.x + bdx, belt.y + bdy)),
        );
      }
    } else {
      const previewMap = new Map(beltMap);
      for (const belt of groundPreview) previewMap.set(nkey(belt.x, belt.y), belt);
      for (const paths of beltBatchPaths(groundPreview, previewMap, true)) {
        if (paths.length) {
          strokeBatchPaths(ctx, paths, "rgba(255,201,60,0.9)", Math.max(1.6, cell * 0.62), 0, "butt");
        }
      }
    }
  }

  // belt items per layer: capped + stride-sampled at wide zoom (dots),
  // full shapes up close; positions follow belt curves; deck items ride
  // lifted with a soft shadow on the line below
  const drawBeltItems = (elev: boolean) => {
    if (cell < 9 || !s.items.length) return;
    const map = elev ? deckBeltMap : beltMap;
    const stride = Math.max(1, Math.ceil(s.items.length / MAX_ITEMS_DRAWN));
    let seen = 0;
    for (const it of s.items) {
      if ((it.elev === true) !== elev) continue;
      if (it.x < x0 - 1 || it.x > x1 + 1 || it.y < y0 - 1 || it.y > y1 + 1) continue;
      seen += 1;
      if (stride > 1 && seen % stride !== 0) continue;
      const belt = map.get(nkey(it.x, it.y));
      if (!belt) continue;
      const pos = beltItemPos(map, belt, it.t, buildingCells);
      const p = worldToScreen(s, w, h, pos.x, pos.y);
      // deck lift ramps in/out where the span meets the ground, so an
      // item climbing onto (or descending from) the elevador glides
      // instead of popping up a step at the cell boundary
      let lift = 0;
      if (elev) {
        const [bdx, bdy] = DIR_VEC[belt.dir] ?? [1, 0];
        const behind = deckBeltMap.has(nkey(it.x - bdx, it.y - bdy));
        const ahead = deckBeltMap.has(nkey(it.x + bdx, it.y + bdy));
        const rampIn = behind ? 1 : Math.min(1, it.t * 2);
        const rampOut = ahead ? 1 : Math.min(1, (1 - it.t) * 2);
        lift = cell * 0.1 * Math.min(rampIn, rampOut);
      }
      if (elev && beltDetail) {
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.beginPath();
        ctx.ellipse(p.x + cell * 0.06, p.y + cell * 0.26, cell * 0.2, cell * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (beltDetail) {
        // sized to the track (0.72 cell wide) and to the queue spacing
        // (0.45 cell), so items ride centred without overlapping
        drawItemShape(ctx, it.item, p.x, p.y - lift, cell * 0.52);
      } else {
        const d = Math.max(2, cell * 0.36);
        ctx.fillStyle = ITEM_COLOR[it.item];
        ctx.fillRect(p.x - d / 2, p.y - lift - d / 2, d, d);
      }
    }
  };
  drawBeltItems(false);

  if (lod) {
    // batched machine blocks grouped by colour: a handful of fills for
    // the whole factory instead of 3 rects + style churn per building
    const rectsByColor = new Map<string, Array<[number, number, number, number]>>();
    const addRect = (color: string, x: number, y: number, rw: number, rh: number) => {
      const arr = rectsByColor.get(color);
      if (arr) arr.push([x, y, rw, rh]);
      else rectsByColor.set(color, [[x, y, rw, rh]]);
    };
    let liftedBuilding: Building | null = null;
    for (const b of s.buildings) {
      const footprint = buildingSize(b.kind);
      if (b.x + footprint < x0 - 1 || b.x > x1 + 1 || b.y + footprint < y0 - 1 || b.y > y1 + 1) continue;
      if (b.id === opts.relocateId) { liftedBuilding = b; continue; }
      const p = worldToScreen(s, w, h, b.x, b.y);
      const st = BUILDING_STYLE[b.kind];
      const wpx = cell * footprint;
      addRect(b.kind === "banner" ? bannerColor(b.decorColor).hex : st.body, p.x + 0.5, p.y + 0.5, Math.max(1.5, wpx - 1), Math.max(1.5, wpx - 1));
      if (cell >= 6) {
        addRect(st.top, p.x + wpx * 0.22, p.y + wpx * 0.22, Math.max(1, wpx * 0.56), Math.max(1, wpx * 0.56));
      }
      const working = b.state === "trabalhando" || b.state === "minerando" || b.state.startsWith("gerando energia") || b.state === "refinando" || b.state.startsWith("bombeando");
      const reduced = b.state.includes("do tipo)");
      const stuck = opts.showBottlenecks !== false &&
        (b.state.includes("cheia") || b.state.includes("bloquead") ||
          b.state === "esperando ingredientes" || b.state === "sobrecarga: lenta");
      const dot = b.state === "sem ligação" || reduced || stuck ? "#f08c2e" : b.state.startsWith("sem ") ? "#e5484d" : working ? "#8fe388" : "rgba(255,255,255,0.55)";
      addRect(dot, p.x + wpx * 0.38, p.y + wpx * 0.38, Math.max(1.2, wpx * 0.24), Math.max(1.2, wpx * 0.24));
      if (b.kind === "dronePad") {
        // pair colour dot so A/B pads read even at whole-map zoom
        addRect(droneChannelColor(droneChannelOf(b)), p.x + wpx * 0.62, p.y + wpx * 0.08, Math.max(1.4, wpx * 0.3), Math.max(1.4, wpx * 0.3));
      }
    }
    for (const [color, rects] of rectsByColor) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [rx, ry, rw, rh] of rects) ctx.rect(rx, ry, rw, rh);
      ctx.fill();
    }
    if (opts.selectedId !== null) {
      const sel = buildingMap.get(opts.selectedId);
      if (sel) {
        const footprint = buildingSize(sel.kind);
        const p = worldToScreen(s, w, h, sel.x, sel.y);
        ctx.strokeStyle = "#ffc93c";
        ctx.lineWidth = 1.6;
        ctx.strokeRect(p.x + 0.5, p.y + 0.5, cell * footprint - 1, cell * footprint - 1);
      }
    }
    if (liftedBuilding) {
      const footprint = buildingSize(liftedBuilding.kind);
      const p = worldToScreen(s, w, h, liftedBuilding.x, liftedBuilding.y);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = BUILDING_STYLE[liftedBuilding.kind].body;
      ctx.fillRect(p.x + 0.5, p.y + 0.5, cell * footprint - 1, cell * footprint - 1);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(255,217,112,0.9)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(p.x + 1, p.y + 1, cell * footprint - 2, cell * footprint - 2);
      ctx.setLineDash([]);
    }
  } else {
    const decorKindAt = new Map<number, BuildingKind>();
    for (const b of s.buildings) {
      if (b.kind === "wall" || b.kind === "fence") decorKindAt.set(nkey(b.x, b.y), b.kind);
    }
    for (const b of s.buildings) {
      const footprint = buildingSize(b.kind);
      if (b.x + footprint < x0 - 1 || b.x > x1 + 1 || b.y + footprint < y0 - 1 || b.y > y1 + 1) continue;
      const p = worldToScreen(s, w, h, b.x, b.y);
      const lifted = b.id === opts.relocateId;
      if (lifted) ctx.globalAlpha = 0.45;
      const bp = nets?.byBuilding.get(b.id);
      const powered = bp ? bp.factor > 0 : b.burnLeft > 0;
      const decorDirs: DecorDirs | undefined = b.kind === "wall" || b.kind === "fence"
        ? [
            decorKindAt.get(nkey(b.x + 1, b.y)) === b.kind,
            decorKindAt.get(nkey(b.x, b.y + 1)) === b.kind,
            decorKindAt.get(nkey(b.x - 1, b.y)) === b.kind,
            decorKindAt.get(nkey(b.x, b.y - 1)) === b.kind,
          ]
        : undefined;
      drawBuilding(ctx, b, p.x, p.y, cell * footprint, opts.time, powered, b.id === opts.selectedId, solarFactor(s), opts.showBottlenecks !== false, intakeOccupied, decorDirs);
      if (lifted) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "rgba(255,217,112,0.9)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(p.x + 1, p.y + 1, cell * footprint - 2, cell * footprint - 2);
        ctx.setLineDash([]);
      }
    }
  }

  // ---- fluid ports: flanged stub where a pipe joins a machine/tank,
  // drawn over the building edge so the connection reads at a glance ----
  if (!lod && s.pipes.length) {
    for (const pp of s.pipes) {
      if (pp.x < x0 - 1 || pp.x > x1 + 1 || pp.y < y0 - 1 || pp.y > y1 + 1) continue;
      const conns = pipeConns(pp);
      for (const d of conns) {
        if (d.kind !== "building") continue;
        const p = worldToScreen(s, w, h, pp.x + 0.5, pp.y + 0.5);
        const lift = pp.elev === true ? cell * 0.09 : 0;
        const ex = p.x + d.dx * cell * 0.5;
        const ey = p.y - lift + d.dy * cell * 0.5;
        // stub reaching into the machine wall, same width as the tube,
        // fluid-coloured when full; the one flange lives here
        const style = pp.fluid ? FLUID_STYLE[pp.fluid] : undefined;
        ctx.strokeStyle = "#323b45";
        ctx.lineWidth = cell * 0.42;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + d.dx * cell * 0.22, ey + d.dy * cell * 0.22);
        ctx.stroke();
        ctx.strokeStyle = style && pp.oil > 0.05 ? style.core : "#26313c";
        ctx.lineWidth = cell * 0.2;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + d.dx * cell * 0.22, ey + d.dy * cell * 0.22);
        ctx.stroke();
        drawFlange(ctx, ex + d.dx * cell * 0.08, ey + d.dy * cell * 0.08, d.dx, d.dy, cell, false, true);
      }
    }
  }

  // ---- raised deck (elevador de carga): belts + pipes over the ground
  // line, pillars and shadow first, ramps where the span lands ----
  const deckBelts = s.belts.filter((b) => b.elev === true);
  const deckPreviewBelts = (opts.beltPreview ?? []).filter((b) => b.elev === true);
  if (lod) {
    if (deckBelts.length) drawBatchedBelts(deckBelts, true);
    drawBatchedPipes(true);
    if (deckPreviewBelts.length) {
      const previewMap = new Map(deckBeltMap);
      for (const belt of deckPreviewBelts) previewMap.set(nkey(belt.x, belt.y), belt);
      for (const paths of beltBatchPaths(deckPreviewBelts, previewMap, true)) {
        if (paths.length) {
          strokeBatchPaths(
            ctx, paths, "rgba(255,201,60,0.9)",
            Math.max(1.6, cell * 0.62), Math.max(1.5, cell * 0.14), "butt",
          );
        }
      }
    }
    if (opts.pipeBridgePreview) {
      ctx.strokeStyle = "rgba(255,201,60,0.9)";
      ctx.lineWidth = Math.max(1.6, cell * 0.5);
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const c of opts.pipeBridgePreview) {
        const [ddx, ddy] = DIR_VEC[c.dir] ?? [1, 0];
        const p = worldToScreen(s, w, h, c.x + 0.5, c.y + 0.5);
        ctx.moveTo(p.x - ddx * cell * 0.5, p.y - ddy * cell * 0.5 - cell * 0.14);
        ctx.lineTo(p.x + ddx * cell * 0.5, p.y + ddy * cell * 0.5 - cell * 0.14);
      }
      ctx.stroke();
    }
  } else {
    // supports under every deck cell (belt + pipe), then the decks
    for (const belt of deckBelts) {
      if (belt.x < x0 - 1 || belt.x > x1 + 1 || belt.y < y0 - 1 || belt.y > y1 + 1) continue;
      const p = worldToScreen(s, w, h, belt.x, belt.y);
      drawDeckSupports(ctx, p.x, p.y, cell, belt.dir, false);
    }
    for (const pp of s.pipes) {
      if (pp.elev !== true) continue;
      if (pp.x < x0 - 1 || pp.x > x1 + 1 || pp.y < y0 - 1 || pp.y > y1 + 1) continue;
      const p = worldToScreen(s, w, h, pp.x, pp.y);
      drawDeckSupports(ctx, p.x, p.y, cell, pp.dir ?? 0, false);
    }
    for (const belt of deckBelts) {
      if (belt.x < x0 - 1 || belt.x > x1 + 1 || belt.y < y0 - 1 || belt.y > y1 + 1) continue;
      const p = worldToScreen(s, w, h, belt.x, belt.y);
      const cxp = p.x + cell / 2;
      const cyp = p.y + cell / 2;
      // ramps: entry side (no deck belt feeding in) and exit side
      // (front neighbour is not deck) slope down to the ground line
      let hasDeckInput = false;
      for (let d = 0; d < 4; d++) {
        const [vx, vy] = DIR_VEC[d] ?? [0, 0];
        const nb = deckBeltMap.get(nkey(belt.x - vx, belt.y - vy));
        if (nb && nb.dir === d) hasDeckInput = true;
      }
      const [bdx, bdy] = DIR_VEC[belt.dir] ?? [1, 0];
      if (!hasDeckInput) drawDeckRamp(ctx, cxp, cyp, -bdx, -bdy, cell, false);
      if (!deckBeltMap.has(nkey(belt.x + bdx, belt.y + bdy))) {
        drawDeckRamp(ctx, cxp, cyp, bdx, bdy, cell, false);
      }
      // lifted belt shape with pale side rails
      ctx.save();
      ctx.translate(0, -cell * 0.1);
      drawBeltShape(ctx, deckBeltMap, belt, p.x, p.y, cell, beltTime, false, buildingCells);
      ctx.restore();
      // pale deck edge rails only on straight spans: on a deck curve
      // a straight rail would slice across the bend, and at a junction
      // the rail breaks where a branch opens on that side
      const px = -bdy;
      const py = bdx;
      const deckConns = beltDrawConns(deckBeltMap, belt, buildingCells, false);
      if (deckConns.curve) continue;
      ctx.strokeStyle = "rgba(220,232,242,0.85)";
      ctx.lineWidth = Math.max(1.4, cell * 0.045);
      ctx.lineCap = "round";
      for (const side of [-1, 1]) {
        if (deckConns.conns.some(([sx, sy]) => sx === px * side && sy === py * side)) continue;
        ctx.beginPath();
        ctx.moveTo(cxp - bdx * cell * 0.5 + px * side * cell * 0.42, cyp - cell * 0.1 - bdy * cell * 0.5 + py * side * cell * 0.42);
        ctx.lineTo(cxp + bdx * cell * 0.5 + px * side * cell * 0.42, cyp - cell * 0.1 + bdy * cell * 0.5 + py * side * cell * 0.42);
        ctx.stroke();
      }
    }
    drawPipeLayer(true);
    // deck previews (belt bridge trace + pipe bridge trace)
    for (const belt of deckPreviewBelts) {
      const p = worldToScreen(s, w, h, belt.x, belt.y);
      drawDeckSupports(ctx, p.x, p.y, cell, belt.dir, true);
      ctx.save();
      ctx.translate(0, -cell * 0.1);
      const previewMap = new Map(deckPreviewBelts.map((b) => [nkey(b.x, b.y), b]));
      drawBeltShape(ctx, previewMap, belt, p.x, p.y, cell, opts.time, true, buildingCells);
      ctx.restore();
    }
    if (opts.pipeBridgePreview) {
      const previewSet = new Set(opts.pipeBridgePreview.map((c) => nkey(c.x, c.y)));
      for (const c of opts.pipeBridgePreview) {
        const p = worldToScreen(s, w, h, c.x, c.y);
        drawDeckSupports(ctx, p.x, p.y, cell, c.dir, true);
        const [ddx, ddy] = DIR_VEC[c.dir] ?? [1, 0];
        const conns: PipeConn[] = [];
        if (previewSet.has(nkey(c.x + ddx, c.y + ddy))) conns.push({ dx: ddx, dy: ddy, kind: "preview" });
        else if (groundPipeMap.has(nkey(c.x + ddx, c.y + ddy))) conns.push({ dx: ddx, dy: ddy, kind: "ground" });
        else if (fluidBuildingCells.has(nkey(c.x + ddx, c.y + ddy))) conns.push({ dx: ddx, dy: ddy, kind: "building" });
        else conns.push({ dx: ddx, dy: ddy, kind: "preview" });
        if (previewSet.has(nkey(c.x - ddx, c.y - ddy))) conns.push({ dx: -ddx, dy: -ddy, kind: "preview" });
        else if (groundPipeMap.has(nkey(c.x - ddx, c.y - ddy))) conns.push({ dx: -ddx, dy: -ddy, kind: "ground" });
        else if (fluidBuildingCells.has(nkey(c.x - ddx, c.y - ddy))) conns.push({ dx: -ddx, dy: -ddy, kind: "building" });
        else conns.push({ dx: -ddx, dy: -ddy, kind: "preview" });
        drawPipeCellShape(ctx, p.x, p.y, cell, {
          conns, fill: 0, fluid: null, preview: true, elev: true, dir: c.dir,
          time: opts.time, wx: c.x, wy: c.y, flowSign: 1,
        });
      }
    }
  }
  drawBeltItems(true);

  // power cables: thin sagging lines overhead; faint gold when the network
  // is generating, hairline at wide zoom so the factory stays readable
  {
    const anchorOf = (b: Building) => {
      const c = buildingCenter(b);
      const lift = b.kind === "powerPole" || b.kind === "bigPowerPole" ? 0.3 : 0.12;
      return worldToScreen(s, w, h, c.x, c.y - lift);
    };
    const drawCableLine = (
      ax: number, ay: number, bx: number, by: number,
      style: string, width: number, dashed = false,
    ) => {
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2 + Math.min(cell * 0.55, Math.hypot(bx - ax, by - ay) * 0.07);
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      if (dashed) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(mx, my, bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    // batched: one path for all cables, one for the gold "generating"
    // overlay, lifted cables dashed separately (rare)
    const cablePath = (onlyGenerating: boolean, liftedOnly: boolean) => {
      ctx.beginPath();
      for (const cable of s.cables) {
        const a = buildingMap.get(cable.a);
        const b = buildingMap.get(cable.b);
        if (!a || !b) continue;
        if (Math.max(a.x, b.x) < x0 - 16 || Math.min(a.x, b.x) > x1 + 16 ||
            Math.max(a.y, b.y) < y0 - 16 || Math.min(a.y, b.y) > y1 + 16) continue;
        const liftedCable = a.id === opts.relocateId || b.id === opts.relocateId;
        if (liftedOnly !== liftedCable) continue;
        if (onlyGenerating) {
          const netId = nets?.byBuilding.get(a.id)?.networkId;
          const net = netId !== null && netId !== undefined ? netMap.get(netId) : undefined;
          if (!net || net.capacity <= 0) continue;
        }
        const pa = anchorOf(a);
        const pb = anchorOf(b);
        const mx = (pa.x + pb.x) / 2;
        const my = (pa.y + pb.y) / 2 + Math.min(cell * 0.55, Math.hypot(pb.x - pa.x, pb.y - pa.y) * 0.07);
        ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      }
      ctx.stroke();
    };
    ctx.lineCap = "round";
    if (lod) {
      ctx.strokeStyle = "rgba(40,32,24,0.55)";
      ctx.lineWidth = 1;
      cablePath(false, false);
      ctx.strokeStyle = "rgba(40,32,24,0.25)";
      cablePath(false, true);
    } else {
      ctx.strokeStyle = "rgba(30,24,18,0.9)";
      ctx.lineWidth = Math.max(1.6, cell * 0.055);
      cablePath(false, false);
      ctx.strokeStyle = "rgba(255,201,60,0.35)";
      ctx.lineWidth = Math.max(1, cell * 0.03);
      cablePath(true, false);
      ctx.strokeStyle = "rgba(30,24,18,0.3)";
      ctx.lineWidth = Math.max(1.6, cell * 0.055);
      ctx.setLineDash([6, 5]);
      cablePath(false, true);
      ctx.setLineDash([]);
    }
    void drawCableLine;
    if (opts.highlightNodes && !lod) {
      for (const b of s.buildings) {
        if (!isPowerNode(b.kind)) continue;
        if (b.x < x0 - 1 || b.x > x1 + 1 || b.y < y0 - 1 || b.y > y1 + 1) continue;
        const c = buildingCenter(b);
        const p = worldToScreen(s, w, h, c.x, c.y);
        ctx.strokeStyle = "rgba(255,217,112,0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, cell * 0.52, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (opts.cablePreview && !lod) {
      const cp = opts.cablePreview;
      const from = worldToScreen(s, w, h, cp.fromX, cp.fromY);
      const to = worldToScreen(s, w, h, cp.toX, cp.toY);
      ctx.strokeStyle = "rgba(255,217,112,0.35)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(from.x, from.y, cp.span * cell, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawCableLine(
        from.x, from.y, to.x, to.y,
        cp.valid ? "rgba(80,220,90,0.95)" : "rgba(229,72,77,0.95)",
        Math.max(2, cell * 0.07), true,
      );
    }
  }

  // cargo drones in flight (shadow below, bobbing body, spinning rotors)
  for (const drone of s.drones) {
    if (drone.x < x0 - 2 || drone.x > x1 + 2 || drone.y < y0 - 2 || drone.y > y1 + 2) continue;
    const p = worldToScreen(s, w, h, drone.x, drone.y);
    if (lod) {
      ctx.fillStyle = droneChannelColor(drone.channel ?? "A");
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      continue;
    }
    const bob = Math.sin(opts.time * 5 + drone.id) * cell * 0.05;
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.ellipse(p.x + cell * 0.18, p.y + cell * 0.42, cell * 0.3, cell * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    const dy = p.y - cell * 0.35 + bob;
    ctx.strokeStyle = "#2e3238";
    ctx.lineWidth = Math.max(2, cell * 0.06);
    for (const [ox, oy] of [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.18], [0.3, 0.18]] as const) {
      ctx.beginPath();
      ctx.moveTo(p.x, dy);
      ctx.lineTo(p.x + ox * cell, dy + oy * cell);
      ctx.stroke();
      const a = opts.time * 40 + drone.id;
      ctx.strokeStyle = "rgba(220,230,240,0.85)";
      ctx.lineWidth = Math.max(1.5, cell * 0.04);
      ctx.beginPath();
      ctx.moveTo(p.x + ox * cell - Math.cos(a) * cell * 0.16, dy + oy * cell - Math.sin(a) * cell * 0.05);
      ctx.lineTo(p.x + ox * cell + Math.cos(a) * cell * 0.16, dy + oy * cell + Math.sin(a) * cell * 0.05);
      ctx.stroke();
      ctx.strokeStyle = "#2e3238";
      ctx.lineWidth = Math.max(2, cell * 0.06);
    }
    ctx.fillStyle = droneChannelColor(drone.channel ?? "A");
    ctx.fillRect(p.x - cell * 0.2, dy - cell * 0.13, cell * 0.4, cell * 0.26);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(p.x - cell * 0.2, dy - cell * 0.13, cell * 0.4, cell * 0.26);
    if (drone.item && drone.count > 0) {
      drawItemShape(ctx, drone.item, p.x, dy + cell * 0.34, cell * 0.42);
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(9, cell * 0.2)}px Verdana, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`×${drone.count}`, p.x + cell * 0.34, dy + cell * 0.34);
    }
  }

  // helper robots: little voxel body, one wheel, blinking eye, cargo on top
  for (const robot of s.robots) {
    if (robot.x < x0 - 2 || robot.x > x1 + 2 || robot.y < y0 - 2 || robot.y > y1 + 2) continue;
    const p = worldToScreen(s, w, h, robot.x, robot.y);
    if (lod) {
      ctx.fillStyle = "#ffd970";
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      continue;
    }
    const robotOn = s.robotEnabled && robot.enabled !== false;
    const bob = robot.path.length
      ? Math.abs(Math.sin(opts.time * 9 + robot.id)) * cell * 0.045
      : robotOn
        ? Math.sin(opts.time * 2.4 + robot.id) * cell * 0.02
        : 0; // parked and switched off: perfectly still
    const by = p.y - bob;
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + cell * 0.34, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    // wheel
    ctx.fillStyle = "#2e3238";
    ctx.beginPath();
    ctx.arc(p.x, by + cell * 0.26, cell * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c7d0d9";
    ctx.lineWidth = Math.max(1.5, cell * 0.04);
    const wa = opts.time * 7 + robot.id;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(wa) * cell * 0.11, by + cell * 0.26 - Math.sin(wa) * cell * 0.11);
    ctx.lineTo(p.x + Math.cos(wa) * cell * 0.11, by + cell * 0.26 + Math.sin(wa) * cell * 0.11);
    ctx.stroke();
    // body
    ctx.fillStyle = "#e8b13c";
    ctx.fillRect(p.x - cell * 0.26, by - cell * 0.24, cell * 0.52, cell * 0.42);
    ctx.fillStyle = "#f5cd6b";
    ctx.fillRect(p.x - cell * 0.26, by - cell * 0.24, cell * 0.52, cell * 0.14);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = Math.max(1.5, cell * 0.04);
    ctx.strokeRect(p.x - cell * 0.26, by - cell * 0.24, cell * 0.52, cell * 0.42);
    // antenna + ball
    ctx.strokeStyle = "#2e3238";
    ctx.lineWidth = Math.max(1.5, cell * 0.04);
    ctx.beginPath();
    ctx.moveTo(p.x, by - cell * 0.24);
    ctx.lineTo(p.x, by - cell * 0.44);
    ctx.stroke();
    ctx.fillStyle = robotOn ? "#8fe388" : "#8a8a94";
    ctx.beginPath();
    ctx.arc(p.x, by - cell * 0.48, cell * 0.07, 0, Math.PI * 2);
    ctx.fill();
    // eye (blinks; looks toward travel)
    const next = robot.path[0];
    const look = next ? Math.sign(next.x + 0.5 - robot.x) * cell * 0.05 : 0;
    const blink = (opts.time + robot.id * 0.7) % 3.2 < 0.12;
    ctx.fillStyle = "#22262c";
    ctx.beginPath();
    ctx.arc(p.x + look, by - cell * 0.05, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    if (!blink) {
      ctx.fillStyle = "#bfe3ff";
      ctx.beginPath();
      ctx.arc(p.x + look, by - cell * 0.05, cell * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(p.x + look - cell * 0.025, by - cell * 0.08, cell * 0.028, 0, Math.PI * 2);
      ctx.fill();
    }
    // cargo
    if (robot.carryItem && robot.carryCount > 0) {
      drawItemShape(ctx, robot.carryItem, p.x, by - cell * 0.62, cell * 0.44);
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(9, cell * 0.2)}px Verdana, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`×${robot.carryCount}`, p.x + cell * 0.34, by - cell * 0.62);
    }
  }


  // barcos de carga: casco de madeira, vela branca, esteira de espuma
  for (const boat of s.boats) {
    if (boat.x < x0 - 3 || boat.x > x1 + 3 || boat.y < y0 - 3 || boat.y > y1 + 3) continue;
    const p = worldToScreen(s, w, h, boat.x, boat.y);
    if (lod) {
      ctx.fillStyle = "#f5f0e6";
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      continue;
    }
    const u = cell;
    const bob = Math.sin(opts.time * 1.9 + boat.id * 2.1) * u * 0.03;
    if (boat.speed > 0) {
      // foam wake trailing behind
      for (let i = 0; i < 3; i++) {
        const ph = (opts.time * 1.4 + i / 3 + boat.id * 0.29) % 1;
        const bx = p.x - Math.cos(boat.angle) * u * (0.5 + ph * 1.1);
        const by = p.y - Math.sin(boat.angle) * u * (0.5 + ph * 1.1);
        ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - ph)})`;
        ctx.lineWidth = Math.max(1.6, u * 0.05);
        ctx.beginPath();
        ctx.ellipse(bx, by, u * (0.16 + ph * 0.3), u * (0.07 + ph * 0.13), boat.angle, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(boat.angle);
    // hull shadow on the water
    ctx.fillStyle = "rgba(10,50,80,0.35)";
    ctx.beginPath();
    ctx.ellipse(u * 0.04, u * 0.16, u * 0.62, u * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // hull: pointed bow, rounded stern, red stripe
    ctx.fillStyle = "#8a5a30";
    ctx.beginPath();
    ctx.moveTo(u * 0.62, 0);
    ctx.quadraticCurveTo(u * 0.34, -u * 0.3, -u * 0.34, -u * 0.28);
    ctx.quadraticCurveTo(-u * 0.58, -u * 0.24, -u * 0.58, 0);
    ctx.quadraticCurveTo(-u * 0.58, u * 0.24, -u * 0.34, u * 0.28);
    ctx.quadraticCurveTo(u * 0.34, u * 0.3, u * 0.62, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#5d3d1e";
    ctx.lineWidth = Math.max(1.6, u * 0.045);
    ctx.stroke();
    ctx.fillStyle = "#e5484d";
    ctx.beginPath();
    ctx.moveTo(u * 0.56, 0);
    ctx.quadraticCurveTo(u * 0.3, -u * 0.24, -u * 0.32, -u * 0.22);
    ctx.lineTo(-u * 0.32, -u * 0.13);
    ctx.quadraticCurveTo(u * 0.28, -u * 0.14, u * 0.48, 0);
    ctx.quadraticCurveTo(u * 0.28, u * 0.14, -u * 0.32, u * 0.13);
    ctx.lineTo(-u * 0.32, u * 0.22);
    ctx.quadraticCurveTo(u * 0.3, u * 0.24, u * 0.56, 0);
    ctx.closePath();
    ctx.fill();
    // deck planks
    ctx.fillStyle = "#c49a5e";
    ctx.beginPath();
    ctx.ellipse(-u * 0.05, 0, u * 0.42, u * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(110,74,34,0.7)";
    ctx.lineWidth = Math.max(1.2, u * 0.035);
    for (const oy of [-0.09, 0, 0.09]) {
      ctx.beginPath();
      ctx.moveTo(-u * 0.44, oy * u);
      ctx.lineTo(u * 0.34, oy * u);
      ctx.stroke();
    }
    // mast + sail (bellying with the wind)
    ctx.strokeStyle = "#6e4a22";
    ctx.lineWidth = Math.max(2, u * 0.06);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(u * 0.08, 0);
    ctx.lineTo(u * 0.08, -u * 0.52);
    ctx.stroke();
    const belly = u * (0.16 + 0.05 * Math.sin(opts.time * 2.2 + boat.id));
    ctx.fillStyle = "#f8f3e8";
    ctx.beginPath();
    ctx.moveTo(u * 0.1, -u * 0.5);
    ctx.quadraticCurveTo(u * 0.1 - belly, -u * 0.26, u * 0.1, -u * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(160,140,110,0.8)";
    ctx.lineWidth = Math.max(1.2, u * 0.035);
    ctx.stroke();
    ctx.fillStyle = "#e5484d";
    ctx.beginPath();
    ctx.moveTo(u * 0.08, -u * 0.52);
    ctx.lineTo(u * 0.34, -u * 0.46);
    ctx.lineTo(u * 0.08, -u * 0.4);
    ctx.closePath();
    ctx.fill();
    // crates at the stern
    ctx.fillStyle = "#9a6a35";
    ctx.fillRect(-u * 0.52, -u * 0.16, u * 0.24, u * 0.32);
    ctx.strokeStyle = "#6e4a22";
    ctx.strokeRect(-u * 0.52, -u * 0.16, u * 0.24, u * 0.32);
    ctx.restore();
    if (boat.cargoItem && boat.cargoCount > 0) {
      drawItemShape(ctx, boat.cargoItem, p.x - Math.cos(boat.angle) * u * 0.4, p.y - Math.sin(boat.angle) * u * 0.4 - u * 0.34 + bob, u * 0.46);
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(9, u * 0.22)}px Verdana, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`×${boat.cargoCount}`, p.x - Math.cos(boat.angle) * u * 0.4, p.y - Math.sin(boat.angle) * u * 0.4 - u * 0.72 + bob);
    }
  }

  // clarão do raio cósmico (Lua): violeta quando frita, azul quando o
  // escudo da Central bloqueia
  if (s.cosmicFlash && s.playSeconds < s.cosmicFlash.until) {
    const f = s.cosmicFlash;
    const left = Math.max(0, f.until - s.playSeconds);
    const alpha = Math.min(1, left / 0.7);
    const p = worldToScreen(s, w, h, f.x, f.y);
    const color = f.blocked ? "122,214,245" : "190,140,255";
    const halo = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, cell * 2.4);
    halo.addColorStop(0, `rgba(${color},${0.55 * alpha})`);
    halo.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(p.x - cell * 2.4, p.y - cell * 2.4, cell * 4.8, cell * 4.8);
    ctx.strokeStyle = `rgba(${color},${0.9 * alpha})`;
    ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.lineCap = "round";
    // bolt from the sky
    ctx.beginPath();
    ctx.moveTo(p.x + cell * 0.5, p.y - cell * 2.6);
    ctx.lineTo(p.x + cell * 0.12, p.y - cell * 1.5);
    ctx.lineTo(p.x + cell * 0.34, p.y - cell * 1.45);
    ctx.lineTo(p.x, p.y - cell * 0.3);
    ctx.stroke();
    if (f.blocked) {
      ctx.strokeStyle = `rgba(122,214,245,${0.8 * alpha})`;
      ctx.lineWidth = Math.max(2.2, cell * 0.08);
      ctx.beginPath();
      ctx.arc(p.x, p.y, cell * 0.85, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
  }

  // cargo trains: voxel locomotive + wagon following the drawn arc
  // around bends (visual pose only), cargo on top, steam puffs
  for (const train of s.trains) {
    if (train.x < x0 - 3 || train.x > x1 + 3 || train.y < y0 - 3 || train.y > y1 + 3) continue;
    let trail = trainTrails.get(train);
    if (!trail) {
      trail = { arcCell: null, arcEntry: null, points: [], heading: null };
      trainTrails.set(train, trail);
    }
    const loco = trainVisualPose(s.rails, train, trail);
    const heading: [number, number] = [Math.cos(loco.angle), Math.sin(loco.angle)];
    if (
      trail.heading && train.speed > 0 &&
      heading[0] * trail.heading[0] + heading[1] * trail.heading[1] < -0.5
    ) {
      trail.points = []; // shuttle reversal: wagon trails the new heading
    }
    trail.heading = heading;
    const lastPt = trail.points[trail.points.length - 1];
    if (!lastPt || Math.hypot(loco.x - lastPt.x, loco.y - lastPt.y) > 0.03) {
      trail.points.push(loco);
      // keep only the last couple of cells of trail
      let total = 0;
      for (let i = trail.points.length - 1; i > 0; i--) {
        const a = trail.points[i];
        const b = trail.points[i - 1];
        if (!a || !b) break;
        total += Math.hypot(a.x - b.x, a.y - b.y);
        if (total > 2.2) {
          trail.points.splice(0, i - 1);
          break;
        }
      }
    }
    const wagon = wagonPose(trail, loco, 0.74);
    const p = worldToScreen(s, w, h, loco.x, loco.y);
    if (lod) {
      ctx.fillStyle = "#e5484d";
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      continue;
    }
    const wp = worldToScreen(s, w, h, wagon.x, wagon.y);
    const u = cell;
    // coupling between wagon front and locomotive back
    ctx.strokeStyle = "rgba(20,22,26,0.8)";
    ctx.lineWidth = Math.max(1.6, u * 0.05);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(wp.x + Math.cos(wagon.angle) * u * 0.31, wp.y + Math.sin(wagon.angle) * u * 0.31);
    ctx.lineTo(p.x - Math.cos(loco.angle) * u * 0.34, p.y - Math.sin(loco.angle) * u * 0.34);
    ctx.stroke();
    // wagon, on its own heading around the bend
    ctx.save();
    ctx.translate(wp.x, wp.y);
    ctx.rotate(wagon.angle);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.ellipse(0, u * 0.3, u * 0.42, u * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7a4a2b";
    ctx.fillRect(-u * 0.31, -u * 0.26, u * 0.62, u * 0.52);
    ctx.fillStyle = "#96653b";
    ctx.fillRect(-u * 0.31, -u * 0.26, u * 0.62, u * 0.16);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = Math.max(1.4, u * 0.04);
    ctx.strokeRect(-u * 0.31, -u * 0.26, u * 0.62, u * 0.52);
    ctx.fillStyle = "#22262c";
    for (const wx of [-0.16, 0.16]) {
      for (const wy of [-0.17, 0.17]) {
        ctx.beginPath();
        ctx.arc(wx * u, wy * u, u * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    // locomotive boiler + cab + chimney
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(loco.angle);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.ellipse(u * 0.1, u * 0.3, u * 0.55, u * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // body sits inside the track bed, wheels on the steel (±0.17)
    ctx.fillStyle = "#3a3f47";
    ctx.fillRect(-u * 0.34, -u * 0.26, u * 0.78, u * 0.52);
    ctx.fillStyle = "#565d68";
    ctx.fillRect(-u * 0.34, -u * 0.26, u * 0.78, u * 0.16);
    ctx.fillStyle = "#b55255";
    ctx.fillRect(u * 0.3, -u * 0.28, u * 0.3, u * 0.56);
    ctx.fillStyle = "#8e3a3e";
    ctx.fillRect(u * 0.3, -u * 0.28, u * 0.3, u * 0.18);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = Math.max(1.4, u * 0.04);
    ctx.strokeRect(-u * 0.34, -u * 0.26, u * 0.94, u * 0.52);
    ctx.fillStyle = "#22262c";
    ctx.beginPath();
    ctx.arc(u * 0.08, 0, u * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd94a";
    ctx.beginPath();
    ctx.arc(u * 0.52, 0, u * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#22262c";
    for (const wx of [-0.15, 0.2, 0.45]) {
      for (const wy of [-0.17, 0.17]) {
        ctx.beginPath();
        ctx.arc(wx * u, wy * u, u * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    if (train.speed > 0) {
      // steam puffs drifting back from the chimney
      for (let i = 0; i < 3; i++) {
        const ph = (opts.time * 1.6 + i / 3 + train.id * 0.37) % 1;
        const bx = p.x + Math.cos(loco.angle) * cell * 0.1 - Math.cos(loco.angle) * ph * cell * 0.9;
        const by = p.y + Math.sin(loco.angle) * cell * 0.1 - Math.sin(loco.angle) * ph * cell * 0.9 - ph * cell * 0.35;
        ctx.fillStyle = `rgba(235,240,245,${0.4 * (1 - ph)})`;
        ctx.beginPath();
        ctx.arc(bx, by, cell * (0.1 + ph * 0.22), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (train.cargoItem && train.cargoCount > 0) {
      drawItemShape(ctx, train.cargoItem, wp.x, wp.y - cell * 0.1, cell * 0.5);
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(9, cell * 0.22)}px Verdana, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`×${train.cargoCount}`, wp.x, wp.y - cell * 0.48);
    }
  }

  // day/night veil + lights. Cavernas: a permanent gentle dark veil
  // (the sun never reaches here), then lava/crystal/mushroom halos and
  // machine lights glow through it — dark, but always legible.
  const darkness = caveTheme ? 0.42 : darknessAt(s.dayTime);
  if (darkness > 0.01) {
    ctx.fillStyle = caveTheme ? "rgba(10,12,28,0.30)" : `rgba(16,24,64,${darkness})`;
    ctx.fillRect(0, 0, w, h);
    if (caveTheme && !lod && cell >= 13) {
      let halos = 0;
      for (let gy = y0; gy <= y1 && halos < 42; gy++) {
        for (let gx = x0; gx <= x1 && halos < 42; gx++) {
          const t = terrainAt(gx, gy);
          const decor = t === "caveFloor" ? caveDecorAt(gx, gy) : null;
          if (t !== "lava" && t !== "caveCrystal" && decor !== "mushroom") continue;
          // one halo per feature patch, not per cell: skip when the
          // left/top neighbour is the same feature
          if (t !== "caveFloor" && (terrainAt(gx - 1, gy) === t || terrainAt(gx, gy - 1) === t)) continue;
          halos += 1;
          const p = worldToScreen(s, w, h, gx + 0.5, gy + 0.5);
          const radius = cell * (t === "lava" ? 2.1 : t === "caveCrystal" ? 1.8 : 1.1);
          const flick = 0.85 + Math.sin(opts.time * 3 + gx * 1.7 + gy * 2.3) * 0.15;
          const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, radius);
          if (t === "lava") {
            grad.addColorStop(0, `rgba(255,140,50,${0.34 * flick})`);
            grad.addColorStop(1, "rgba(255,110,40,0)");
          } else if (t === "caveCrystal") {
            grad.addColorStop(0, `rgba(74,232,216,${0.26 * flick})`);
            grad.addColorStop(1, "rgba(74,232,216,0)");
          } else {
            grad.addColorStop(0, `rgba(90,240,220,${0.2 * flick})`);
            grad.addColorStop(1, "rgba(90,240,220,0)");
          }
          ctx.fillStyle = grad;
          ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
        }
      }
    }
    if (!lod) drawNightLights(ctx, s, w, h, darkness, opts.time);
  }


  // gentle weather particles (screen space, capped count, atmosphere only)
  if (!caveTheme && s.weatherOn && s.weather.kind !== "clear" && !lod) {
    const intensity = Math.max(0, Math.min(1, s.weather.intensity));
    if (s.weather.kind === "rain") {
      const drops = Math.min(90, Math.floor(((w * h) / 9000) * intensity));
      ctx.strokeStyle = "rgba(174,205,235,0.5)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < drops; i++) {
        const seed = hash(i * 7 + 1, 13);
        const speed = 620 + seed * 260;
        const x = ((seed * (w + 120) + opts.time * 90) % (w + 120)) - 60;
        const y = ((seed * 977 + opts.time * speed) % (h + 40)) - 20;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 13);
      }
      ctx.stroke();
      ctx.fillStyle = "rgba(90,120,160,0.10)";
      ctx.fillRect(0, 0, w, h);
    } else {
      // breeze: soft streaks and drifting specks, swaying with time
      const streaks = Math.min(36, Math.floor(((w * h) / 26000) * intensity) + 8);
      ctx.strokeStyle = "rgba(230,238,245,0.35)";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < streaks; i++) {
        const seed = hash(i * 11 + 3, 29);
        const speed = 130 + seed * 150;
        const x = ((seed * (w + 220) + opts.time * speed) % (w + 220)) - 110;
        const y = seed * h + Math.sin(opts.time * 1.7 + i * 1.3) * 9;
        const len = 26 + seed * 42;
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len / 2, y - 5, x + len, y);
      }
      ctx.stroke();
    }
  }

  if (opts.selection) {
    const sel = opts.selection;
    const minX = Math.min(sel.x0, sel.x1);
    const minY = Math.min(sel.y0, sel.y1);
    const maxX = Math.max(sel.x0, sel.x1);
    const maxY = Math.max(sel.y0, sel.y1);
    const p = worldToScreen(s, w, h, minX, minY);
    ctx.fillStyle = "rgba(255,201,60,0.22)";
    ctx.fillRect(p.x, p.y, (maxX - minX + 1) * cell, (maxY - minY + 1) * cell);
    ctx.strokeStyle = "#ffc93c";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(p.x, p.y, (maxX - minX + 1) * cell, (maxY - minY + 1) * cell);
    ctx.setLineDash([]);
  }

  if (opts.blueprintPreview) {
    const bp = opts.blueprintPreview;
    const p = worldToScreen(s, w, h, bp.x, bp.y);
    ctx.fillStyle = bp.valid ? "rgba(80,220,90,0.16)" : "rgba(229,72,77,0.2)";
    ctx.fillRect(p.x, p.y, bp.w * cell, bp.h * cell);
    ctx.strokeStyle = bp.valid ? "#50dc5a" : "#e5484d";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(p.x, p.y, bp.w * cell, bp.h * cell);
    if (bp.locked) {
      ctx.strokeStyle = "#ffc93c";
      ctx.lineWidth = 3;
      const m = Math.max(3, cell * 0.14);
      ctx.strokeRect(p.x - m, p.y - m, bp.w * cell + m * 2, bp.h * cell + m * 2);
    }
    ctx.globalAlpha = 0.8;
    if (bp.floors?.length && !lod) {
      const bpFloorKind = new Map<string, FloorKind>();
      for (const f of bp.floors) bpFloorKind.set(`${f.dx},${f.dy}`, isFloorKind(f.kind) ? f.kind : "concrete");
      for (const f of bp.floors) {
        const kind = bpFloorKind.get(`${f.dx},${f.dy}`) ?? "concrete";
        const bpPos = worldToScreen(s, w, h, bp.x + f.dx, bp.y + f.dy);
        drawFloorTile(ctx, bpPos.x, bpPos.y, cell, kind, bp.x + f.dx, bp.y + f.dy, {
          n: bpFloorKind.get(`${f.dx},${f.dy - 1}`) === kind,
          s: bpFloorKind.get(`${f.dx},${f.dy + 1}`) === kind,
          w: bpFloorKind.get(`${f.dx - 1},${f.dy}`) === kind,
          e: bpFloorKind.get(`${f.dx + 1},${f.dy}`) === kind,
        });
      }
    }
    const bpBeltMap = new Map<number, Belt>();
    const bpDeckMap = new Map<number, Belt>();
    for (const belt of bp.belts) {
      const placedBelt: Belt = {
        x: bp.x + belt.dx, y: bp.y + belt.dy, dir: belt.dir, tier: belt.tier,
        elev: belt.elev === true ? true : undefined,
      };
      (belt.elev === true ? bpDeckMap : bpBeltMap).set(nkey(placedBelt.x, placedBelt.y), placedBelt);
    }
    // blueprint buildings feed/cap its belts exactly like placed ones,
    // so a belt ending at the blueprint's chest meets it instead of
    // capping short, and a one-block belt bends off its machine
    const bpBuildingCells = new Map(buildingCells);
    for (const b of bp.buildings) {
      const size = buildingSize(b.kind);
      const fake: Building = {
        id: -1, kind: b.kind, x: bp.x + b.dx, y: bp.y + b.dy, dir: b.dir, resource: null,
        input: {}, output: {}, storage: {}, fuel: 0, burnLeft: 0, progress: 0,
        crafting: null, recipe: null, splitIndex: 0, state: "parada", level: 1, oil: 0, fluid: null, charge: 0,
        decorText: b.decorText, decorColor: b.decorColor,
      };
      for (let dy = 0; dy < size; dy++)
        for (let dx = 0; dx < size; dx++) bpBuildingCells.set(nkey(fake.x + dx, fake.y + dy), fake);
    }
    for (const belt of bp.belts) {
      const bpPos = worldToScreen(s, w, h, bp.x + belt.dx, bp.y + belt.dy);
      const placedBelt: Belt = {
        x: bp.x + belt.dx, y: bp.y + belt.dy, dir: belt.dir, tier: belt.tier,
        elev: belt.elev === true ? true : undefined,
      };
      const [bdx, bdy] = DIR_VEC[belt.dir] ?? [1, 0];
      if (belt.elev === true) {
        drawDeckSupports(ctx, bpPos.x, bpPos.y, cell, belt.dir, true);
        ctx.save();
        ctx.translate(0, -cell * 0.1);
        drawBeltShape(ctx, bpDeckMap, placedBelt, bpPos.x, bpPos.y, cell, opts.time, true, bpBuildingCells);
        ctx.restore();
      } else {
        drawBeltShape(
          ctx, bpBeltMap, placedBelt, bpPos.x, bpPos.y, cell, opts.time, true, bpBuildingCells,
          bpDeckMap.has(nkey(placedBelt.x + bdx, placedBelt.y + bdy)),
        );
      }
    }
    if (bp.pipes?.length) {
      const bpPipeSet = new Set(bp.pipes.filter((pp) => pp.elev !== true).map((pp) => nkey(bp.x + pp.dx, bp.y + pp.dy)));
      const bpDeckPipeSet = new Set(bp.pipes.filter((pp) => pp.elev === true).map((pp) => nkey(bp.x + pp.dx, bp.y + pp.dy)));
      for (const pp of bp.pipes) {
        const wx = bp.x + pp.dx;
        const wy = bp.y + pp.dy;
        const bpPos = worldToScreen(s, w, h, wx, wy);
        const conns: PipeConn[] = [];
        if (pp.elev === true) {
          drawDeckSupports(ctx, bpPos.x, bpPos.y, cell, pp.dir ?? 0, true);
          const [ddx, ddy] = DIR_VEC[pp.dir ?? 0] ?? [1, 0];
          conns.push({ dx: ddx, dy: ddy, kind: bpDeckPipeSet.has(nkey(wx + ddx, wy + ddy)) ? "preview" : "ground" });
          conns.push({ dx: -ddx, dy: -ddy, kind: bpDeckPipeSet.has(nkey(wx - ddx, wy - ddy)) ? "preview" : "ground" });
        } else {
          for (let d = 0; d < 4; d++) {
            const [dx, dy] = DIR_VEC[d] ?? [0, 0];
            if (parallelSeam((hx, hy) => bpPipeSet.has(nkey(hx, hy)), wx, wy, dx, dy)) continue;
            if (bpPipeSet.has(nkey(wx + dx, wy + dy))) conns.push({ dx, dy, kind: "preview" });
          }
        }
        drawPipeCellShape(ctx, bpPos.x, bpPos.y, cell, {
          conns, fill: 0, fluid: null, preview: true, elev: pp.elev === true,
          dir: pp.dir ?? 0, time: opts.time, wx, wy, flowSign: 1,
        });
      }
    }
    if (bp.rails?.length) {
      drawRails(bp.rails.map((r) => ({ x: bp.x + r.dx, y: bp.y + r.dy })), true);
    }
    // blueprint intakes respect both the placed world and the blueprint's
    // own pumps/pipes, so a pasted pair never previews joined together
    const bpOccupiedCells = new Set<number>();
    for (const b of bp.buildings) {
      const size = buildingSize(b.kind);
      for (let dy = 0; dy < size; dy++)
        for (let dx = 0; dx < size; dx++) bpOccupiedCells.add(nkey(bp.x + b.dx + dx, bp.y + b.dy + dy));
    }
    for (const pp of bp.pipes ?? []) bpOccupiedCells.add(nkey(bp.x + pp.dx, bp.y + pp.dy));
    const bpIntakeOccupied = (x: number, y: number): boolean =>
      intakeOccupied(x, y) || bpOccupiedCells.has(nkey(x, y));
    for (const b of bp.buildings) {
      const bpPos = worldToScreen(s, w, h, bp.x + b.dx, bp.y + b.dy);
      drawBuilding(
        ctx,
        {
          id: -1, kind: b.kind, x: bp.x + b.dx, y: bp.y + b.dy, dir: b.dir, resource: null,
          input: {}, output: {}, storage: {}, fuel: 0, burnLeft: 0, progress: 0,
          crafting: null, recipe: null, splitIndex: 0, state: "parada", level: 1, oil: 0, fluid: null, charge: 0,
          decorText: b.decorText, decorColor: b.decorColor,
        },
        bpPos.x, bpPos.y, cell * buildingSize(b.kind), opts.time, false, false, 0.7, true, bpIntakeOccupied,
        b.kind === "wall" || b.kind === "fence"
          ? [
              bp.buildings.some((o) => o.kind === b.kind && o.dx === b.dx + 1 && o.dy === b.dy) ||
                s.buildings.some((o) => o.kind === b.kind && o.x === bp.x + b.dx + 1 && o.y === bp.y + b.dy),
              bp.buildings.some((o) => o.kind === b.kind && o.dx === b.dx && o.dy === b.dy + 1) ||
                s.buildings.some((o) => o.kind === b.kind && o.x === bp.x + b.dx && o.y === bp.y + b.dy + 1),
              bp.buildings.some((o) => o.kind === b.kind && o.dx === b.dx - 1 && o.dy === b.dy) ||
                s.buildings.some((o) => o.kind === b.kind && o.x === bp.x + b.dx - 1 && o.y === bp.y + b.dy),
              bp.buildings.some((o) => o.kind === b.kind && o.dx === b.dx && o.dy === b.dy - 1) ||
                s.buildings.some((o) => o.kind === b.kind && o.x === bp.x + b.dx && o.y === bp.y + b.dy - 1),
            ]
          : undefined,
      );
    }
    for (const cable of bp.cables ?? []) {
      const pa = worldToScreen(s, w, h, bp.x + cable.ax + 0.5, bp.y + cable.ay + 0.2);
      const pb = worldToScreen(s, w, h, bp.x + cable.bx + 0.5, bp.y + cable.by + 0.2);
      ctx.strokeStyle = "rgba(30,24,18,0.85)";
      ctx.lineWidth = Math.max(1.6, cell * 0.055);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + cell * 0.3, pb.x, pb.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  for (const f of opts.flashes) {
    const age = opts.time - f.at;
    if (age < 0 || age > 0.6) continue;
    const p = worldToScreen(s, w, h, f.x, f.y);
    const k = 1 - age / 0.6;
    ctx.fillStyle = `rgba(255,201,60,${(0.35 * k).toFixed(3)})`;
    ctx.fillRect(p.x, p.y, cell, cell);
    ctx.strokeStyle = `rgba(255,217,112,${(0.9 * k).toFixed(3)})`;
    ctx.lineWidth = 2.5;
    const inset = 1 + (1 - k) * cell * 0.18;
    ctx.strokeRect(p.x + inset, p.y + inset, cell - inset * 2, cell - inset * 2);
  }

  if (opts.ghost) {
    const g = opts.ghost;
    const p = worldToScreen(s, w, h, g.x, g.y);
    const ghostSize = g.kind !== "belt" && g.kind !== "belt2" && g.kind !== "belt3" && g.kind !== "belt4" && g.kind !== "beltBridge" && g.kind !== "pipe" && g.kind !== "pipeBridge" && g.kind !== "rail" && g.kind !== "floor" && g.kind !== "floorMetal" && g.kind !== "floorWood" && g.kind !== "floorCaveStone" && g.kind !== "floorCrystal" && g.kind !== "floorMoon" && g.kind !== "floorDeck" && g.kind !== "floorRemove" && g.kind !== "demolish" && g.kind !== "cable" && g.kind !== "terrainBrush"
      ? buildingSize(g.kind)
      : 1;
    ctx.fillStyle = g.valid ? "rgba(80,220,90,0.35)" : "rgba(229,72,77,0.45)";
    ctx.fillRect(p.x, p.y, cell * ghostSize, cell * ghostSize);
    ctx.strokeStyle = g.valid ? "#50dc5a" : "#e5484d";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(p.x + 1, p.y + 1, cell * ghostSize - 2, cell * ghostSize - 2);
    if (g.locked) {
      // chosen area awaiting ✓: unmistakable gold frame around the exact
      // cells the building will occupy
      ctx.strokeStyle = "#ffc93c";
      ctx.lineWidth = 3;
      const m = Math.max(3, cell * 0.14);
      ctx.strokeRect(p.x - m, p.y - m, cell * ghostSize + m * 2, cell * ghostSize + m * 2);
      ctx.fillStyle = "#ffc93c";
      const dot = Math.max(3, cell * 0.16);
      for (const [cx, cy] of [[p.x - m, p.y - m], [p.x + cell * ghostSize + m, p.y - m], [p.x - m, p.y + cell * ghostSize + m], [p.x + cell * ghostSize + m, p.y + cell * ghostSize + m]] as const) {
        ctx.beginPath();
        ctx.arc(cx, cy, dot / 2 + 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (!lod && (g.kind === "floor" || g.kind === "floorMetal" || g.kind === "floorWood" || g.kind === "floorCaveStone" || g.kind === "floorCrystal" || g.kind === "floorMoon" || g.kind === "floorDeck")) {
      ctx.globalAlpha = 0.85;
      drawFloorTile(ctx, p.x, p.y, cell, FLOOR_TOOL_KIND[g.kind] ?? "concrete", g.x, g.y);
      ctx.globalAlpha = 1;
    }
    if (!lod && (g.kind === "pipe" || g.kind === "pipeBridge")) {
      const [gdx, gdy] = DIR_VEC[g.dir] ?? [1, 0];
      if (g.kind === "pipeBridge") drawDeckSupports(ctx, p.x, p.y, cell, g.dir, true);
      drawPipeCellShape(ctx, p.x, p.y, cell, {
        conns: [
          { dx: gdx, dy: gdy, kind: "preview" },
          { dx: -gdx, dy: -gdy, kind: "preview" },
        ],
        fill: 0, fluid: null, preview: true, elev: g.kind === "pipeBridge",
        dir: g.dir, time: opts.time, wx: g.x, wy: g.y, flowSign: 1,
      });
    }
    if (!lod && g.kind === "beltBridge") {
      drawDeckSupports(ctx, p.x, p.y, cell, g.dir, true);
      ctx.save();
      ctx.translate(0, -cell * 0.1);
      drawBeltShape(
        ctx,
        new Map([[nkey(g.x, g.y), { x: g.x, y: g.y, dir: g.dir, tier: 1, elev: true }]]),
        { x: g.x, y: g.y, dir: g.dir, tier: 1, elev: true },
        p.x, p.y, cell, opts.time, true,
      );
      ctx.restore();
    }
    if (ghostSize >= 1 && g.kind !== "belt" && g.kind !== "belt2" && g.kind !== "belt3" && g.kind !== "belt4" && g.kind !== "beltBridge" && g.kind !== "pipe" && g.kind !== "pipeBridge" && g.kind !== "rail" && g.kind !== "floor" && g.kind !== "floorMetal" && g.kind !== "floorWood" && g.kind !== "floorCaveStone" && g.kind !== "floorCrystal" && g.kind !== "floorMoon" && g.kind !== "floorDeck" && g.kind !== "floorRemove" && g.kind !== "demolish" && g.kind !== "cable" && g.kind !== "terrainBrush" && !lod) {
      ctx.globalAlpha = 0.75;
      drawBuilding(
        ctx,
        {
          id: -1, kind: g.kind, x: g.x, y: g.y, dir: g.dir, resource: null,
          input: {}, output: {}, storage: {}, fuel: 0, burnLeft: 0, progress: 0,
          crafting: null, recipe: null, splitIndex: 0, state: "parada", level: 1, oil: 0, fluid: null, charge: 0,
          decorText: g.decorText, decorColor: g.decorColor,
        },
        p.x, p.y, cell * ghostSize, opts.time, false, false, 0.7, true, intakeOccupied,
        g.kind === "wall" || g.kind === "fence"
          ? [
              s.buildings.some((o) => o.kind === g.kind && o.x === g.x + 1 && o.y === g.y),
              s.buildings.some((o) => o.kind === g.kind && o.x === g.x && o.y === g.y + 1),
              s.buildings.some((o) => o.kind === g.kind && o.x === g.x - 1 && o.y === g.y),
              s.buildings.some((o) => o.kind === g.kind && o.x === g.x && o.y === g.y - 1),
            ]
          : undefined,
      );
      ctx.globalAlpha = 1;
    }
  }

  if (opts.demolishPreview) {
    for (const c of opts.demolishPreview.protectedCells) {
      const p = worldToScreen(s, w, h, c.x, c.y);
      ctx.fillStyle = "rgba(245,165,74,0.38)";
      ctx.fillRect(p.x, p.y, cell, cell);
      ctx.strokeStyle = "#f5a54a";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(p.x + 1, p.y + 1, cell - 2, cell - 2);
      ctx.setLineDash([]);
    }
    for (const c of opts.demolishPreview.cells) {
      const p = worldToScreen(s, w, h, c.x, c.y);
      ctx.fillStyle = "rgba(229,72,77,0.42)";
      ctx.fillRect(p.x, p.y, cell, cell);
      ctx.strokeStyle = "#ff6b6f";
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x + 1, p.y + 1, cell - 2, cell - 2);
      if (cell >= 16) {
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = Math.max(1.6, cell * 0.07);
        ctx.beginPath();
        const m = cell * 0.3;
        ctx.moveTo(p.x + m, p.y + m);
        ctx.lineTo(p.x + cell - m, p.y + cell - m);
        ctx.moveTo(p.x + cell - m, p.y + m);
        ctx.lineTo(p.x + m, p.y + cell - m);
        ctx.stroke();
      }
    }
  }

  if (opts.ghost?.label && cell >= 13) {
    const g = opts.ghost;
    const label = g.label ?? "";
    const size = g.kind !== "belt" && g.kind !== "belt2" && g.kind !== "belt3" && g.kind !== "belt4" && g.kind !== "beltBridge" &&
      g.kind !== "pipe" && g.kind !== "pipeBridge" && g.kind !== "rail" && g.kind !== "floor" && g.kind !== "floorMetal" && g.kind !== "floorWood" && g.kind !== "floorCaveStone" && g.kind !== "floorCrystal" && g.kind !== "floorMoon" && g.kind !== "floorDeck" && g.kind !== "floorRemove" && g.kind !== "demolish" && g.kind !== "cable" && g.kind !== "terrainBrush"
      ? buildingSize(g.kind)
      : 1;
    const p = worldToScreen(s, w, h, g.x + size / 2, g.y);
    ctx.font = "bold 11px Verdana, sans-serif";
    const tw = ctx.measureText(label).width;
    const bw = tw + 12;
    const bh = 18;
    const bx = Math.min(Math.max(2, p.x - bw / 2), Math.max(2, w - bw - 2));
    const by = Math.max(2, p.y - bh - 5);
    ctx.fillStyle = g.valid ? "rgba(24,38,24,0.92)" : "rgba(52,24,26,0.92)";
    ctx.strokeStyle = g.valid ? "#50dc5a" : "#e5484d";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
  }

  if (opts.optionsId !== null && !lod) {
    const b = buildingMap.get(opts.optionsId);
    if (b) {
      const size = buildingSize(b.kind);
      const p = worldToScreen(s, w, h, b.x, b.y);
      ctx.strokeStyle = "#ffc93c";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(p.x + 1, p.y + 1, cell * size - 2, cell * size - 2);
      // gold output arrow from the centre, past the edge: current direction
      const c = buildingCenter(b);
      const [dx, dy] = DIR_VEC[b.dir] ?? [1, 0];
      const from = worldToScreen(s, w, h, c.x, c.y);
      const to = worldToScreen(s, w, h, c.x + dx * (size / 2 + 0.55), c.y + dy * (size / 2 + 0.55));
      ctx.strokeStyle = "#ffc93c";
      ctx.fillStyle = "#ffc93c";
      ctx.lineWidth = Math.max(2.5, cell * 0.09);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      const px = -dy;
      const py = dx;
      const head = Math.max(6, cell * 0.22);
      ctx.beginPath();
      ctx.moveTo(to.x + dx * head * 0.6, to.y + dy * head * 0.6);
      ctx.lineTo(to.x - dx * head * 0.4 + px * head * 0.55, to.y - dy * head * 0.4 + py * head * 0.55);
      ctx.lineTo(to.x - dx * head * 0.4 - px * head * 0.55, to.y - dy * head * 0.4 - py * head * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (opts.cursor) {
    const p = worldToScreen(s, w, h, opts.cursor.x, opts.cursor.y);
    const pulse = 0.75 + Math.sin(opts.time * 5) * 0.25;
    ctx.strokeStyle = `rgba(255,217,112,${pulse.toFixed(3)})`;
    ctx.lineWidth = Math.max(2, Math.min(3.5, cell * 0.09));
    const arm = Math.max(5, cell * 0.32);
    const inset = Math.max(1, cell * 0.04);
    ctx.beginPath();
    // four corner brackets: reads as a build cursor at any zoom
    ctx.moveTo(p.x + inset, p.y + inset + arm);
    ctx.lineTo(p.x + inset, p.y + inset);
    ctx.lineTo(p.x + inset + arm, p.y + inset);
    ctx.moveTo(p.x + cell - inset - arm, p.y + inset);
    ctx.lineTo(p.x + cell - inset, p.y + inset);
    ctx.lineTo(p.x + cell - inset, p.y + inset + arm);
    ctx.moveTo(p.x + cell - inset, p.y + cell - inset - arm);
    ctx.lineTo(p.x + cell - inset, p.y + cell - inset);
    ctx.lineTo(p.x + cell - inset - arm, p.y + cell - inset);
    ctx.moveTo(p.x + inset + arm, p.y + cell - inset);
    ctx.lineTo(p.x + inset, p.y + cell - inset);
    ctx.lineTo(p.x + inset, p.y + cell - inset - arm);
    ctx.stroke();
  }
}
