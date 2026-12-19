// Real-time simulation tick: generators, machines, splitter/merger, belts.
// Per-tick lookup maps keep hundreds of belts/items cheap on a phone.

import {
SOLAR_ARRAY_PEAK_MW,
BOAT_CAPACITY,
PORT_CAPACITY,
WIND_PEAK_MW,
TIDE_PEAK_MW,
BIG_TANK_CAPACITY,
ROBOT_HOME,
SILO_CAPACITY,
STATION_CAPACITY,
TRAIN_CAPACITY,
ACCELERATOR_RECIPES,
ADVANCED_RECIPES,
ARC_FURNACE_RECIPES,
ASSEMBLER_RECIPES,
CONSTRUCTOR_RECIPES,
CRUSHER_RECIPES,
DIR_VEC,
FURNACE_RECIPES,
PIPE_CAPACITY,
REFINERY_RECIPES,
TANK_CAPACITY,
VOID_BURN_SECONDS,
accepts,
buildingById,
buildingCells,
buildingCenter,
computePowerNetworks,
countDelivery,
droneChannelOf,
extractorSpeed,
deliver,
firstItem,
fluidGeneratorAtSource,
extractorAtSource,
fluidSourcePurity,
generatorYieldMap,
hasSwitch,
getIceWorld,
getWorldSeed,
makeRobot,
minerIntervalFor,
moduleSpeedFactor,
returnToCentral,
nodePurity,
robotLimit,
setActiveWorld,
getWorldType,
getCustomTerrainVersion,
worldWidthFor,
worldHeightFor,
spawnFor,
isOceanAt,
canGenerateTideAt,
tideFactor,
windFactor,
solarPeakMw,
cosmicRayStrike,
buildingHeat,
recipesForWorld,
solarFactor,
takeFromCentralNetwork,
yieldPercentText,
chargeStorageUnits,
dischargeStorageUnits,
storageCapacity,
terrainAt,
totalOf,
type Belt,
type Building,
type BuildingKind,
type Dir,
type GameState,
type GeneratorYield,
type ItemId,
type Recipe,
type Robot,
type Train,
} from "./game";

export interface SimEvents {
  onProduce: (item: ItemId) => void;
  onStore: (item: ItemId) => void;
  onDelivery?: () => void;
  onRobotDeliver?: () => void;
  /** train leaving a station (whistle, volume by camera distance) */
  onTrainDepart?: (x: number, y: number) => void;
  /** cosmic ray on the Moon (blocked by the Central's shield or not) */
  onCosmicRay?: (x: number, y: number, blocked: boolean) => void;
  /** boat leaving a port (horn, volume by camera distance) */
  onBoatDepart?: (x: number, y: number) => void;
}

// miner seconds-per-item come from minerIntervalFor (game.ts): common
// ores 2s, higher-level nodes progressively slower
const BURN_TIME = 8;
/** Belt throughput in items/s, by tier. Saturated items ride with an
 *  effective ~0.56-cell spacing (entry busy until t>=0.55, spawned at
 *  t=0.05, 0.45 in-cell gap), so cell speed = rate x ~0.56 gives a
 *  saturated throughput of 1 / 2.5 / 5 / 10 items/s (verified
 *  headless with a warmed-up saturated line). */
export const BELT_RATE: Record<1 | 2 | 3 | 4, number> = { 1: 1, 2: 2.5, 3: 5, 4: 10 };
export const BELT_SPEED: Record<1 | 2 | 3 | 4, number> = { 1: 0.56, 2: 1.4, 3: 2.8, 4: 6 }; // cells/s
/** Buildings farther than this from the camera simulate in 0.5s batches. */
export const NEAR_RADIUS = 42;
const DAY_LENGTH = 240; // seconds per full day/night cycle

/** Numeric cell key (offset so neighbour cells at -1/160 never collide
 *  with a real cell). The sim rebuilds its lookup maps every tick;
 *  numeric keys avoid thousands of "x,y" string allocations per frame
 *  in a big factory, which was a real source of stutter at wide zoom. */
const nkey = (x: number, y: number) => (y + 2) * 164 + (x + 2);
const nkeyX = (k: number) => (k % 164) - 2;
const nkeyY = (k: number) => Math.floor(k / 164) - 2;

interface Index {
  buildings: Map<number, Building>;
  /** ground belts / pipes by cell */
  belts: Map<number, Belt>;
  pipes: Map<number, import("./game").Pipe>;
  /** raised-deck belts / pipes (elevador de carga) by cell: a cell can
   *  hold one ground piece AND one deck piece — that is the crossing,
   *  and the two layers never exchange items or fluid sideways */
  elevBelts: Map<number, Belt>;
  elevPipes: Map<number, import("./game").Pipe>;
  /** cells whose belt entry slot is occupied (item with t < 0.55), per layer */
  busyEntry: Set<number>;
  busyElevEntry: Set<number>;
}

function buildIndex(s: GameState): Index {
  const buildings = new Map<number, Building>();
  for (const b of s.buildings) {
    for (const cell of buildingCells(b)) buildings.set(nkey(cell.x, cell.y), b);
  }
  const belts = new Map<number, Belt>();
  const elevBelts = new Map<number, Belt>();
  for (const b of s.belts) (b.elev === true ? elevBelts : belts).set(nkey(b.x, b.y), b);
  const pipes = new Map<number, import("./game").Pipe>();
  const elevPipes = new Map<number, import("./game").Pipe>();
  for (const pp of s.pipes) (pp.elev === true ? elevPipes : pipes).set(nkey(pp.x, pp.y), pp);
  const busyEntry = new Set<number>();
  const busyElevEntry = new Set<number>();
  for (const i of s.items) {
    if (i.t < 0.55) (i.elev === true ? busyElevEntry : busyEntry).add(nkey(i.x, i.y));
  }
  return { buildings, belts, pipes, elevBelts, elevPipes, busyEntry, busyElevEntry };
}

function countProduce(s: GameState, ev: SimEvents, item: ItemId, n = 1) {
  s.produced[item] = (s.produced[item] ?? 0) + n;
  for (let i = 0; i < n; i++) ev.onProduce(item);
}

/** Push one item into a neighbouring cell (building or belt). True if moved. */
function pushTo(
  s: GameState,
  ev: SimEvents,
  idx: Index,
  item: ItemId,
  tx: number,
  ty: number,
  travelDir: Dir,
): boolean {
  const target = idx.buildings.get(nkey(tx, ty));
  if (target) {
    if (target.kind === "delivery") {
      if (item !== s.delivery.item) return false;
      const done = countDelivery(s, item);
      ev.onStore(item);
      if (done) ev.onDelivery?.();
      return true;
    }
    if (!accepts(target, item, travelDir)) return false;
    deliver(target, item);
    if (target.kind === "chest" || target.kind === "storageTerminal" || target.kind === "silo") {
      s.storedTotal += 1;
      ev.onStore(item);
    }
    return true;
  }
  // ground belt first; a deck-only cell is the foot of an elevador de
  // carga — the item climbs onto the raised belt straight from the machine
  if (idx.belts.has(nkey(tx, ty)) && !idx.busyEntry.has(nkey(tx, ty))) {
    s.items.push({ id: s.nextId++, item, x: tx, y: ty, t: 0.05 });
    idx.busyEntry.add(nkey(tx, ty));
    return true;
  }
  if (!idx.belts.has(nkey(tx, ty)) && idx.elevBelts.has(nkey(tx, ty)) && !idx.busyElevEntry.has(nkey(tx, ty))) {
    s.items.push({ id: s.nextId++, item, x: tx, y: ty, t: 0.05, elev: true });
    idx.busyElevEntry.add(nkey(tx, ty));
    return true;
  }
  return false;
}

/** Try to push one item out of a machine's output buffer (front exit). */
function tryPush(s: GameState, ev: SimEvents, idx: Index, b: Building): void {
  const item = firstItem(b.output);
  if (!item) return;
  const [dx, dy] = DIR_VEC[b.dir] ?? [1, 0];
  if (pushTo(s, ev, idx, item, b.x + dx, b.y + dy, b.dir)) {
    b.output[item] = (b.output[item] ?? 0) - 1;
  }
}

/** "gerando energia", with the reduced yield spelled out from the 4th
 *  generator of a type on: "gerando energia · 50% (4º do tipo)". */
function generatingState(y: GeneratorYield | undefined): string {
  return y && y.multiplier < 1
    ? `gerando energia · ${yieldPercentText(y.multiplier)} (${y.rank}º do tipo)`
    : "gerando energia";
}

/** Cavernas heat speed factor for a production machine (1 in classic). */
function heatSpeed(s: GameState, b: Building): number {
  return s.worldType === "cave" ? buildingHeat(s, b).factor : 1;
}

function tickGenerator(b: Building, dt: number, y?: GeneratorYield): void {
  let burnTime = b.kind === "voidGenerator" ? VOID_BURN_SECONDS : b.kind === "fusionReactor" ? 45 : b.kind === "fuelGenerator" ? 20 : BURN_TIME;
  // Diminishing returns: a reduced generator burns proportionally
  // slower (burnLeft is full-yield seconds; it drains at the yield
  // rate), so fuel is never wasted — energy per fuel is unchanged.
  const mult = y?.multiplier ?? 1;
  if (b.burnLeft > 0) {
    b.burnLeft = Math.max(0, b.burnLeft - dt * mult);
    b.state = generatingState(y);
  }
  if (b.burnLeft <= 0) {
    if (b.fuel > 0) {
      b.fuel -= 1;
      // gelo na fusão: 1 gelo por cristal estica a queima 45s -> 60s
      if (b.kind === "fusionReactor" && (b.input.ice ?? 0) > 0) {
        b.input.ice = (b.input.ice ?? 0) - 1;
        burnTime = 60;
      }
      b.burnLeft = burnTime;
      b.state = generatingState(y);
    } else {
      b.state = b.kind === "voidGenerator" ? "sem antimatéria" : b.kind === "fusionReactor" ? "sem cristal de energia" : b.kind === "fuelGenerator" ? "sem combustível" : "sem carvão";
    }
  }
}

function tickMiner(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number, factor: number, noPower = "sem energia"): void {
  tryPush(s, ev, idx, b);
  if (!b.resource) {
    b.state = "fora de um nó";
    return;
  }
  if (factor <= 0) {
    b.state = noPower;
    return;
  }
  if (totalOf(b.output) >= 5) {
    b.state = "saída cheia";
    return;
  }
  b.state = factor < 1 ? "sobrecarga: lenta" : "minerando";
  const interval = minerIntervalFor(b.resource);
  b.progress += dt * factor * heatSpeed(s, b) * nodePurity(b.x, b.y) * extractorSpeed(b.level) * moduleSpeedFactor(b);
  if (b.progress >= interval) {
    b.progress -= interval;
    b.output[b.resource] = (b.output[b.resource] ?? 0) + 1;
    countProduce(s, ev, b.resource);
    tryPush(s, ev, idx, b);
  }
}

function pickRecipe(b: Building, recipes: Recipe[]): Recipe | null {
  if (b.recipe) {
    // A selected recipe only starts with its REAL ingredients in the
    // buffer. (The old fallback returned the recipe anyway, so a
    // machine whose supply was cut kept producing, consuming its
    // ingredients into negative counts until the buffer total hit
    // zero — items from nothing.) No ingredients = wait, produce
    // nothing; the cycle already paid for still finishes.
    const variants = recipes.filter((r) => r.out === b.recipe);
    return variants.find((r) =>
      Object.entries(r.inputs).every(([k, v]) => (b.input[k as ItemId] ?? 0) >= (v ?? 0)),
    ) ?? null;
  }
  // automatic: first recipe whose inputs are all present
  for (const r of recipes) {
    const ok = Object.entries(r.inputs).every(([k, v]) => (b.input[k as ItemId] ?? 0) >= (v ?? 0));
    if (ok) return r;
  }
  return null;
}

