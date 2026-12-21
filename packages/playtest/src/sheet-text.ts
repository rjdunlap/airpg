import type { PlayerSheet } from "@airpg/engine";

/** The Tally as plain text for the terminal game. */
export function sheetText(t: PlayerSheet): string {
  const lines = [`${t.name}${t.age !== undefined ? ` · Age ${t.age}` : ""}`, t.date];
  if (!t.tallyAwake) return [...lines, "", "The quiet text hasn't woken yet."].join("\n");
  lines.push("", t.stats.map((s) => `${s.label} ${s.grade}`).join("   "));
  lines.push(`Effort today ${"●".repeat(t.effort.current)}${"○".repeat(Math.max(0, t.effort.max - t.effort.current))}${t.injured ? "   Injured" : ""}`);
  if (t.unallocated) lines.push(`${t.unallocated} attribute point(s) to place`);
  if (t.paths.length) {
    lines.push("", "Paths");
    for (const p of t.paths) {
      const bar = "█".repeat(Math.round(p.progress * 10)).padEnd(10, "░");
      lines.push(`  ${p.name.padEnd(28)} Tier ${p.tier}/${p.maxTier}  ${bar}  ${p.nextAt !== undefined ? `${p.steps}/${p.nextAt}` : "complete"}${p.active ? "" : "  (dormant)"}`);
    }
  }
  if (t.classPath) lines.push("", `Class: ${t.classPath.name} (${t.classPath.rank} tier ${t.classPath.tier})`);
  if (t.purse) lines.push(`Purse: ${t.purse.coins} coins, ${t.purse.merits} merits`);
  if (t.people.length) lines.push("", "People you know: " + t.people.map((p) => `${p.name} (${p.attitude})`).join(", "));
  if (t.happening) lines.push("", `Happening now: ${t.happening}`);
  return lines.join("\n");
}
