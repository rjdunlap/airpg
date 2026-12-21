import {createHash} from "node:crypto";
import type {Model,Request} from "@airpg/dm";
import type {Role} from "./providers.js";

export type Entry = {role:Role; task:string; digest:string; output:unknown};
function digest(r:Request) {
  return createHash("sha256").update(JSON.stringify([r.system,r.tool,r.data])).digest("hex");
}

// Keep only structured outputs and exact request fingerprints. No credentials,
// provider metadata, raw CLI events or reasoning belong on the tape.
export function record(role:Role, model:Model, append:(entry:Entry)=>void):Model {
  return async request=>{
    const output=await model(request);
    append({role,task:request.tool.name,digest:digest(request),output:structuredClone(output)});
    return output;
  };
}

// No backend, even as a fallback. Some DM failures are converted to fallback
// prose, so assert a complete match again after running the simulation.
export function playback(entries:Entry[]){
  let cursor=0;
  let mismatch="";
  const forRole=(role:Role):Model=>async request=>{
    const next=entries[cursor];
    if(!next || next.role!==role || next.task!==request.tool.name || next.digest!==digest(request)){
      mismatch ||= "Request changed at call "+(cursor+1)+" ("+role+"/"+request.tool.name+")";
      throw new Error(mismatch);
    }
    cursor++;
    return structuredClone(next.output);
  };
  return {forRole,finish(){
    if(mismatch) throw new Error(mismatch);
    if(cursor!==entries.length) throw new Error("Unused recorded calls: "+(entries.length-cursor));
  }};
}