function tickCrafter(
  s: GameState,
  ev: SimEvents,
  idx: Index,
  b: Building,
  dt: number,
  factor: number,
  recipes: Recipe[],
  noPower = "sem energia",
): void {
  tryPush(s, ev, idx, b);
  if (!b.crafting) {
    if (totalOf(b.input) === 0) {
      b.state = "sem entrada";
      return;
    }
    const recipe = pickRecipe(b, recipes);
    if (!recipe) {
      b.state = b.recipe ? "esperando ingredientes" : "sem receita";
      return;
    }
    if (totalOf(b.output) >= 20) {
      b.state = "saída cheia";
      return;
    }
    if (factor <= 0) {
      b.state = noPower;
      return;
    }
    // accelerator exception: below 100% supply it does not even start
    // (ingredients stay in the buffer, nothing is consumed or lost)
    if (b.kind === "particleAccelerator" && factor < 1) {
      b.state = "aguardando 100% de energia";
      return;
    }
    // conservation guard: never consume ingredients that are not
    // really there (a legacy save may carry negative counts from
    // the old selected-recipe bug — those wait like empty)
    if (Object.entries(recipe.inputs).some(([k, v]) => (b.input[k as ItemId] ?? 0) < (v ?? 0))) {
      b.state = "esperando ingredientes";
      return;
    }
    for (const [k, v] of Object.entries(recipe.inputs)) {
      b.input[k as ItemId] = (b.input[k as ItemId] ?? 0) - (v ?? 0);
    }
    b.crafting = recipe.out;
    b.craftingRecipeId = recipe.id ?? recipe.out;
    b.progress = 0;
  }
  if (factor <= 0) {
    b.state = noPower;
    return;
  }
  if (b.kind === "particleAccelerator" && factor < 1) {
    // brownout pauses the collision: progress and ingredients preserved
    b.state = "aguardando 100% de energia";
    return;
  }
  const recipe = recipes.find((r) => (r.id ?? r.out) === b.craftingRecipeId)
    ?? recipes.find((r) => r.out === b.crafting);
  if (!recipe) {
    b.crafting = null;
    b.craftingRecipeId = null;
    b.progress = 0;
    return;
  }
  b.state = factor < 1 ? "sobrecarga: lenta" : "trabalhando";
  b.progress += dt * factor * heatSpeed(s, b) * (b.level === 2 ? 2 : 1) * moduleSpeedFactor(b);
  if (b.progress >= recipe.time) {
    b.output[recipe.out] = (b.output[recipe.out] ?? 0) + recipe.n;
    countProduce(s, ev, recipe.out, recipe.n);
    b.crafting = null;
    b.craftingRecipeId = null;
    b.progress = 0;
    tryPush(s, ev, idx, b);
  }
}

/** Splitter: 1 input (behind) → front/left/right, strict round-robin. */
function tickSplitter(s: GameState, ev: SimEvents, idx: Index, b: Building, factor: number, noPower = "sem energia"): void {
  const item = firstItem(b.input);
  if (!item) {
    b.state = "aguardando itens";
    return;
  }
  if (factor <= 0) {
    b.state = noPower;
    return;
  }
  const exits: Dir[] = [b.dir, ((b.dir + 3) % 4) as Dir, ((b.dir + 1) % 4) as Dir];
  // try exits in round-robin order; blocked exits are skipped, item is kept
  for (let k = 0; k < exits.length; k++) {
    const exitIdx = (b.splitIndex + k) % exits.length;
    const dir = exits[exitIdx] ?? b.dir;
    const [dx, dy] = DIR_VEC[dir] ?? [1, 0];
    if (pushTo(s, ev, idx, item, b.x + dx, b.y + dy, dir)) {
      b.input[item] = (b.input[item] ?? 0) - 1;
      b.splitIndex = (exitIdx + 1) % exits.length;
      b.state = "repartindo";
      return;
    }
  }
  b.state = "saídas bloqueadas";
}

/** Merger: up to 3 inputs → 1 front output. */
function tickMerger(s: GameState, ev: SimEvents, idx: Index, b: Building, factor: number, noPower = "sem energia"): void {
  const item = firstItem(b.input);
  if (!item) {
    b.state = "aguardando itens";
    return;
  }
  if (factor <= 0) {
    b.state = noPower;
    return;
  }
  const [dx, dy] = DIR_VEC[b.dir] ?? [1, 0];
  if (pushTo(s, ev, idx, item, b.x + dx, b.y + dy, b.dir)) {
    b.input[item] = (b.input[item] ?? 0) - 1;
    b.state = "juntando";
  } else {
    b.state = "saída bloqueada";
  }
}

// ---------- oil: extractor -> pipes/tank -> refinery (conserved floats) ----------

type Fluid = "oil" | "water";
function adjacentPipes(_s: GameState, idx: Index, b: Building, fluid: Fluid) {
  const out: Array<{ oil: number; fluid: Fluid | null }> = [];
  const seen = new Set<number>();
  const own = new Set(buildingCells(b).map((c) => nkey(c.x, c.y)));
  for (const cell of buildingCells(b)) {
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR_VEC[d] ?? [0, 0];
      const nx = cell.x + dx;
      const ny = cell.y + dy;
      if (own.has(nkey(nx, ny))) continue;
      const pipe = idx.pipes.get(nkey(nx, ny));
      if (pipe && (pipe.fluid === null || pipe.fluid === fluid) && !seen.has(nkey(nx, ny))) {
        seen.add(nkey(nx, ny));
        out.push(pipe);
      }
      // raised pipe (elevador de cano): the machine only joins the deck
      // at the span's ends — building along the pipe's axis (front/back),
      // never sideways, so a span passing beside a tank stays isolated
      const elevPipe = idx.elevPipes.get(nkey(nx, ny));
      if (elevPipe && (elevPipe.fluid === null || elevPipe.fluid === fluid) && !seen.has(2_000_000 + nkey(nx, ny))) {
        const axis = (elevPipe.dir ?? 0) % 2;
        const alongAxis = axis === 0 ? ny === cell.y : nx === cell.x;
        if (alongAxis) {
          seen.add(2_000_000 + nkey(nx, ny));
          out.push(elevPipe);
        }
      }
      const nb = idx.buildings.get(nkey(nx, ny));
      if (nb && (nb.kind === "tank" || nb.kind === "bigTank") && (nb.fluid === null || nb.fluid === fluid) && !seen.has(1_000_000 + nb.id)) {
        seen.add(1_000_000 + nb.id);
        out.push(nb);
      }
    }
  }
  return out;
}
const oilCapOf = (o: { oil: number } & object) =>
  "kind" in o && (o as Building).kind === "bigTank" ? BIG_TANK_CAPACITY
  : "kind" in o && (o as Building).kind === "tank" ? TANK_CAPACITY
  : PIPE_CAPACITY;

function tickExtractor(s: GameState, idx: Index, b: Building, dt: number, factor: number, noPower = "sem energia"): void {
  const fluid: Fluid = b.kind === "waterPump" ? "water" : "oil";
  // push buffered fluid into neighbouring pipes/tanks of the same fluid
  const targets = adjacentPipes(s, idx, b, fluid);
  for (const t of targets) {
    if (b.oil <= 0) break;
    const move = Math.min(b.oil, oilCapOf(t) - t.oil, 8 * dt + 0.5);
    if (move > 0) { b.oil -= move; t.oil += move; t.fluid = fluid; }
  }
  if (factor <= 0) { b.state = noPower; return; }
  // No pipe/tank touching it: say so at once instead of "bombeando"
  // while the buffer silently fills and nothing ever leaves (the
  // in-lake pump trap). It still captures into its buffer meanwhile.
  if (!targets.length || b.oil >= 20) {
    b.state = fluid === "water" ? "sem saída p/ água" : "sem saída p/ petróleo";
  } else {
    b.state = factor < 1 ? "sobrecarga: lenta" : fluid === "water" ? "bombeando água" : "bombeando petróleo";
  }
  if (b.oil >= 20) return;
  if (!extractorAtSource(b)) {
    // off its lake/well (moved/blueprint edge): captures nothing —
    // fluid only ever comes from the real source
    b.state = fluid === "water" ? "fora da água" : "fora do petróleo";
    return;
  }
  b.progress += dt * factor * heatSpeed(s, b) * fluidSourcePurity(b.x, b.y, fluid) * extractorSpeed(b.level) * moduleSpeedFactor(b);
  if (b.progress >= 2) {
    b.progress -= 2;
    b.oil = Math.min(20, b.oil + 1);
  }
}

function tickRefinery(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number, factor: number, noPower = "sem energia"): void {
  tryPush(s, ev, idx, b);
  const worldRecipes = recipesForWorld(REFINERY_RECIPES, s.worldType);
  const recipe = worldRecipes.find((r) => r.out === (b.recipe ?? "plastic")) ?? worldRecipes[0]!;
  // a classic oil recipe pasted into the cave becomes the acid recipe
  if (b.recipe !== recipe.out) b.recipe = recipe.out;
  if (b.crafting && !worldRecipes.some((r) => r.out === b.crafting)) {
    b.crafting = null; b.craftingRecipeId = null; b.progress = 0;
  }
  if (!b.crafting) {
    // switching product with the wrong fluid buffered: drain it back
    // into neighbouring pipes/tanks first, never mix or delete it
    if (b.fluid && b.fluid !== recipe.fluid && b.oil > 0.001) {
      for (const t of adjacentPipes(s, idx, b, b.fluid)) {
        if (b.oil <= 0.001) break;
        const move = Math.min(b.oil, oilCapOf(t) - t.oil, 8 * dt + 0.5);
        if (move > 0) { b.oil -= move; t.oil += move; t.fluid = b.fluid; }
      }
      if (b.oil > 0.001) { b.state = "esvaziando fluido anterior"; return; }
    }
    b.fluid = recipe.fluid;
    // pull fluid from neighbouring pipes/tanks into the intake buffer
    if (b.oil < recipe.oil) {
      for (const t of adjacentPipes(s, idx, b, recipe.fluid)) {
        if (b.oil >= recipe.oil) break;
        const move = Math.min(t.oil, recipe.oil - b.oil, 8 * dt + 0.5);
        if (move > 0) { t.oil -= move; b.oil += move; if (t.oil <= 0.001) t.fluid = null; }
      }
    }
    if (b.oil < recipe.oil) { b.state = recipe.fluid === "water" ? "sem água" : "sem petróleo"; return; }
    const itemInputs = Object.entries(recipe.inputs ?? {});
    if (itemInputs.some(([k, v]) => (b.input[k as ItemId] ?? 0) < (v ?? 0))) {
      b.state = "esperando ingredientes";
      return;
    }
    if (factor <= 0) { b.state = noPower; return; }
    if (totalOf(b.output) >= 20) { b.state = "saída cheia"; return; }
    b.oil -= recipe.oil;
    for (const [k, v] of itemInputs) b.input[k as ItemId] = (b.input[k as ItemId] ?? 0) - (v ?? 0);
    b.crafting = recipe.out;
    b.craftingRecipeId = recipe.out;
    b.progress = 0;
  }
  if (factor <= 0) { b.state = noPower; return; }
  const cur = worldRecipes.find((r) => r.out === b.crafting) ?? recipe;
  b.state = factor < 1 ? "sobrecarga: lenta" : "refinando";
  b.progress += dt * factor * heatSpeed(s, b) * (b.level === 2 ? 2 : 1) * moduleSpeedFactor(b);
  if (b.progress >= cur.time) {
    b.output[cur.out] = (b.output[cur.out] ?? 0) + cur.n;
    countProduce(s, ev, cur.out, cur.n);
    if (cur.byproduct) {
      const bn = cur.byproductN ?? 1;
      b.output[cur.byproduct] = (b.output[cur.byproduct] ?? 0) + bn;
      countProduce(s, ev, cur.byproduct, bn);
    }
    b.crafting = null;
    b.craftingRecipeId = null;
    b.progress = 0;
    tryPush(s, ev, idx, b);
  }
}

/** Pipe flow: equalise neighbours (right/down only, so no double moves).
 *  Oil is conserved exactly — amounts only move between cells/tanks.
 *  Raised pipes (elevador de cano) equalise ONLY along the span: the deck
 *  cell ahead, and at the span ends the ground pipe/tank on its axis.
 *  Sideways neighbours — including the ground line it crosses over —
 *  never exchange fluid with the deck, so crossings cannot mix. */
