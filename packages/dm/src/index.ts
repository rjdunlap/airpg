import {
  factionWindow,
  relationshipWindow,
  formatWorldDate,
  personalizeWorld,
  toSlotIndex,
  type CompiledWorld,
  type GameState,
} from "@airpg/engine";
import { play, type StreamEvent } from "./loop.js";
import type { Memory, Session } from "./dream.js";
import type { Model } from "./claude.js";

export * from "./claude.js";
export * from "./cards.js";
export * from "./dream.js";
export * from "./loop.js";

/** The host owns save storage. Use one live chat per branch. */
export class Chat {
  private busy = false;
  private closed = false;
  private readonly startingRelationships: Map<string, number>;
  private readonly startingFactions: Map<string, number>;

  constructor(
    private game: CompiledWorld,
    private current: GameState,
    private model: Model,
    private memory: Memory,
    private session: Session,
    private options: { durable?: boolean } = {},
  ) {
    // The family's surname and the player's name are woven into every display string.
    this.game = personalizeWorld(game, current.player);
    this.startingRelationships = new Map(
      relationshipWindow(game.world, current).map((row) => [row.npcId, row.axes.affection]),
    );
    this.startingFactions = new Map(factionWindow(game.world, current).map((row) => [row.id, row.standing]));
  }

  get sessionStatus() {
    const { world } = this.game;
    return {
      header: formatWorldDate(world, this.current.clock, this.current.player),
      relationships: relationshipWindow(world, this.current).map((row) => ({
        ...row,
        affectionChange: row.axes.affection - (this.startingRelationships.get(row.npcId) ?? 0),
      })),
      factions: factionWindow(world, this.current).map((row) => ({
        ...row,
        change: row.standing - (this.startingFactions.get(row.id) ?? row.standing),
      })),
      pending: this.current.pending,
      creations: structuredClone(this.current.creations ?? []),
    };
  }

  get state() {
    return structuredClone(this.current);
  }

  async turn(text: string, revision: number, stream?: (event: StreamEvent) => void) {
    if (this.busy || this.closed) throw new Error("Session unavailable");
    this.busy = true;
    try {
      const reply = await play(
        this.game,
        this.current,
        {
          text,
          revision,
          recall: this.recall(text),
          ...(stream ? { stream } : {}),
        },
        this.model,
      );
      const s = reply.result.state;
      const previous = this.memory.recall(this.session, this.current, "").continuity;
      if (s.revision !== revision) {
        this.memory.archive(this.session, {
          revision: s.revision,
          slot: toSlotIndex(s.clock),
          player: text,
          prose: reply.prose,
          ...((reply.continuity ?? previous) ? { continuity: reply.continuity ?? previous } : {}),
          events: reply.result.events
            .map((e) => e.type)
            .filter((t) => !["portent", "heard", "faction_turn", "npc.social_time", "npc.romance_changed"].includes(t))
            .filter((t, i, all) => all.indexOf(t) === i),
        }, this.options.durable ? s : undefined);
        this.current = structuredClone(s);
      }
      return reply;
    } finally {
      this.busy = false;
    }
  }

  /** Recent turns and the scene record, plus the opening scene while fewer than eight turns have passed. */
  private recall(text: string) {
    const recall = this.memory.recall(this.session, this.current, text);
    const scene = (this.game.world.raw.opening as { first_scene?: { text?: unknown } } | undefined)?.first_scene?.text;
    if ((recall.recent?.length ?? 0) < 8 && typeof scene === "string") recall.opening = scene.trim();
    return recall;
  }

  close() {
    if (this.busy) throw new Error("Finish the current turn first");
    this.closed = true;
    return this.memory.closeSession(this.session, this.current, this.model);
  }
}
