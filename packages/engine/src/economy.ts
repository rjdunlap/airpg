import { spent } from "./needs.js";
import { toSlotIndex } from "./calendar.js";
import type { Character, GameState, PathDef } from "./types.js";
import type { Emit } from "./relationships.js";
import { maxTier } from "./progression.js";

export interface EconomyState {
  coins: number;
  merits: number;
  items: Record<string, number>;
  lastServiceWeek?: number;
  lastWorkDay?: number;
}

export interface TradeGood {
  id: string;
  name: string;
  currency: "coins" | "merits";
  price: number;
  faction?: string;
}
export interface TaskDef {
  id: string;
  name: string;
  pathId: string;
  minTier: number;
}
export interface EconomyDef {
  serviceReward: number;
  examReward: number;
  workReward: number;
  goods: TradeGood[];
  services: TaskDef[];
  jobs: TaskDef[];
}

export function wallet(c: Character): EconomyState {
  return (c.economy ??= { coins: 0, merits: 0, items: {} });
}
export function enrolled(c: Character) {
  return c.flags.includes("enrolled") && !c.flags.includes("graduated");
}
export function earnedTier(c: Character, pathId: string, minTier: number) {
  return (c.paths[pathId]?.tier ?? 0) >= minTier;
}
export function earnExamMerits(c: Character, def: EconomyDef | undefined, emit: Emit) {
  if (!def || !enrolled(c)) return;
  const e = wallet(c);
  e.merits += def.examReward;
  emit("merits_earned", { reason: "first passed examination", amount: def.examReward, total: e.merits });
}
export function taskAvailable(s: GameState, def: TaskDef, service: boolean) {
  const c = s.player;
  const now = toSlotIndex(s.clock);
  if (!earnedTier(c, def.pathId, def.minTier) || spent(c) || c.injuredSlots > 0) return false;
  if (service) return enrolled(c) && c.economy?.lastServiceWeek !== Math.floor(now / 21);
  return !enrolled(c) && (c.age ?? 0) >= 8 && c.economy?.lastWorkDay !== Math.floor(now / 3);
}
export function doTask(s: GameState, def: EconomyDef, taskId: string, service: boolean, emit: Emit): boolean {
  const task = (service ? def.services : def.jobs).find((t) => t.id === taskId);
  if (!task || !taskAvailable(s, task, service)) return false;
  const c = s.player;
  const e = wallet(c);
  const now = toSlotIndex(s.clock);
  if (service) {
    e.lastServiceWeek = Math.floor(now / 21);
    e.merits += def.serviceReward;
    emit("merits_earned", { reason: task.name, amount: def.serviceReward, total: e.merits });
  } else {
    e.lastWorkDay = Math.floor(now / 3);
    e.coins += def.workReward;
    emit("coins_earned", { reason: task.name, amount: def.workReward, total: e.coins });
  }
  return true;
}
export function quote(s: GameState, good: TradeGood): number | undefined {
  if (
    good.currency === "merits"
      ? !enrolled(s.player)
      : (s.player.age ?? 0) < 8 || (enrolled(s.player) && s.clock.day !== 6)
  )
    return;
  const standing = good.faction ? s.offscreen?.factions[good.faction]?.standing : undefined;
  if (standing !== undefined && standing <= -25) return;
  if (standing !== undefined && standing <= -15) return good.price * 2;
  return good.price;
}
export function buyGood(s: GameState, def: EconomyDef, id: string, emit: Emit): boolean {
  const good = def.goods.find((g) => g.id === id);
  if (!good) return false;
  const price = quote(s, good);
  if (price === undefined || (s.player.economy?.[good.currency] ?? 0) < price) return false;
  const e = wallet(s.player);
  e[good.currency] -= price;
  e.items[id] = (e.items[id] ?? 0) + 1;
  emit("goods_purchased", { itemId: id, currency: good.currency, price });
  return true;
}

const record = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const list = (v: unknown) => (Array.isArray(v) ? v.map(record) : []);
export function compileEconomy(
  raw: unknown,
  paths: Record<string, PathDef>,
  factions: Record<string, unknown>,
  err: (s: string) => void,
): EconomyDef | undefined {
  if (raw === undefined) return;
  const { serviceReward, examReward, workReward, goods, services, jobs } = record(raw);
  if (
    !integer(serviceReward, 1, 20) ||
    !integer(examReward, 1, 30) ||
    !integer(workReward, 1, 10) ||
    !Array.isArray(goods) ||
    !Array.isArray(services) ||
    !Array.isArray(jobs)
  ) {
    err("Invalid economy configuration");
    return;
  }
  const catalog: TradeGood[] = [];
  for (const g of list(goods)) {
    const { id, name, currency, price, faction } = g;
    if (
      typeof id !== "string" ||
      !/^item_[a-z_]+$/.test(id) ||
      catalog.some((row) => row.id === id) ||
      typeof name !== "string" ||
      !name.trim() ||
      (currency !== "coins" && currency !== "merits") ||
      !integer(price, 1, 1000) ||
      (faction !== undefined && (typeof faction !== "string" || !Object.hasOwn(factions, faction)))
    ) {
      err("Invalid trade good " + String(id));
      continue;
    }
    catalog.push({ id, name, currency, price, ...(typeof faction === "string" ? { faction } : {}) });
  }
  const tasks = (raw: unknown): TaskDef[] => {
    const out: TaskDef[] = [];
    for (const t of list(raw)) {
      const { id, name, pathId, minTier } = t;
      if (
        typeof id !== "string" ||
        !/^task_[a-z_]+$/.test(id) ||
        out.some((row) => row.id === id) ||
        typeof name !== "string" ||
        !name.trim() ||
        typeof pathId !== "string" ||
        !Object.hasOwn(paths, pathId) ||
        !integer(minTier, 1, maxTier(paths[pathId]!))
      ) {
        err("Invalid economy task " + String(id));
        continue;
      }
      out.push({ id, name, pathId, minTier });
    }
    return out;
  };
  return { serviceReward, examReward, workReward, goods: catalog, services: tasks(services), jobs: tasks(jobs) };
}