function tickPipes(s: GameState, idx: Index, dt: number, near: (x: number, y: number) => boolean): void {
  const rate = 7 * dt;
  type FluidCell = { oil: number; fluid: Fluid | null };
  const equalise = (a: FluidCell, b: FluidCell, capB = PIPE_CAPACITY, ratio = false) => {
    if (a.fluid && b.fluid && a.fluid !== b.fluid) return; // never mix
    const diff = ratio
      ? (a.oil / PIPE_CAPACITY - b.oil / capB) * PIPE_CAPACITY
      : a.oil - b.oil;
    const move = Math.max(-rate, Math.min(rate, diff * (ratio ? 0.4 : 0.45)));
    const clamped = move > 0 ? Math.min(move, capB - b.oil, a.oil)
      : Math.max(move, -PIPE_CAPACITY + a.oil, -b.oil);
    a.oil -= clamped;
    b.oil += clamped;
    if (clamped > 0 && a.fluid) b.fluid = a.fluid;
    if (clamped < 0 && b.fluid) a.fluid = b.fluid;
    if (a.oil <= 0.001) { a.oil = Math.max(0, a.oil); a.fluid = null; }
    if (b.oil <= 0.001) { b.oil = Math.max(0, b.oil); b.fluid = null; }
  };
  const tankAt = (x: number, y: number) => {
    const nb = idx.buildings.get(nkey(x, y));
    return nb && (nb.kind === "tank" || nb.kind === "bigTank") ? nb : undefined;
  };
  for (const pipe of s.pipes) {
    if (!near(pipe.x, pipe.y)) continue;
    if (pipe.elev === true) {
      const [dx, dy] = DIR_VEC[pipe.dir ?? 0] ?? [1, 0];
      // along the span: deck cell ahead (curves included — the next deck
      // cell is wherever this cell points)
      const ahead = idx.elevPipes.get(nkey(pipe.x + dx, pipe.y + dy));
      if (ahead) equalise(pipe, ahead);
      // span ends: ground pipe / tank on the axis, front (descent) and
      // back (ascent). A ground pipe under the crossing is sideways to
      // the axis of travel at that cell only when crossing — front/back
      // of a mid-span cell hold deck cells, not ground joins, unless the
      // player deliberately ends the span there.
      for (const sign of [1, -1] as const) {
        const gx = pipe.x + dx * sign;
        const gy = pipe.y + dy * sign;
        if (idx.elevPipes.has(nkey(gx, gy))) continue; // span continues
        const ground = idx.pipes.get(nkey(gx, gy));
        if (ground) equalise(pipe, ground);
        const tank = tankAt(gx, gy);
        if (tank) equalise(pipe, tank, tank.kind === "bigTank" ? BIG_TANK_CAPACITY : TANK_CAPACITY, true);
      }
      continue;
    }
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      const nb = idx.pipes.get(nkey(pipe.x + dx, pipe.y + dy));
      if (nb) equalise(pipe, nb);
    }
    // pipe <-> adjacent tank: balance fill ratios (same fluid only)
    const seenTanks = new Set<number>();
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR_VEC[d] ?? [0, 0];
      const nb = tankAt(pipe.x + dx, pipe.y + dy);
      if (!nb || seenTanks.has(nb.id)) continue;
      seenTanks.add(nb.id);
      equalise(pipe, nb, nb.kind === "bigTank" ? BIG_TANK_CAPACITY : TANK_CAPACITY, true);
    }
  }
}

/** Fluid generators (N1 water / N3 crude oil): burn 2 fluid per 10s of
 *  generation. Standing in/on the shore of their lake (or on/beside the
 *  classic well) they drink straight from the source — no pump or pipe
 *  needed; anywhere else they pull from adjacent pipes or a tank. */
function tickFluidGenerator(s: GameState, idx: Index, b: Building, dt: number, y?: GeneratorYield): void {
  const fluid: Fluid = b.kind === "hydroGenerator" ? "water" : "oil";
  if (b.oil < 6 && fluidGeneratorAtSource(b)) {
    b.oil = Math.min(6, b.oil + 8 * dt + 0.5);
  }
  if (b.oil < 6) {
    for (const t of adjacentPipes(s, idx, b, fluid)) {
      if (b.oil >= 6) break;
      const move = Math.min(t.oil, 6 - b.oil, 8 * dt + 0.5);
      if (move > 0) { t.oil -= move; b.oil += move; if (t.oil <= 0.001) t.fluid = null; }
    }
  }
  if (b.burnLeft > 0) {
    b.burnLeft = Math.max(0, b.burnLeft - dt * (y?.multiplier ?? 1));
    b.state = generatingState(y);
  }
  if (b.burnLeft <= 0) {
    if (b.oil >= 2) {
      b.oil -= 2;
      b.burnLeft = 10;
      b.state = generatingState(y);
    } else {
      b.state = fluid === "water" ? "sem água" : "sem petróleo";
    }
  }
}

/** Lava generator (Cavernas): 40 MW straight from the pool's heat while
 *  it stands in/on the shore of lava — no fuel, no fluid. Off the lava
 *  (only reachable via an impossible paste) it generates nothing. The
 *  diminishing-returns yield still applies via the network capacity. */
function tickLavaGenerator(b: Building, dt: number, y?: GeneratorYield): void {
  if (fluidGeneratorAtSource(b)) {
    b.burnLeft = 10;
    b.state = generatingState(y);
  } else {
    b.burnLeft = Math.max(0, b.burnLeft - dt * (y?.multiplier ?? 1));
    b.state = b.burnLeft > 0 ? generatingState(y) : "sem lava";
  }
}

/** Nuclear reactor (N5): uranium cell + cooling water -> 250 MW + waste.
 *  Waste lands in the output buffer; if it cannot leave, the next cycle
 *  simply waits — logistics, never punishment. */
function tickNuclear(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number, y?: GeneratorYield): void {
  tryPush(s, ev, idx, b);
  if (b.oil < 20) {
    for (const t of adjacentPipes(s, idx, b, "water")) {
      if (b.oil >= 20) break;
      const move = Math.min(t.oil, 20 - b.oil, 8 * dt + 0.5);
      if (move > 0) { t.oil -= move; b.oil += move; if (t.oil <= 0.001) t.fluid = null; }
    }
  }
  if (b.burnLeft > 0) {
    b.burnLeft = Math.max(0, b.burnLeft - dt * (y?.multiplier ?? 1));
    b.state = generatingState(y);
    if (b.burnLeft <= 0) {
      b.output.nuclearWaste = (b.output.nuclearWaste ?? 0) + 1;
      countProduce(s, ev, "nuclearWaste");
      tryPush(s, ev, idx, b);
    }
    return;
  }
  if (totalOf(b.output) >= 20) { b.state = "resíduo aguardando saída"; return; }
  if (b.fuel <= 0) { b.state = "sem célula de urânio"; return; }
  // gelo substitui a água de resfriamento do ciclo (1 gelo, sem cano)
  const useIce = (b.input.ice ?? 0) > 0;
  if (!useIce && b.oil < 5) { b.state = "sem água de resfriamento"; return; }
  b.fuel -= 1;
  if (useIce) b.input.ice = (b.input.ice ?? 0) - 1;
  else b.oil -= 5;
  b.burnLeft = 60;
  b.state = useIce
    ? `gerando energia · resfriado a gelo${y && y.multiplier < 1 ? ` · ${yieldPercentText(y.multiplier)} (${y.rank}º do tipo)` : ""}`
    : generatingState(y);
}

// ---------- cargo drones between pads (no collision, gentle flight) ----------

function tickDrones(s: GameState, ev: SimEvents, idx: Index, dt: number, powerOf: (b: Building) => { factor: number; connected: boolean }): void {
  const pads = s.buildings.filter((b) => b.kind === "dronePad");
  if (!pads.length && !s.drones.length) return;
  // pairs: a pad only ever talks to pads of the SAME channel/name
  // (A with A, B with B…); within a channel of 3+, the nearest partner
  // wins, as before. Old saves: every pad is channel "A".
  const channelCount = new Map<string, number>();
  for (const pad of pads) {
    const ch = droneChannelOf(pad);
    channelCount.set(ch, (channelCount.get(ch) ?? 0) + 1);
  }
  for (const pad of pads) {
    tryPush(s, ev, idx, pad);
    const ch = droneChannelOf(pad);
    pad.state = powerOf(pad).factor <= 0
      ? powerOf(pad).connected ? "sem energia" : "sem ligação"
      : (channelCount.get(ch) ?? 0) < 2
        ? `par ${ch}: precisa de outra estação do par`
        : totalOf(pad.input) > 0 ? `par ${ch}: aguardando drone` : `par ${ch}: pronta`;
  }
  // launch: one drone per pad, up to 10 of the first waiting item
  // (20 on the fast N2 pad), only to a partner of the same pair;
  // a pad without connection/power simply waits (sem ligação/sem energia)
  for (const pad of pads) {
    if (powerOf(pad).factor <= 0) continue;
    if (s.drones.some((d) => d.fromId === pad.id && d.phase === "go")) continue;
    const item = firstItem(pad.input);
    if (!item) continue;
    const ch = droneChannelOf(pad);
    let best: Building | null = null;
    let bestDist = Infinity;
    for (const other of pads) {
      if (other.id === pad.id || droneChannelOf(other) !== ch) continue;
      const dist = Math.hypot(other.x - pad.x, other.y - pad.y);
      if (dist < bestDist) { bestDist = dist; best = other; }
    }
    if (!best) continue;
    const count = Math.min(pad.level === 2 ? 20 : 10, pad.input[item] ?? 0);
    pad.input[item] = (pad.input[item] ?? 0) - count;
    s.drones.push({ id: s.nextId++, x: pad.x + 0.5, y: pad.y + 0.5, fromId: pad.id, toId: best.id, item, count, phase: "go", channel: ch });
    pad.state = `par ${ch}: drone a caminho`;
  }
  const done = new Set<number>();
  for (const drone of s.drones) {
    const target = s.buildings.find((b) => b.id === (drone.phase === "go" ? drone.toId : drone.fromId));
    if (!target) {
      // pad demolished mid-flight: cargo returns to inventory, nothing lost
      if (drone.item && drone.count > 0) s.inventory[drone.item] = (s.inventory[drone.item] ?? 0) + drone.count;
      done.add(drone.id);
      continue;
    }
    const tx = target.x + 0.5;
    const ty = target.y + 0.5;
    const dist = Math.hypot(tx - drone.x, ty - drone.y);
    const origin = pads.find((pad) => pad.id === drone.fromId);
    // speed belongs to the ORIGIN pad (N2 fast pad = 11, else 6); the
    // old code sped up every drone in the world if any pad was N2
    const baseSpeed = origin?.level === 2 ? 11 : 6;
    const speed = baseSpeed * Math.max(origin ? powerOf(origin).factor : 0, 0.15); // slow but never stuck
    const step = speed * dt;
    if (dist > step) {
      drone.x += ((tx - drone.x) / dist) * step;
      drone.y += ((ty - drone.y) / dist) * step;
      continue;
    }
    drone.x = tx;
    drone.y = ty;
    if (drone.phase === "go") {
      if (drone.item && drone.count > 0) {
        if (totalOf(target.output) + drone.count > 60) continue; // hover until room
        target.output[drone.item] = (target.output[drone.item] ?? 0) + drone.count;
        s.droneDeliveries += 1;
        ev.onStore(drone.item);
      }
      drone.item = null;
      drone.count = 0;
      drone.phase = "return";
    } else {
      done.add(drone.id);
    }
  }
  if (done.size) s.drones = s.drones.filter((d) => !done.has(d.id));
}

/** Overflow routing at belt junctions (T/cross): the front exit is the
 *  main path and always wins. If it cannot absorb the item — destination
 *  machine full/refusing, or the next belt entry jammed — the item waits
 *  at the edge for OVERFLOW_WAIT seconds (so normal momentary queues do
 *  not spill sideways), then diverts to a connected alternative exit:
 *  right, then left, then back. An alternative is a neighbouring belt
 *  that does not point back into this cell (never against the flow, so
 *  merging lanes are not entered backwards) with a free entry slot, or a
 *  neighbouring building that accepts the item. If the front is simply
 *  the end of the line (no belt/building), the item turns into an
 *  alternative immediately. Anti-loop: at most MAX_DIVERTS diversions
 *  without a long main-path run (MAIN_RUN_RESET cells) in between; after
 *  that the item waits for the main path like before, so diversion
 *  ping-pong between lanes cannot circle forever. Items are only ever
 *  moved between cells or delivered — never created/lost. */
export const OVERFLOW_WAIT = 0.6;
export const MAX_DIVERTS = 8;
export const MAIN_RUN_RESET = 24;

