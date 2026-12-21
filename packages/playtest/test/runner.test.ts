import {it,expect} from "vitest";
import {fileURLToPath} from "node:url";
import {loadWorld} from "@airpg/engine/load";
import type {Model} from "@airpg/dm";
import {grades, publicView, review, run} from "../src/runner.js";
import {checkpoint} from "../src/scenarios.js";
import {meter,luna} from "../src/providers.js";

const game=loadWorld(fileURLToPath(new URL("../../../content/world",import.meta.url)));
const player:Model=async r=> r.tool.name==="feedback" ? {goal:"help",wouldContinue:true}
  : {action:"I stay by the stones.", memory:"Private player goal."};
function model(choice:string):Model {
  return async r=>{
    expect(r.data).not.toContain("Private player goal");
    switch(r.tool.name){
      case "parse":return {intent:{kind:"attend",choice}};
      case "narrate":return {prose:"The cart creaks."};
      case "check":return {consistent:true};
      case "dream":return {recap:"At the cart.",facts:[]};
      default:throw new Error("unexpected DM task");
    }
  };
}
const config={profile:"inventor",turns:2} as const;
it("branches from the same legal checkpoint and sequesters private information", async()=>{
  const state=checkpoint(game,"fair",7);
  const baseline=structuredClone(state);
  expect(state.player.flags).toContain("irregular_reading");
  const spy:Model=async r=>{
    expect(r.data).not.toMatch(/irregular_reading|quiet_choir|portent|rngCalls|narrator_notes/);
    return player(r);
  };
  const a=await run(game,state,config,spy,model("go_to_fair"));
  const b=await run(game,state,config,spy,model("watch_stones"));
  expect(a.stop).toBe("encounter resolved");
  expect(a.final.flags).toContain("met_imogen");
  expect(b.final.flags).not.toContain("met_imogen");
  expect(a.initial).toEqual(b.initial);
  expect(state).toEqual(baseline);
});
it("detects stalled decisions without advancing the clock",async()=>{
  const s=checkpoint(game,"census",7);
  const result=await run(game,s,{...config,turns:10},player,model("wrong"));
  expect(result.stop).toBe("stalled");
  expect(result.turns.at(-1)?.issues).toContain("refused");
  expect(result.final.clock).toEqual(s.clock);
});
it("validates rubric citations and excludes unobserved dimensions",async()=>{
  const result=await run(game,checkpoint(game,"fair",3),config,player,model("watch_stones"));
  const scores={...Object.fromEntries(grades.map(g=>[g,0])),agency:4};
  const reports=await review(result,async()=>({...scores,findings:[]}));
  expect(reports[0]?.score).toBe(80);
  await expect(review(result,async()=>({...scores,findings:[{turn:11}]}))).rejects.toThrow(/nonexistent/);
});
it("charges calls across all roles and stops before exceeding a cap",async()=>{
  const m=meter(async()=>({text:JSON.stringify({intent:{kind:"rest"}}),usage:{input_tokens:4,output_tokens:1}}),{dm:luna,player:luna,reviewer:luna},1);
  await expect(run(game,checkpoint(game,"opening",7),config,player,m.forRole("dm"))).rejects.toThrow(/call limit/);
  expect(m.calls).toHaveLength(1);
});
it("shows a fair encounter to the player without serializing private flags",()=>{
  const state=checkpoint(game,"river-crossing",5);
  expect(publicView(game,state).actionsLeft).toBe(2);
  expect(JSON.stringify(publicView(game,state))).not.toContain("doses_delivered");
});

it("catches the pilot's rope/closure mismatch and distinguishes the corrected result",async()=>{
  const state=checkpoint(game,"ford-regression",7);
  const fixedAction="I close the ford with a rope barrier and a clear warning.";
  const wrong=await run(game,state,{...config,turns:1,fixedAction},player,model("rig_line"));
  expect(wrong.turns[0]?.issues).toContain("explicit closure not honored");
  const correct=await run(game,state,{...config,turns:1,fixedAction},player,model("close_ford"));
  expect(correct.turns[0]?.issues).toEqual([]);
  expect(correct.final.flags).toContain("close_ford");
  expect(correct.final.flags).not.toContain("rig_line");
});
