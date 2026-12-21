import {it,expect} from "vitest";
import {fileURLToPath} from "node:url";
import {loadWorld} from "@airpg/engine/load";
import type {Model,Request} from "@airpg/dm";
import {record,playback,type Entry} from "../src/tape.js";
import {checkpoint,fordReplay} from "../src/scenarios.js";
import {run} from "../src/runner.js";

const game=loadWorld(fileURLToPath(new URL("../../../content/world",import.meta.url)));
const inactive: Model=async()=>{throw new Error("Unexpected live call");};
const req:Request={system:"test",data:"{}",tool:{name:"test",input_schema:{type:"object"}}};

it("replays all DM stages with the same context and no player calls", async()=>{
  const entries:Entry[]=[];
  const s=checkpoint(game,"ford-replay",7);
  const config={profile:"inventor",turns:3,script:fordReplay} as const;
  let i=0;
  const dm:Model=async r=>{
    if(r.tool.name==="parse") return {intent:[{kind:"attend",choice:"survey_tracks"},{kind:"free"},{kind:"attend",choice:"close_ford"}][i++]};
    if(r.tool.name==="narrate") return {prose:"Response "+i};
    if(r.tool.name==="check") return {consistent:true};
    throw new Error("Unexpected task");
  };
  const initial=await run(game,s,config,inactive,record("dm",dm,e=>entries.push(e)));
  expect(initial.turns.flatMap(t=>t.issues)).toEqual([]);
  expect(entries).toHaveLength(9);
  const tape=playback(JSON.parse(JSON.stringify(entries)));
  const replay=await run(game,JSON.parse(JSON.stringify(s)),config,tape.forRole("player"),tape.forRole("dm"));
  tape.finish();
  expect(JSON.stringify(replay)).toEqual(JSON.stringify(initial));
});

it("fails closed on prompt or role changes, missing calls and trailing calls",async()=>{
  const entries:Entry[]=[];
  await record("dm",async()=>({prose:"test"}),e=>entries.push(e))(req);
  expect(()=>playback(entries).finish()).toThrow(/Unused/);
  await expect(playback([]).forRole("dm")(req)).rejects.toThrow(/changed/);
  await expect(playback(entries).forRole("player")(req)).rejects.toThrow(/changed/);
  const changed=playback(entries);
  await expect(changed.forRole("dm")({...req,data:"new"})).rejects.toThrow(/changed/);
  expect(()=>changed.finish()).toThrow(/changed/);
});