function tickBelts(s: GameState, ev: SimEvents, idx: Index, dt: number, factor: number, near: (x: number, y: number) => boolean): void {
  if (factor <= 0 || s.items.length === 0) return;
  // items are bucketed per layer: a ground item and a deck item can
  // share the crossing cell without ever blocking or mixing
  const layerKey = (x: number, y: number, elev: boolean) => nkey(x, y) * 2 + (elev ? 1 : 0);
  const byCell = new Map<number, typeof s.items>();
  for (const it of s.items) {
    const k = layerKey(it.x, it.y, it.elev === true);
    const arr = byCell.get(k);
    if (arr) arr.push(it);
    else byCell.set(k, [it]);
  }
  // front-of-cell items move first (bucket sort by t: O(n), no comparator
  // churn over thousands of belt items every frame)
  const buckets: Array<typeof s.items> = Array.from({ length: 20 }, () => []);
  for (const i of s.items) {
    if (!near(i.x, i.y)) continue;
    const b = Math.min(19, Math.max(0, Math.floor(i.t * 20)));
    buckets[b]?.push(i);
  }
  const ordered: typeof s.items = [];
  for (let b = 19; b >= 0; b--) for (const i of buckets[b] ?? []) ordered.push(i);
  const removed = new Set<number>();

  type ExitResult = "moved" | "blocked" | "void";
  /** Try to leave the current cell towards `dir`. Mutates only on "moved". */
  const tryExit = (it: (typeof s.items)[number], dir: Dir, newT: number): ExitResult => {
    const [dx, dy] = DIR_VEC[dir] ?? [1, 0];
    const nx = it.x + dx;
    const ny = it.y + dy;
    const nk = nkey(nx, ny);
    const targetBuilding = idx.buildings.get(nk);
    if (targetBuilding) {
      if (targetBuilding.kind === "delivery" && it.item === s.delivery.item) {
        const done = countDelivery(s, it.item);
        ev.onStore(it.item);
        if (done) ev.onDelivery?.();
        removed.add(it.id);
        return "moved";
      }
      if (targetBuilding.kind !== "delivery" && accepts(targetBuilding, it.item, dir)) {
        deliver(targetBuilding, it.item);
        if (targetBuilding.kind === "chest" || targetBuilding.kind === "storageTerminal" || targetBuilding.kind === "silo") {
          s.storedTotal += 1;
          ev.onStore(it.item);
        }
        removed.add(it.id);
        return "moved";
      }
      return "blocked";
    }
    // Layer choice at the target cell: stay on your layer while it
    // exists there (crossing over/under without mixing); climb onto the
    // deck where the ground line ends under it, descend where the deck
    // ends over a ground belt.
    const groundBelt = idx.belts.get(nk);
    const deckBelt = idx.elevBelts.get(nk);
    const targetElev = it.elev === true ? Boolean(deckBelt) : !groundBelt && Boolean(deckBelt);
    const targetBelt = targetElev ? deckBelt : groundBelt;
    if (targetBelt) {
      const tk = layerKey(nx, ny, targetElev);
      const blocked = (byCell.get(tk) ?? []).some(
        (o) => o.id !== it.id && !removed.has(o.id) && o.t < 0.55,
      );
      if (blocked) return "blocked";
      // move between cell buckets
      const from = byCell.get(layerKey(it.x, it.y, it.elev === true));
      if (from) {
        const at = from.indexOf(it);
        if (at >= 0) from.splice(at, 1);
      }
      it.x = nx;
      it.y = ny;
      it.elev = targetElev ? true : undefined;
      it.t = Math.min(newT - 1, 0.4);
      const to = byCell.get(tk);
      if (to) to.push(it);
      else byCell.set(tk, [it]);
      return "moved";
    }
    return "void";
  };

  for (const it of ordered) {
    let belt = (it.elev === true ? idx.elevBelts : idx.belts).get(nkey(it.x, it.y));
    if (!belt) {
      // layer vanished under the item (deck demolished, blueprint edge):
      // settle onto the other layer's belt instead of losing the cargo
      const other = (it.elev === true ? idx.belts : idx.elevBelts).get(nkey(it.x, it.y));
      if (other) {
        it.elev = it.elev === true ? undefined : true;
        belt = other;
      } else {
        removed.add(it.id);
        continue;
      }
    }
    const newT = it.t + BELT_SPEED[belt.tier] * factor * dt;
    if (newT < 1) {
      const ahead = (byCell.get(layerKey(it.x, it.y, it.elev === true)) ?? []).some(
        (o) => o.id !== it.id && !removed.has(o.id) && o.t > it.t && o.t - newT < 0.45,
      );
      if (!ahead) {
        it.t = newT;
        it.wait = 0;
      }
      continue;
    }
    const main = tryExit(it, belt.dir, newT);
    if (main === "moved") {
      it.wait = 0;
      it.mainRun = (it.mainRun ?? 0) + 1;
      if (it.mainRun >= MAIN_RUN_RESET) it.hops = 0;
      continue;
    }
    it.t = 1;
    it.wait = (it.wait ?? 0) + dt;
    const mayDivert = (it.hops ?? 0) < MAX_DIVERTS &&
      (main === "void" || it.wait >= OVERFLOW_WAIT);
    if (!mayDivert) continue;
    // alternative exits: right, left, back — never into a belt that
    // points back at this cell (that lane flows into the junction)
    for (const dir of [((belt.dir + 1) % 4) as Dir, ((belt.dir + 3) % 4) as Dir, ((belt.dir + 2) % 4) as Dir]) {
      const [dx, dy] = DIR_VEC[dir] ?? [1, 0];
      // overflow diversion stays on the item's own layer: a deck item
      // never drops sideways into the line it is crossing (and a ground
      // item never climbs sideways onto a bridge)
      const nb = (it.elev === true ? idx.elevBelts : idx.belts).get(nkey(it.x + dx, it.y + dy));
      if (!nb && !(idx.buildings.has(nkey(it.x + dx, it.y + dy)) && it.elev !== true)) continue;
      if (nb && nb.dir === ((dir + 2) % 4)) continue;
      if (tryExit(it, dir, newT) === "moved") {
        it.hops = (it.hops ?? 0) + 1;
        it.mainRun = 0;
        it.wait = 0;
        break;
      }
    }
  }
  if (removed.size > 0) s.items = s.items.filter((i) => !removed.has(i.id));
}

/** Silo: stores what arrives and feeds stored items out of its arrow side
 *  (one every 0.5s, belt entry rules still apply). */
function tickSilo(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number): void {
  b.state = `guardando ${totalOf(b.storage)}/${SILO_CAPACITY}`;
  b.progress += dt;
  if (b.progress < 0.5) return;
  const item = firstItem(b.storage);
  if (!item) { b.progress = 0; return; }
  const tx = b.dir === 0 ? b.x + 2 : b.dir === 2 ? b.x - 1 : b.x;
  const ty = b.dir === 1 ? b.y + 2 : b.dir === 3 ? b.y - 1 : b.y;
  if (pushTo(s, ev, idx, item, tx, ty, b.dir)) {
    b.storage[item] = (b.storage[item] ?? 0) - 1;
    b.progress = 0;
  }
}

/** Central de estoque: all centrals share one network stock. With the
 *  output switched on (panel), this central feeds items from the shared
 *  network out of its arrow side — one every 0.5s, belt entry rules
 *  still apply — so a far-away base draws from the same stock. Off by
 *  default (and in every old save): nothing drains by surprise. */
function tickCentral(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number): void {
  if (!b.centralOutput) {
    b.state = "central: rede compartilhada";
    return;
  }
  b.state = "central: saída ligada";
  b.progress += dt;
  if (b.progress < 0.5) return;
  const item = takeFromCentralNetwork(s, b);
  if (!item) { b.progress = 0; return; }
  const [dx, dy] = DIR_VEC[b.dir] ?? [1, 0];
  if (pushTo(s, ev, idx, item, b.x + dx, b.y + dy, b.dir)) {
    b.progress = 0;
  } else {
    returnToCentral(b, item); // exit blocked: item stays in the network
    b.progress = 0.4; // retry soon, without spinning every tick
  }
}

/** Does this building push items into the belt cell (tx, ty) from its
 *  own cell? Machines/splitter/merger/drone pad push out of their
 *  arrow (splitter also sideways); silo/central/station feed out of
 *  their arrow side. Chests are handled separately (any side). */
function buildingFeedsCell(b: Building, tx: number, ty: number): boolean {
  const [dx, dy] = DIR_VEC[b.dir] ?? [1, 0];
  switch (b.kind) {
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
    case "storageTerminal":
      return b.x + dx === tx && b.y + dy === ty;
    case "trainStation":
      return b.trainMode === "unload" && b.x + dx === tx && b.y + dy === ty;
    case "splitter":
      return (b.x + dx === tx && b.y + dy === ty) ||
        (b.x + dy === tx && b.y - dx === ty) ||
        (b.x - dy === tx && b.y + dx === ty);
    case "silo": {
      const sx = b.dir === 0 ? b.x + 2 : b.dir === 2 ? b.x - 1 : b.x;
      const sy = b.dir === 1 ? b.y + 2 : b.dir === 3 ? b.y - 1 : b.y;
      return sx === tx && sy === ty;
    }
    default:
      return false;
  }
}

/** Follow a belt line from a starting cell to the building it ends
 *  in, mirroring how an item would travel (main exit first, layer
 *  climb/descend where a line ends under/over the deck, overflow
 *  alternatives where the line simply ends). Null when the line ends
 *  nowhere or loops. Used by the chest so it only sends what the
 *  destination machine actually accepts — the machine "pulls" from
 *  the chest through the belt. */
function beltDestination(
  idx: Index,
  startX: number,
  startY: number,
  startElev: boolean,
): { building: Building; travelDir: Dir } | null {
  let x = startX;
  let y = startY;
  let elev = startElev;
  const visited = new Set<number>();
  for (let step = 0; step < 128; step++) {
    const belt = (elev ? idx.elevBelts : idx.belts).get(nkey(x, y));
    if (!belt) return null;
    const vk = nkey(x, y) * 2 + (elev ? 1 : 0);
    if (visited.has(vk)) return null;
    visited.add(vk);
    const [dx, dy] = DIR_VEC[belt.dir] ?? [1, 0];
    const nx = x + dx;
    const ny = y + dy;
    const front = idx.buildings.get(nkey(nx, ny));
    if (front) return { building: front, travelDir: belt.dir };
    const ground = idx.belts.get(nkey(nx, ny));
    const deck = idx.elevBelts.get(nkey(nx, ny));
    const nextElev = elev ? Boolean(deck) : !ground && Boolean(deck);
    if (nextElev ? deck : ground) {
      x = nx;
      y = ny;
      elev = nextElev;
      continue;
    }
    // line ends here: an item would divert right, then left, then back
    let diverted = false;
    for (const dir of [((belt.dir + 1) % 4) as Dir, ((belt.dir + 3) % 4) as Dir, ((belt.dir + 2) % 4) as Dir]) {
      const [vx, vy] = DIR_VEC[dir] ?? [0, 0];
      const ax = x + vx;
      const ay = y + vy;
      const nb = (elev ? idx.elevBelts : idx.belts).get(nkey(ax, ay));
      if (nb && nb.dir !== ((dir + 2) % 4)) {
        x = ax;
        y = ay;
        diverted = true;
        break;
      }
      const side = !nb && !elev ? idx.buildings.get(nkey(ax, ay)) : undefined;
      if (side) return { building: side, travelDir: dir };
    }
    if (!diverted) return null;
  }
  return null;
}

/** Chest as a source: a belt that LEAVES the chest (adjacent belt not
 *  pointing back into it, with no other belt/machine feeding that
 *  cell — a line merely passing beside the chest never drains it)
 *  carries items out to the machine at the end of the line. The
 *  chest sends one item every 0.5s (belt entry spacing still caps
 *  the real rate at the belt tier's throughput), only items the
 *  destination accepts, balanced across ingredients, and holds
 *  everything while the destination is full or the line leads
 *  nowhere — nothing is duplicated or lost. A belt pointing INTO
 *  the chest keeps storing into it exactly as before, so a chest
 *  can receive on one side and feed a machine on another. Silo and
 *  central keep their arrow-side feeding (central still toggled). */
function tickChest(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number): void {
  interface Exit { tx: number; ty: number; dir: Dir; elev: boolean }
  const exits: Exit[] = [];
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIR_VEC[d] ?? [0, 0];
    const tx = b.x + dx;
    const ty = b.y + dy;
    if (idx.buildings.has(nkey(tx, ty))) continue;
    const ground = idx.belts.get(nkey(tx, ty));
    const belt = ground ?? idx.elevBelts.get(nkey(tx, ty));
    if (!belt) continue;
    if (belt.dir === ((d + 2) % 4)) continue; // incoming line: stores into the chest
    const elev = !ground;
    const layer = elev ? idx.elevBelts : idx.belts;
    let fedByOther = false;
    for (let e = 0; e < 4 && !fedByOther; e++) {
      const [vx, vy] = DIR_VEC[e] ?? [0, 0];
      const nb = layer.get(nkey(tx - vx, ty - vy));
      if (nb && nb.dir === e) fedByOther = true; // a passing line, not the chest's exit
      const feeder = idx.buildings.get(nkey(tx - vx, ty - vy));
      if (feeder && feeder.id !== b.id && feeder.kind !== "chest" && buildingFeedsCell(feeder, tx, ty)) {
        fedByOther = true;
      }
    }
    if (!fedByOther) exits.push({ tx, ty, dir: d as Dir, elev });
  }
  if (!exits.length) {
    b.state = "armazenando";
    b.progress = 0;
    return;
  }
  if (totalOf(b.storage) === 0) {
    b.state = "aguardando itens p/ a esteira";
    b.progress = 0;
    return;
  }
  b.progress += dt;
  let sent = false;
  let blocked = false;
  while (b.progress >= 0.5) {
    let did = false;
    for (let k = 0; k < exits.length; k++) {
      const exit = exits[(b.splitIndex + k) % exits.length];
      if (!exit) continue;
      const dest = beltDestination(idx, exit.tx, exit.ty, exit.elev);
      if (!dest) { blocked = true; continue; }
      // only what the destination accepts; among those, the
      // ingredient it currently holds least of (balanced feeding)
      let pick: ItemId | null = null;
      let pickScore = Infinity;
      for (const [k2, v] of Object.entries(b.storage)) {
        if ((v ?? 0) <= 0) continue;
        const item = k2 as ItemId;
        const ok = dest.building.kind === "delivery"
          ? item === s.delivery.item
          : accepts(dest.building, item, dest.travelDir);
        if (!ok) continue;
        const score = dest.building.input[item] ?? 0;
        if (score < pickScore) { pickScore = score; pick = item; }
      }
      if (!pick) { blocked = true; continue; }
      if (pushTo(s, ev, idx, pick, exit.tx, exit.ty, exit.dir)) {
        b.storage[pick] = (b.storage[pick] ?? 0) - 1;
        b.splitIndex = (b.splitIndex + k + 1) % exits.length;
        did = true;
        sent = true;
        break;
      }
      blocked = true;
    }
    if (!did) {
      b.progress = Math.min(b.progress, 0.5);
      break;
    }
    b.progress -= 0.5;
  }
  b.state = sent || !blocked ? "alimentando a esteira" : "saída aguardando a máquina";
}

function tickBuilding(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number, factor: number, noPower = "sem energia", yields: Map<number, GeneratorYield> = new Map()): void {
  // power switch off: produces nothing, pulls/pushes nothing, burns
  // nothing — progress and buffers stay exactly as they were, and
  // switching back on resumes from the same point
  if (b.off && hasSwitch(b.kind)) {
    b.state = "desligada";
    return;
  }
  // cosmic ray reboot (Lua, fora do escudo): pausa tudo, nada se perde
  if ((b.zapLeft ?? 0) > 0) {
    b.state = `raio cósmico: reiniciando ${Math.ceil(b.zapLeft ?? 0)}s`;
    return;
  }
  switch (b.kind) {
    case "miner": tickMiner(s, ev, idx, b, dt, factor, noPower); break;
    case "furnace": tickCrafter(s, ev, idx, b, dt, factor, recipesForWorld(FURNACE_RECIPES, s.worldType), noPower); break;
    case "constructor": tickCrafter(s, ev, idx, b, dt, factor, recipesForWorld(CONSTRUCTOR_RECIPES, s.worldType), noPower); break;
    case "assembler": tickCrafter(s, ev, idx, b, dt, factor, recipesForWorld(ASSEMBLER_RECIPES, s.worldType), noPower); break;
    case "advancedAssembler": tickCrafter(s, ev, idx, b, dt, factor, recipesForWorld(ADVANCED_RECIPES, s.worldType), noPower); break;
    case "particleAccelerator": tickCrafter(s, ev, idx, b, dt, factor, recipesForWorld(ACCELERATOR_RECIPES, s.worldType), noPower); break;
    case "crusher": tickCrafter(s, ev, idx, b, dt, factor, recipesForWorld(CRUSHER_RECIPES, s.worldType), noPower); break;
    case "arcFurnace": tickCrafter(s, ev, idx, b, dt, factor, recipesForWorld(ARC_FURNACE_RECIPES, s.worldType), noPower); break;
    case "silo": tickSilo(s, ev, idx, b, dt); break;
    case "powerPole":
    case "bigPowerPole":
      break; // state (rede X · MW) is set from the network pass in tick()
    case "nuclearReactor": tickNuclear(s, ev, idx, b, dt, yields.get(b.id)); break;
    case "accumulator":
    case "batteryBank":
    case "batteryBank2":
      b.state = `carga ${Math.floor(b.charge)}/${storageCapacity(b.kind)}`;
      break;
    case "powerCentral":
      b.state = `carga ${Math.floor(b.charge)}/${storageCapacity(b.kind)} · escudo ativo`;
      break;
    case "solarPanel":
    case "solarArray": {
      const y = yields.get(b.id);
      const mw = (b.kind === "solarArray" ? SOLAR_ARRAY_PEAK_MW : solarPeakMw(s)) * solarFactor(s) * (y?.multiplier ?? 1);
      b.state = mw < 0.5
        ? "noite: sem geração"
        : `gerando ${Math.round(mw)} MW de sol${y && y.multiplier < 1 ? ` · ${yieldPercentText(y.multiplier)} (${y.rank}º do tipo)` : ""}`;
      break;
    }
    case "storageTerminal": tickCentral(s, ev, idx, b, dt); break;
    case "wasteStorage": b.state = `resíduo ${totalOf(b.storage)}/500`; break;
    case "splitter": {
      // far batches push several times so throughput matches near simulation
      const tries = Math.max(1, Math.round(dt / 0.05));
      for (let i = 0; i < tries; i++) tickSplitter(s, ev, idx, b, factor, noPower);
      break;
    }
    case "merger": {
      const tries = Math.max(1, Math.round(dt / 0.05));
      for (let i = 0; i < tries; i++) tickMerger(s, ev, idx, b, factor, noPower);
      break;
    }
    case "extractor":
    case "waterPump": tickExtractor(s, idx, b, dt, factor, noPower); break;
    case "hydroGenerator":
    case "oilGenerator": tickFluidGenerator(s, idx, b, dt, yields.get(b.id)); break;
    case "lavaGenerator": tickLavaGenerator(b, dt, yields.get(b.id)); break;
    case "tideGenerator": {
      const y = yields.get(b.id);
      if (!canGenerateTideAt(b.x, b.y)) { b.state = "precisa ficar na margem do oceano"; b.burnLeft = 0; break; }
      b.burnLeft = Math.max(b.burnLeft, 0.2);
      const mw = TIDE_PEAK_MW * tideFactor(s) * (y?.multiplier ?? 1);
      b.state = `gerando ${Math.round(mw)} MW da maré${y && y.multiplier < 1 ? ` · ${yieldPercentText(y.multiplier)} (${y.rank}º do tipo)` : ""}`;
      break;
    }
    case "windTurbine": {
      const y = yields.get(b.id);
      b.burnLeft = Math.max(b.burnLeft, 0.2);
      const mw = WIND_PEAK_MW * windFactor(s) * (y?.multiplier ?? 1);
      b.state = mw < 1
        ? "brisa fraca"
        : `gerando ${Math.round(mw)} MW de vento${y && y.multiplier < 1 ? ` · ${yieldPercentText(y.multiplier)} (${y.rank}º do tipo)` : ""}`;
      break;
    }
    case "refinery": tickRefinery(s, ev, idx, b, dt, factor, noPower); break;
    case "tank": b.state = `${b.fluid === "water" ? "água" : "petróleo"} ${Math.floor(b.oil)}/${TANK_CAPACITY}`; break;
    case "bigTank": b.state = `${b.fluid === "water" ? "água" : "petróleo"} ${Math.floor(b.oil)}/${BIG_TANK_CAPACITY}`; break;
    case "chest": tickChest(s, ev, idx, b, dt); break;
    case "trainStation": tickStation(s, ev, idx, b, dt); break;
    case "port": tickPort(s, ev, idx, b, dt); break;
    case "delivery": b.state = `pedido: ${s.delivery.delivered}/${s.delivery.need}`; break;
    case "lamp": b.state = "decorando"; break;
    case "fence": b.state = "decorando"; break;
    case "sign": b.state = "decorando"; break;
    case "wall": b.state = "decorando"; break;
    case "banner": b.state = "decorando"; break;
    case "generator":
    case "fuelGenerator":
    case "fusionReactor":
    case "voidGenerator":
    case "dronePad":
      break; // handled globally below
  }
}

// ---------- helper robots: calm logistics on little wheels ----------
// One robot from the start, +1 at level 3, +1 at level 6 (legacy research
// robots are kept). Tasks, in order:
//  1. a hungry generator (fuel <= 2) gets up to 5 fuel fetched from the
//     nearest chest/silo/terminal holding it (the mined fuel has to be
//     delivered to storage first — never straight from the player's
//     personal stock, so a generator never runs "from nothing"; in a
//     creative world the robot may fetch freely);
//  2. a machine with a full-ish output (>= 8 items) is emptied (up to 10)
//     into the nearest chest/silo/terminal, or back to the player's stock.
// Movement is light A* on the grid (buildings/trees/water block, belts and
// pipes are drive-over); if no path exists the robot trundles straight.
// Toggle in Extra/menu, general or per robot: off = it returns to its home
// corner by the base and parks there, cargo kept, task resumed when back on.

const ROBOT_FUEL: Partial<Record<string, { item: ItemId; cap: number }>> = {
  generator: { item: "coal", cap: 20 },
  fuelGenerator: { item: "fuel", cap: 20 },
  nuclearReactor: { item: "uraniumCell", cap: 10 },
  fusionReactor: { item: "energyCrystal", cap: 10 },
  voidGenerator: { item: "antimatterCell", cap: 10 },
};
const ROBOT_SPEED = 3.4; // cells/s

// Terrain passability for robots, cached per world seed: A* asks this
// for every neighbour of every expanded cell, and terrainAt() walks the
// procedural layout each time — one 160x160 grid per world, built once.
let passableCache: { seed: number; ice: boolean; type: string; customVersion: number; grid: Uint8Array } | null = null;
function terrainPassable(x: number, y: number): boolean {
  const seed = getWorldSeed();
  const ice = getIceWorld();
  const type = getWorldType();
  const customVersion = getCustomTerrainVersion();
  if (!passableCache || passableCache.seed !== seed || passableCache.ice !== ice || passableCache.type !== type || passableCache.customVersion !== customVersion) {
    const grid = new Uint8Array(160 * 160);
    for (let gy = 0; gy < 160; gy++) {
      for (let gx = 0; gx < 160; gx++) {
        const t = terrainAt(gx, gy);
        grid[gy * 160 + gx] = t !== "tree" && t !== "water" && t !== "ocean" && t !== "oilLake" && t !== "lava" && t !== "caveRock" && t !== "moonRock" ? 1 : 0;
      }
    }
    passableCache = { seed, ice, type, customVersion, grid };
  }
  return passableCache.grid[y * 160 + x] === 1;
}
function robotPassable(blocked: Set<number>, x: number, y: number): boolean {
  const type = getWorldType();
  if (x < 0 || y < 0 || x >= worldWidthFor(type) || y >= worldHeightFor(type)) return false;
  if (blocked.has(nkey(x, y))) return false;
  return terrainPassable(x, y);
}
/** Casa do robozinho em cada mundo (perto do spawn). */
function robotHome(s: GameState, index: number): { x: number; y: number } {
  if (s.worldType === "classic" || s.worldType === "cave") {
    return { x: ROBOT_HOME.x + (index % 2) * 1.2, y: ROBOT_HOME.y + Math.floor(index / 2) * 1.2 };
  }
  const spawn = spawnFor(s.worldType);
  return { x: spawn.x + 1 + (index % 2) * 1.2, y: spawn.y + 2 + Math.floor(index / 2) * 1.2 };
}

/** Light A* between cells; capped expansions, straight-line fallback. */
function robotPath(s: GameState, from: { x: number; y: number }, to: { x: number; y: number }): Array<{ x: number; y: number }> {
  const start = { x: Math.floor(from.x), y: Math.floor(from.y) };
  if (start.x === to.x && start.y === to.y) return [];
  // Very long trips trundle straight (robots have no collision; the
  // path only keeps them from visually crossing buildings). A cross-map
  // A* in a dense factory was a frame hitch all by itself.
  if (Math.abs(to.x - start.x) + Math.abs(to.y - start.y) > 55) return [to];
  const blocked = new Set<number>();
  for (const b of s.buildings) for (const cell of buildingCells(b)) blocked.add(nkey(cell.x, cell.y));
  blocked.delete(nkey(start.x, start.y));
  if (!robotPassable(blocked, to.x, to.y)) return [to];
  // binary heap by f: the old linear scan + splice was O(n^2) and a
  // cross-map robot trip could eat several ms in one frame
  const heap: Array<{ x: number; y: number; f: number }> = [{ ...start, f: 0 }];
  const heapPush = (node: { x: number; y: number; f: number }) => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((heap[parent]?.f ?? Infinity) <= (heap[i]?.f ?? Infinity)) break;
      const tmp = heap[parent]!;
      heap[parent] = heap[i]!;
      heap[i] = tmp;
      i = parent;
    }
  };
  const heapPop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < heap.length && (heap[l]?.f ?? Infinity) < (heap[smallest]?.f ?? Infinity)) smallest = l;
        if (r < heap.length && (heap[r]?.f ?? Infinity) < (heap[smallest]?.f ?? Infinity)) smallest = r;
        if (smallest === i) break;
        const tmp = heap[smallest]!;
        heap[smallest] = heap[i]!;
        heap[i] = tmp;
        i = smallest;
      }
    }
    return top;
  };
  const came = new Map<number, number>();
  const gScore = new Map<number, number>([[nkey(start.x, start.y), 0]]);
  const closed = new Set<number>();
  let expansions = 0;
  while (heap.length && expansions < 3000) {
    const cur = heapPop();
    const ck = nkey(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    expansions += 1;
    if (cur.x === to.x && cur.y === to.y) {
      const path: Array<{ x: number; y: number }> = [];
      let k = ck;
      while (k !== nkey(start.x, start.y)) {
        path.push({ x: nkeyX(k), y: nkeyY(k) });
        k = came.get(k) ?? nkey(start.x, start.y);
      }
      return path.reverse();
    }
    const g = gScore.get(ck) ?? 0;
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR_VEC[d] ?? [0, 0];
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!robotPassable(blocked, nx, ny)) continue;
      const nk = nkey(nx, ny);
      if (closed.has(nk)) continue;
      const ng = g + 1;
      if (ng < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, ng);
        came.set(nk, ck);
        heapPush({ x: nx, y: ny, f: ng + Math.abs(to.x - nx) + Math.abs(to.y - ny) });
      }
    }
  }
  return [to]; // no path found: trundle straight (no complex collision)
}

/** Nearest free cell beside a building footprint, for the robot to stand. */
function robotStandCell(s: GameState, robot: Robot, b: Building): { x: number; y: number } {
  // only the ≤8 candidate cells need checking — building a blocked set
  // of every building in the world for each call was pure overhead
  const blockedAt = (x: number, y: number) =>
    s.buildings.some((o) => {
      const size = o.kind === "silo" || o.kind === "bigTank" ? 2 : 1;
      return x >= o.x && x < o.x + size && y >= o.y && y < o.y + size;
    });
  const own = new Set(buildingCells(b).map((c) => nkey(c.x, c.y)));
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (const cell of buildingCells(b)) {
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR_VEC[d] ?? [0, 0];
      const nx = cell.x + dx;
      const ny = cell.y + dy;
      const lim = getWorldType() === "cave" ? 112 : 160;
      if (own.has(nkey(nx, ny)) || nx < 0 || ny < 0 || nx >= lim || ny >= lim || blockedAt(nx, ny)) continue;
      if (!terrainPassable(nx, ny)) continue;
      const dist = Math.hypot(nx + 0.5 - robot.x, ny + 0.5 - robot.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x: nx, y: ny };
      }
    }
  }
  if (best) return best;
  const c = buildingCenter(b);
  return { x: Math.floor(c.x), y: Math.floor(c.y) };
}

function robotStorageSpace(b: Building): number {
  if (b.kind === "silo") return Math.max(0, SILO_CAPACITY - totalOf(b.storage));
  return Infinity;
}
function isRobotStorage(b: Building): boolean {
  return b.kind === "chest" || b.kind === "storageTerminal" || b.kind === "silo";
}

function robotReset(robot: Robot, scan = 0.4): void {
  robot.phase = "idle";
  robot.task = null;
  robot.sourceId = null;
  robot.targetId = null;
  robot.path = [];
  robot.scan = scan;
}

function robotFindTask(s: GameState, robot: Robot): void {
  // parked (switched-off) robots hold no claim: their targets are free again
  const takenTargets = new Set<number>();
  const takenSources = new Set<number>();
  for (const r of s.robots) {
    if (r.id === robot.id || !s.robotEnabled || r.enabled === false || r.phase === "returnHome") continue;
    if (r.targetId !== null) takenTargets.add(r.targetId);
    if (r.sourceId !== null) takenSources.add(r.sourceId);
  }
  const dist2To = (b: Building) => {
    const c = buildingCenter(b);
    const dx = c.x - robot.x;
    const dy = c.y - robot.y;
    return dx * dx + dy * dy;
  };
  // One pass over the world collects everything the scan needs. The old
  // version filtered + sorted every building once per hungry generator
  // (and again for its fuel source) — in a big factory a single robot
  // scan could eat several milliseconds and stutter the frame.
  const fuelItems = new Set<ItemId>();
  for (const f of Object.values(ROBOT_FUEL)) if (f) fuelItems.add(f.item);
  const nearestSourceByItem = new Map<ItemId, { b: Building; d: number }>();
  let nearestDest: { b: Building; d: number } | null = null;
  const hungry: Array<{ b: Building; d: number }> = [];
  let nearestFull: { b: Building; d: number } | null = null;
  const COLLECT_KINDS: BuildingKind[] = ["miner", "furnace", "constructor", "assembler", "advancedAssembler", "particleAccelerator", "refinery", "nuclearReactor", "crusher", "arcFurnace"];
  for (const b of s.buildings) {
    if (isRobotStorage(b)) {
      const d = dist2To(b);
      if (robotStorageSpace(b) > 0 && (!nearestDest || d < nearestDest.d)) nearestDest = { b, d };
      for (const item of fuelItems) {
        if ((b.storage[item] ?? 0) > 0) {
          const cur = nearestSourceByItem.get(item);
          if (!cur || d < cur.d) nearestSourceByItem.set(item, { b, d });
        }
      }
    }
    const fuel = ROBOT_FUEL[b.kind];
    if (b.off) {
      // switched off: robot neither feeds it nor empties it
    } else if (fuel && b.fuel <= 2 && !takenTargets.has(b.id)) {
      hungry.push({ b, d: dist2To(b) });
    } else if (
      COLLECT_KINDS.includes(b.kind) && !takenSources.has(b.id) &&
      (totalOf(b.output) >= 8 || b.state === "saída cheia") && totalOf(b.output) > 0
    ) {
      const d = dist2To(b);
      if (!nearestFull || d < nearestFull.d) nearestFull = { b, d };
    }
  }
  // 1) hungry generator (nearest first, as before)
  hungry.sort((a, b) => a.d - b.d);
  for (const { b: gen } of hungry) {
    const fuel = ROBOT_FUEL[gen.kind]!;
    const source = nearestSourceByItem.get(fuel.item)?.b;
    // fuel always comes from real storage (chest/silo/central), in
    // creative too: cutting the supply must really stop the
    // generator — the robot never conjures fuel from nothing
    if (!source) continue;
    robot.task = "fuel";
    robot.carryItem = fuel.item;
    robot.carryCount = 0;
    robot.targetId = gen.id;
    if (source) {
      robot.sourceId = source.id;
      robot.phase = "toSource";
      robot.path = robotPath(s, robot, robotStandCell(s, robot, source));
    } else {
      // straight from the player's stock (creative: stock untouched)
      const want = Math.min(5, fuel.cap - gen.fuel);
      const take = s.creative ? want : Math.min(want, s.inventory[fuel.item] ?? 0);
      if (take <= 0) continue;
      if (!s.creative) s.inventory[fuel.item] = (s.inventory[fuel.item] ?? 0) - take;
      robot.carryCount = take;
      robot.sourceId = null;
      robot.phase = "toTarget";
      robot.path = robotPath(s, robot, robotStandCell(s, robot, gen));
    }
    return;
  }
  // 2) full machine output -> storage
  if (nearestFull) {
    const machine = nearestFull.b;
    const dest = nearestDest?.b;
    robot.task = "collect";
    robot.carryItem = null;
    robot.carryCount = 0;
    robot.sourceId = machine.id;
    robot.targetId = dest ? dest.id : null;
    robot.phase = "toSource";
    robot.path = robotPath(s, robot, robotStandCell(s, robot, machine));
    return;
  }
  robot.scan = 1;
}

function robotArrive(s: GameState, ev: SimEvents, robot: Robot): void {
  if (robot.phase === "toSource") {
    const source = robot.sourceId !== null ? buildingById(s, robot.sourceId) : undefined;
    if (!source) { robotReset(robot); return; }
    if (robot.task === "fuel" && robot.carryItem) {
      const target = robot.targetId !== null ? buildingById(s, robot.targetId) : undefined;
      const fuel = target ? ROBOT_FUEL[target.kind] : undefined;
      const want = Math.min(5, fuel && target ? fuel.cap - target.fuel : 5);
      const take = Math.min(want, source.storage[robot.carryItem] ?? 0);
      if (take <= 0) { robotReset(robot); return; }
      source.storage[robot.carryItem] = (source.storage[robot.carryItem] ?? 0) - take;
      robot.carryCount = take;
    } else if (robot.task === "collect") {
      const item = firstItem(source.output);
      if (!item) { robotReset(robot); return; }
      const take = Math.min(10, source.output[item] ?? 0);
      source.output[item] = (source.output[item] ?? 0) - take;
      robot.carryItem = item;
      robot.carryCount = take;
    } else {
      robotReset(robot);
      return;
    }
    const target = robot.targetId !== null ? buildingById(s, robot.targetId) : undefined;
    robot.phase = "toTarget";
    robot.path = target
      ? robotPath(s, robot, robotStandCell(s, robot, target))
      : robotPath(s, robot, { x: Math.floor(robotHome(s, 0).x), y: Math.floor(robotHome(s, 0).y) });
    return;
  }
  if (robot.phase === "toTarget") {
    const item = robot.carryItem;
    if (item && robot.carryCount > 0) {
      const target = robot.targetId !== null ? buildingById(s, robot.targetId) : undefined;
      let left = robot.carryCount;
      if (target && robot.task === "fuel") {
        const fuel = ROBOT_FUEL[target.kind];
        const add = Math.min(left, fuel ? fuel.cap - target.fuel : left);
        target.fuel += Math.max(0, add);
        left -= Math.max(0, add);
      } else if (target && isRobotStorage(target)) {
        const add = Math.min(left, robotStorageSpace(target));
        target.storage[item] = (target.storage[item] ?? 0) + add;
        left -= add;
        if (add > 0) ev.onStore(item);
      }
      if (left > 0) {
        // leftovers go back to the player's stock (direct: creative-safe)
        s.inventory[item] = (s.inventory[item] ?? 0) + left;
        s.inventoryCoal = s.inventory.coal ?? 0;
      }
      s.robotDeliveries += 1;
      ev.onRobotDeliver?.();
    }
    robot.carryItem = null;
    robot.carryCount = 0;
    robotReset(robot, 0.3);
    return;
  }
  robotReset(robot, 0.8);
}

function tickRobots(s: GameState, ev: SimEvents, dt: number): void {
  while (s.robots.length < robotLimit(s)) {
    const robot = makeRobot(s.nextId++, s.robots.length);
    if (s.worldType !== "classic" && s.worldType !== "cave") {
      const home = robotHome(s, s.robots.length);
      robot.x = home.x;
      robot.y = home.y;
    }
    s.robots.push(robot);
  }
  s.robots.forEach((robot, slot) => {
    const active = s.robotEnabled && robot.enabled !== false;
    if (!active) {
      // switched off (general or individual): trundle back to its home
      // corner by the base and park there, cargo kept; the interrupted
      // task resumes when switched back on
      if (robot.phase !== "returnHome") {
        robot.resumePhase = robot.phase;
        robot.phase = "returnHome";
        const home = robotHome(s, slot);
        robot.path = robotPath(s, robot, { x: Math.floor(home.x), y: Math.floor(home.y) });
      }
    } else if (robot.phase === "returnHome") {
      // switched back on: resume the interrupted task from wherever it parked
      robot.phase = robot.resumePhase ?? "idle";
      robot.resumePhase = undefined;
      if (robot.phase === "idle") {
        robot.path = [];
        robot.scan = Math.min(robot.scan, 0.3);
      } else {
        const buildingId = robot.phase === "toSource" ? robot.sourceId : robot.targetId;
        const building = buildingId !== null ? buildingById(s, buildingId) : undefined;
        robot.path = building
          ? robotPath(s, robot, robotStandCell(s, robot, building))
          : robot.phase === "toTarget"
            ? robotPath(s, robot, { x: Math.floor(robotHome(s, 0).x), y: Math.floor(robotHome(s, 0).y) })
            : []; // source gone: robotArrive resets cleanly
      }
    }
    if (robot.phase === "idle") {
      if (active) {
        robot.scan -= dt;
        if (robot.scan <= 0) robotFindTask(s, robot);
      }
      return;
    }
    const next = robot.path[0];
    if (!next) {
      if (robot.phase !== "returnHome") robotArrive(s, ev, robot);
      return; // parked at home
    }
    const tx = next.x + 0.5;
    const ty = next.y + 0.5;
    const dist = Math.hypot(tx - robot.x, ty - robot.y);
    const step = ROBOT_SPEED * dt;
    if (dist <= step) {
      robot.x = tx;
      robot.y = ty;
      robot.path.shift();
      if (!robot.path.length && robot.phase !== "returnHome") robotArrive(s, ev, robot);
    } else {
      robot.x += ((tx - robot.x) / dist) * step;
      robot.y += ((ty - robot.y) / dist) * step;
    }
  });
}


/** Lua: raios cósmicos de tempos em tempos + contagem do reinício. */
function tickCosmic(s: GameState, ev: SimEvents, dt: number): void {
  for (const b of s.buildings) {
    if ((b.zapLeft ?? 0) > 0) {
      b.zapLeft = Math.max(0, (b.zapLeft ?? 0) - dt);
      if (b.zapLeft <= 0) b.zapLeft = undefined;
    }
  }
  if (s.worldType !== "moon") return;
  if (s.cosmicNextAt === undefined) s.cosmicNextAt = s.playSeconds + 75 + Math.random() * 45;
  if (s.playSeconds < s.cosmicNextAt) return;
  s.cosmicNextAt = s.playSeconds + 60 + Math.random() * 50;
  const strike = cosmicRayStrike(s);
  if (strike) {
    const c = { x: strike.target.x + 0.5, y: strike.target.y + 0.5 };
    ev.onCosmicRay?.(c.x, c.y, strike.blocked);
  }
}

// ---------- gentle weather: atmosphere only, never touches production ----------
// Clear spells alternate with light rain or a breeze. The sky is part of the
// save; switching weather off in settings just renders/sounds clear.
function tickWeather(s: GameState): void {
  if (s.worldType === "cave" || s.worldType === "moon") {
    // cavernas/lua: sem chuva, sem vento — ar parado (na Lua, vácuo)
    if (s.weather.kind !== "clear") s.weather = { kind: "clear", until: s.playSeconds + 3600, intensity: 0 };
    return;
  }
  if (s.worldType === "beach" && s.playSeconds >= s.weather.until) {
    // praia: brisa do mar frequente (a turbina agradece), chuva leve rara
    const roll = Math.random();
    if (s.weather.kind === "clear" && roll < 0.55) {
      s.weather = { kind: "wind", until: s.playSeconds + 60 + Math.random() * 70, intensity: 0.45 + Math.random() * 0.5 };
    } else if (s.weather.kind === "clear" && roll < 0.68) {
      s.weather = { kind: "rain", until: s.playSeconds + 35 + Math.random() * 40, intensity: 0.4 + Math.random() * 0.35 };
    } else {
      s.weather = { kind: "clear", until: s.playSeconds + 60 + Math.random() * 110, intensity: 0 };
    }
    return;
  }
  if (s.playSeconds < s.weather.until) return;
  const roll = Math.random();
  if (s.weather.kind !== "clear" || roll < 0.55) {
    s.weather = { kind: "clear", until: s.playSeconds + 100 + Math.random() * 160, intensity: 0 };
  } else if (roll < 0.8) {
    s.weather = { kind: "rain", until: s.playSeconds + 45 + Math.random() * 50, intensity: 0.45 + Math.random() * 0.4 };
  } else {
    s.weather = { kind: "wind", until: s.playSeconds + 40 + Math.random() * 45, intensity: 0.4 + Math.random() * 0.45 };
  }
}

// ---------- barcos: carga navegando entre portos (Praia/mapa próprio) ----------

/** Células de água onde um barco pode navegar/atracar. */
function boatWaterAt(x: number, y: number): boolean {
  return isOceanAt(x, y);
}
/** Célula de atracação de um porto: a água encostada nele (ou ele mesmo,
 *  se o píer estiver dentro do oceano). */
export function portDockCell(port: Building): { x: number; y: number } | null {
  if (boatWaterAt(port.x, port.y)) return { x: port.x, y: port.y };
  for (const [dx, dy] of DIR_VEC) {
    const x = port.x + dx;
    const y = port.y + dy;
    if (boatWaterAt(x, y)) return { x, y };
  }
  return null;
}
/** Rota BFS sobre o oceano entre duas células de atracação. */
function boatRoute(from: { x: number; y: number }, to: { x: number; y: number }): Array<{ x: number; y: number }> | null {
  if (from.x === to.x && from.y === to.y) return [];
  const w = worldWidthFor(getWorldType());
  const h = worldHeightFor(getWorldType());
  const prev = new Map<number, number>();
  const queue: Array<{ x: number; y: number }> = [from];
  prev.set(from.y * 1000 + from.x, -1);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    for (const [dx, dy] of DIR_VEC) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const k = ny * 1000 + nx;
      if (prev.has(k)) continue;
      if (!(nx === to.x && ny === to.y) && !boatWaterAt(nx, ny)) continue;
      prev.set(k, cur.y * 1000 + cur.x);
      if (nx === to.x && ny === to.y) {
        const path: Array<{ x: number; y: number }> = [];
        let ck = k;
        while (ck !== -1 && ck !== from.y * 1000 + from.x) {
          path.push({ x: (ck % 1000) + 0.5, y: Math.floor(ck / 1000) + 0.5 });
          ck = prev.get(ck) ?? -1;
        }
        path.reverse();
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}
const BOAT_SPEED = 4.5; // células/s, calmo e relaxante
/** Barcos: como o trem, mas navegando. Carrega no porto de Carga (até
 *  40, um item por vez, conservado), navega pelo oceano até um porto de
 *  Descarga com espaço, descarrega e volta. Sem rota/sem porto, espera
 *  atracado — nunca perde carga. */
function tickBoats(s: GameState, ev: SimEvents, dt: number): void {
  if (!s.boats.length) return;
  const ports = s.buildings.filter((b) => b.kind === "port");
  for (const boat of s.boats) {
    // navegando: segue a rota
    if (boat.path.length > 0) {
      let budget = BOAT_SPEED * dt;
      while (budget > 0 && boat.path.length > 0) {
        const target = boat.path[0]!;
        const dx = target.x - boat.x;
        const dy = target.y - boat.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.001) { boat.path.shift(); continue; }
        boat.angle = Math.atan2(dy, dx);
        const step = Math.min(budget, dist);
        boat.x += (dx / dist) * step;
        boat.y += (dy / dist) * step;
        budget -= step;
        if (step >= dist - 0.001) boat.path.shift();
      }
      boat.speed = BOAT_SPEED;
      if (boat.path.length === 0) boat.wait = 0;
      continue;
    }
    boat.speed = 0;
    const port = ports.find((b) => b.id === boat.portId) ?? null;
    if (!port) {
      // porto demolido com o barco fora: fica ancorado onde está
      boat.portId = null;
      continue;
    }
    boat.wait += dt;
    const dock = portDockCell(port);
    if (dock) {
      boat.x = dock.x + 0.5;
      boat.y = dock.y + 0.5;
    }
    const carrying = boat.cargoCount;
    if (port.portMode === "unload" && carrying > 0 && boat.cargoItem) {
      // descarrega um item a cada 0,25s, se couber no porto
      if (boat.wait >= 0.25 && totalOf(port.storage) < PORT_CAPACITY) {
        port.storage[boat.cargoItem] = (port.storage[boat.cargoItem] ?? 0) + 1;
        boat.cargoCount -= 1;
        if (boat.cargoCount <= 0) {
          boat.cargoItem = null;
          boat.cargoCount = 0;
          s.boatDeliveries += 1;
        }
        boat.wait = 0;
      }
      continue;
    }
    if (port.portMode !== "unload" && carrying < BOAT_CAPACITY) {
      // carrega um item a cada 0,25s (mesmo item da carga atual)
      const item = boat.cargoItem ?? firstItem(port.storage);
      if (item && (port.storage[item] ?? 0) > 0 && boat.wait >= 0.25) {
        port.storage[item] = (port.storage[item] ?? 0) - 1;
        boat.cargoItem = item;
        boat.cargoCount += 1;
        boat.wait = 0;
        continue;
      }
      // nada para carregar agora: espera atracado (a menos que já
      // tenha carga e o porto esvaziou — aí parte com o que tem)
      if (carrying === 0) continue;
      if (item && (port.storage[item] ?? 0) > 0) continue;
    }
    if (carrying === 0) {
      // vazio num porto de Descarga: volta para um porto de Carga
      if (port.portMode !== "unload") continue;
      const target = ports
        .filter((b) => b.id !== port.id && b.portMode !== "unload")
        .sort((a, b) => Math.hypot(a.x - port.x, a.y - port.y) - Math.hypot(b.x - port.x, b.y - port.y))[0];
      if (!target) continue;
      const from = portDockCell(port);
      const to = portDockCell(target);
      if (!from || !to) continue;
      const route = boatRoute(from, to);
      if (!route) continue;
      boat.path = route;
      boat.portId = target.id;
      boat.wait = 0;
      ev.onBoatDepart?.(boat.x, boat.y);
      continue;
    }
    // com carga: parte para o porto de Descarga mais perto com espaço
    const target = ports
      .filter((b) => b.id !== port.id && b.portMode === "unload" && totalOf(b.storage) + carrying <= PORT_CAPACITY)
      .sort((a, b) => Math.hypot(a.x - port.x, a.y - port.y) - Math.hypot(b.x - port.x, b.y - port.y))[0];
    if (!target) continue;
    const from = portDockCell(port);
    const to = portDockCell(target);
    if (!from || !to) continue;
    const route = boatRoute(from, to);
    if (!route) continue;
    boat.path = route;
    boat.portId = target.id;
    boat.wait = 0;
    ev.onBoatDepart?.(boat.x, boat.y);
  }
}

// ---------- railway: trains shuttle cargo between stations ----------
// A load station collects items from belts into its storage; the train
// (bought at a station) loads up to TRAIN_CAPACITY of one item type, paths
// over connected rail cells to the nearest unload station, delivers into
// its storage (which feeds belts out of its arrow), then returns empty to
// the nearest load station. Items are conserved at every step; a broken
// line just makes the train wait and retry — nothing is lost.

const TRAIN_SPEED = 6; // cells/s
const TRAIN_DOCK_TIME = 1.4; // seconds loading/unloading at a station

/** Station buffer: unload stations feed belts out of the arrow side. */
function tickPort(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number): void {
  const stored = totalOf(b.storage);
  const boatHere = s.boats.some((boat) => boat.portId === b.id && boat.path.length === 0);
  b.state = b.portMode === "unload"
    ? `descarga · ${stored}/${PORT_CAPACITY}${boatHere ? " · barco no porto" : ""}`
    : `carga · ${stored}/${PORT_CAPACITY}${boatHere ? " · barco no porto" : ""}`;
  if (b.portMode !== "unload") return;
  b.progress += dt;
  if (b.progress < 0.4) return;
  const item = firstItem(b.storage);
  if (!item) { b.progress = 0; return; }
  const [dx, dy] = DIR_VEC[b.dir] ?? [1, 0];
  if (pushTo(s, ev, idx, item, b.x + dx, b.y + dy, b.dir)) {
    b.storage[item] = (b.storage[item] ?? 0) - 1;
    b.progress = 0;
  }
}

function tickStation(s: GameState, ev: SimEvents, idx: Index, b: Building, dt: number): void {
  const stored = totalOf(b.storage);
  b.state = b.trainMode === "unload"
    ? `descarga · ${stored}/${STATION_CAPACITY}`
    : `carga · ${stored}/${STATION_CAPACITY}`;
  if (b.trainMode !== "unload") return;
  b.progress += dt;
  if (b.progress < 0.4) return;
  const item = firstItem(b.storage);
  if (!item) { b.progress = 0; return; }
  const [dx, dy] = DIR_VEC[b.dir] ?? [1, 0];
  if (pushTo(s, ev, idx, item, b.x + dx, b.y + dy, b.dir)) {
    b.storage[item] = (b.storage[item] ?? 0) - 1;
    b.progress = 0;
  }
}

/** Rail cells touching a station (where a train docks). */
function stationRailCells(s: GameState, station: Building): Array<{ x: number; y: number }> {
  const rails = new Set(s.rails.map((r) => nkey(r.x, r.y)));
  const cells: Array<{ x: number; y: number }> = [];
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIR_VEC[d] ?? [0, 0];
    const x = station.x + dx;
    const y = station.y + dy;
    if (rails.has(nkey(x, y))) cells.push({ x, y });
  }
  return cells;
}

/** BFS over rail cells; returns the path (excluding the start cell). */
function railPath(
  s: GameState,
  from: { x: number; y: number },
  targets: Array<{ x: number; y: number }>,
): Array<{ x: number; y: number }> | null {
  const rails = new Set(s.rails.map((r) => nkey(r.x, r.y)));
  const targetKeys = new Set(targets.map((c) => nkey(c.x, c.y)));
  if (targetKeys.has(nkey(from.x, from.y))) return [];
  if (!rails.has(nkey(from.x, from.y))) return null;
  const came = new Map<number, number>();
  const queue: Array<{ x: number; y: number }> = [from];
  const seen = new Set<number>([nkey(from.x, from.y)]);
  let queueHead = 0;
  while (queueHead < queue.length) {
    const cur = queue[queueHead++]!;
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIR_VEC[d] ?? [0, 0];
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nk = nkey(nx, ny);
      if (seen.has(nk) || !rails.has(nk)) continue;
      seen.add(nk);
      came.set(nk, nkey(cur.x, cur.y));
      if (targetKeys.has(nk)) {
        const path: Array<{ x: number; y: number }> = [];
        let k = nk;
        while (k !== nkey(from.x, from.y)) {
          path.push({ x: nkeyX(k), y: nkeyY(k) });
          k = came.get(k) ?? nkey(from.x, from.y);
        }
        return path.reverse();
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Pick the nearest reachable station of the wanted mode and route to it. */
function trainRoute(s: GameState, ev: SimEvents, train: Train): boolean {
  const wantMode = train.cargoCount > 0 ? "unload" : "load";
  const from = { x: Math.floor(train.x), y: Math.floor(train.y) };
  const useful = (b: Building) =>
    wantMode === "load" ? totalOf(b.storage) > 0 : totalOf(b.storage) < STATION_CAPACITY;
  const stations = s.buildings
    .filter((b) => b.kind === "trainStation" && (b.trainMode ?? "load") === wantMode)
    .sort((a, b) =>
      Number(useful(b)) - Number(useful(a)) ||
      Math.hypot(a.x + 0.5 - train.x, a.y + 0.5 - train.y) -
      Math.hypot(b.x + 0.5 - train.x, b.y + 0.5 - train.y));
  for (const station of stations) {
    const dockCells = stationRailCells(s, station);
    if (!dockCells.length) continue;
    const path = railPath(s, from, dockCells);
    if (path === null) continue;
    train.stationId = station.id;
    train.path = path;
    train.phase = path.length ? "travel" : wantMode === "load" ? "loading" : "unloading";
    train.wait = TRAIN_DOCK_TIME;
    if (path.length) ev.onTrainDepart?.(train.x, train.y);
    return true;
  }
  return false;
}

function tickTrains(s: GameState, ev: SimEvents, dt: number): void {
  for (const train of s.trains) {
    train.speed = 0;
    if (train.phase === "idle") {
      train.wait -= dt;
      if (train.wait > 0) continue;
      if (!trainRoute(s, ev, train)) train.wait = 1.5; // no line yet: retry calmly
      continue;
    }
    if (train.phase === "loading" || train.phase === "unloading") {
      train.wait -= dt;
      if (train.wait > 0) continue;
      const station = train.stationId !== null ? buildingById(s, train.stationId) : undefined;
      if (station && train.phase === "loading" && train.cargoCount === 0) {
        const item = firstItem(station.storage);
        if (item) {
          const take = Math.min(TRAIN_CAPACITY, station.storage[item] ?? 0);
          station.storage[item] = (station.storage[item] ?? 0) - take;
          train.cargoItem = item;
          train.cargoCount = take;
        }
      } else if (station && train.phase === "unloading" && train.cargoItem && train.cargoCount > 0) {
        const space = Math.max(0, STATION_CAPACITY - totalOf(station.storage));
        const give = Math.min(space, train.cargoCount);
        if (give > 0) {
          station.storage[train.cargoItem] = (station.storage[train.cargoItem] ?? 0) + give;
          train.cargoCount -= give;
          ev.onStore(train.cargoItem);
        }
        if (train.cargoCount > 0) {
          train.wait = 2; // station full: wait with the cargo aboard
          continue;
        }
        train.cargoItem = null;
      }
      train.phase = "idle";
      train.wait = 0.2;
      continue;
    }
    // travel along the rail path
    const next = train.path[0];
    if (!next) {
      const station = train.stationId !== null ? buildingById(s, train.stationId) : undefined;
      train.phase = station && (station.trainMode ?? "load") === "unload" ? "unloading" : "loading";
      train.wait = TRAIN_DOCK_TIME;
      continue;
    }
    const tx = next.x + 0.5;
    const ty = next.y + 0.5;
    const dist = Math.hypot(tx - train.x, ty - train.y);
    const step = TRAIN_SPEED * dt;
    train.speed = TRAIN_SPEED;
    if (dist > 0.001) train.angle = Math.atan2(ty - train.y, tx - train.x);
    if (dist <= step) {
      train.x = tx;
      train.y = ty;
      train.path.shift();
      if (!train.path.length) {
        const station = train.stationId !== null ? buildingById(s, train.stationId) : undefined;
        train.phase = station && (station.trainMode ?? "load") === "unload" ? "unloading" : "loading";
        train.wait = TRAIN_DOCK_TIME;
        train.speed = 0;
      }
    } else {
      train.x += ((tx - train.x) / dist) * step;
      train.y += ((ty - train.y) / dist) * step;
    }
  }
}

/**
 * Simulation budget: buildings/belts/pipes near the camera tick every frame;
 * everything farther accumulates and ticks in one batch every 0.25s with the
 * full elapsed dt (splitter/merger push repeatedly, belts sub-step), so a
 * huge world costs roughly the visible area — production far away is real,
 * just coarser. Items and oil are conserved in both paths.
 */
export function tick(s: GameState, ev: SimEvents, dt: number): void {
  if (dt <= 0) return;
  setActiveWorld(s);
  s.playSeconds += dt;
  const home = s.worldType === "cave" ? { x: 16.5, y: 16.5 } : { x: 8.5, y: 8.5 };
  const explore = Math.hypot(s.camera.x - home.x, s.camera.y - home.y);
  if (explore > s.maxExplore) s.maxExplore = explore;
  if (s.fixDay) {
    const target = 0.42;
    let diff = target - s.dayTime;
    if (diff > 0.5) diff -= 1;
    if (diff < -0.5) diff += 1;
    s.dayTime = (s.dayTime + Math.max(-dt / 20, Math.min(dt / 20, diff)) + 1) % 1;
  } else {
    s.dayTime = (s.dayTime + dt / DAY_LENGTH) % 1;
  }
  // diminishing returns per type (4th = 50%, 5th = 25%, …), decided
  // before any generator burns so reduced units consume proportionally
  const yields = generatorYieldMap(s);
  for (const b of s.buildings) {
    if (!b.off && (b.kind === "generator" || b.kind === "fuelGenerator" || b.kind === "fusionReactor" || b.kind === "voidGenerator")) tickGenerator(b, dt, yields.get(b.id));
  }
  // separate wired networks: each balances on its own (overload, if any,
  // slows only that network); unconnected machines simply don't run
  const nets = computePowerNetworks(s);
  const powerOf = (b: Building) =>
    nets.byBuilding.get(b.id) ?? { networkId: null, connected: false, factor: 0 };
  const byId = new Map<number, Building>();
  for (const b of s.buildings) byId.set(b.id, b);
  for (const net of nets.networks) {
    // storage of this network (batteries + accumulators), like real
    // batteries: charge from surplus, deliver on deficit, shared
    // across units in proportion to their rates. Each tier wastes a
    // little energy going in and coming out (N1 most, N3 least), and
    // forcing the discharge near the maximum wastes a little extra —
    // a gentle draw from the network is the efficient one. Charge and
    // discharge are mutually exclusive per network, so the balance
    // never oscillates.
    const storages = net.storageIds
      .map((id) => byId.get(id))
      .filter((b): b is Building => Boolean(b));
    if (storages.length) {
      const surplus = net.capacity - net.discharge - net.demand;
      if (surplus > 0) {
        chargeStorageUnits(storages, surplus, dt);
      } else if (net.discharge > 0) {
        dischargeStorageUnits(storages, net.discharge, dt);
      }
    }
    for (const poleId of net.poleIds) {
      const pole = byId.get(poleId);
      if (pole) {
        pole.state = net.generatorIds.length
          ? `rede ${net.id} · ${Math.round(net.capacity)}/${Math.round(net.demand)} MW`
          : `rede ${net.id} · sem gerador`;
      }
    }
  }
  const idx = buildIndex(s);
  const cx = s.camera.x;
  const cy = s.camera.y;
  // Near radius follows the zoom: zoomed in, everything on screen ticks
  // every frame; at whole-map zoom (cell < 7) the far batch step moves
  // an item by a fraction of a pixel, so a tighter near box keeps the
  // frame light without any visible judder. Production far away is
  // conserved either way — it just batches in 0.25s steps.
  const nearR = s.camera.cell < 7
    ? 30
    : Math.min(NEAR_RADIUS, Math.max(26, 350 / s.camera.cell + 6));
  const near = (x: number, y: number) => Math.abs(x - cx) <= nearR && Math.abs(y - cy) <= nearR;
  const far = (x: number, y: number) => !near(x, y);

  const tickOne = (b: Building, stepDt: number) => {
    const bp = powerOf(b);
    tickBuilding(s, ev, idx, b, stepDt, bp.factor, bp.connected ? "sem energia" : "sem ligação", yields);
  };
  for (const b of s.buildings) if (near(b.x, b.y)) tickOne(b, dt);
  tickPipes(s, idx, dt, near);
  tickBelts(s, ev, idx, dt, 1, near); // belts draw no power; cables are for machines
  tickDrones(s, ev, idx, dt, powerOf);
  tickRobots(s, ev, dt);
  tickTrains(s, ev, dt);
  tickBoats(s, ev, dt);
  tickWeather(s);
  tickCosmic(s, ev, dt);

  s.farAccum += dt;
  if (s.farAccum >= 0.25) {
    const farDt = s.farAccum;
    s.farAccum = 0;
    for (const b of s.buildings) if (far(b.x, b.y)) tickOne(b, farDt);
    tickPipes(s, idx, farDt, far);
    // sub-step far belts so fast tiers keep their speed in batches
    const steps = Math.max(1, Math.round(farDt / 0.06));
    for (let i = 0; i < steps; i++) tickBelts(s, ev, idx, farDt / steps, 1, far);
  }
}
