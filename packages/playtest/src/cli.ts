import {record, playback} from "./tape.js";
import {parseArgs} from "node:util";
import {appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {loadWorld} from "@airpg/engine/load";
import {api,codex,luna,meter} from "./providers.js";
import {profiles,scenarios,branches,checkpoint,fordReplay,type Profile,type Scenario} from "./scenarios.js";
import {review,run,snapshot,type Run} from "./runner.js";

const str={type:"string"} as const;
const {values:v}=parseArgs({args:process.argv.slice(2),options:{
  provider:str,profile:str,scenario:str,turns:str,runs:str,seed:str,campaign:str,review:str,verify:str,
  "dm-model":str,"player-model":str,"review-model":str,"max-calls":str,
  branch:{type:"boolean"},help:{type:"boolean"},
}});
if(v.help){
  console.log("npm run playtest -- [--scenario NAME] [--profile NAME|all] [--turns 3] [--seed 7] [--runs 1] [--branch] [--campaign childhood|full] [--provider codex|api] [--max-calls N] [--review latest|RUN_ID] [--verify latest|RUN_ID]");
  console.log({scenarios:Object.keys(scenarios), profiles:Object.keys(profiles)});
  process.exit(0);
}
function number(value:string|undefined,fallback:number) {
  const n=Number(value??fallback);
  if(!Number.isSafeInteger(n)||n<1) throw new Error("Expected positive integer");
  return n;
}
const provider=v.provider??"codex";
if(provider!=="codex"&&provider!=="api") throw new Error("Use codex or api");
const models={player:v["player-model"]??luna,dm:v["dm-model"]??luna,reviewer:v["review-model"]??luna};
const scenario=(v.scenario??"opening") as Scenario;
const selected=(v.profile==="all"?Object.keys(profiles):[v.profile??"inventor"]) as Profile[];
if(!Object.hasOwn(scenarios,scenario)||selected.some(k=>!Object.hasOwn(profiles,k))) throw new Error("Unknown scenario or profile. Try --help");
const campaign=v.campaign;
const fixedAction=scenario==="ford-regression" ? fordReplay[2] : undefined;
const script=scenario==="ford-replay" ? fordReplay : undefined;
if(script && (campaign || v.profile || v.turns)) throw new Error("ford-replay uses exactly three fixed actions. Omit --profile, --turns and --campaign.");
if(campaign!==undefined && campaign!=="childhood"&&campaign!=="full") throw new Error("Unknown campaign");
if(v.branch&&!Object.hasOwn(branches,scenario)) throw new Error("Use --branch with fair or river-crossing");
const directives=v.branch?branches[scenario as keyof typeof branches]:[undefined];
const seed=number(v.seed,7),runs=number(v.runs,1),turns=number(v.turns,3);
const limit=number(v["max-calls"],v.review?250:7*turns*runs*selected.length*directives.length+3);
const meterRun=meter(provider==="api"?api:codex,models,limit);
const root="reports/playtests";
mkdirSync(root,{recursive:true});
const id=new Date().toISOString().replace(/[:.]/g,"-");
const save=(file:string,data:unknown)=>writeFileSync(file,JSON.stringify(data,null,2)+"\n");
function usage(){
  return meterRun.calls.reduce((t,c)=>({calls:t.calls+1,input:t.input+(c.usage?.input_tokens??0),
    cached:t.cached+(c.usage?.cached_input_tokens??0),output:t.output+(c.usage?.output_tokens??0)}),{calls:0,input:0,cached:0,output:0});
}
if(v.review && v.verify) throw new Error("Choose --verify or --review");
const stored=v.verify??v.review;
if(stored!==undefined){
  const name=stored==="latest"?readdirSync(root).filter(n=>/^\d{4}-/.test(n)).sort().at(-1):stored;
  if(!name||!/^\d{4}-[0-9TZ-]+$/.test(name)) throw new Error("No matching run");
  const dir=join(root,name);
  const files=readdirSync(dir).filter(n=>n.endsWith(".run.json"));
  if(!files.length) throw new Error("No complete runs to review");
  if(v.verify!==undefined){
    const game=loadWorld("content/world");
    for(const file of files){
      const original=JSON.parse(readFileSync(join(dir,file),"utf8"));
      const start=JSON.parse(readFileSync(join(dir,"seed-"+original.seed+".json"),"utf8"));
      const lines=readFileSync(join(dir,file.replace(".run.json",".tape.jsonl")),"utf8").trim().split("\n");
      const tape=playback(lines.map(line=>JSON.parse(line)));
      const replay=await run(game,start,original.config,tape.forRole("player"),tape.forRole("dm"));
      tape.finish();
      for(const k of ["turns","initial","final","feedback","stop"] as const)
        if(JSON.stringify(replay[k])!==JSON.stringify(original[k])) throw new Error("Replay differs: "+file+" "+k);
      console.log("Verified",file,lines.length,"recorded calls, no live calls");
    }
    process.exit(0);
  }
  for(const file of files){
    const report=await review(JSON.parse(readFileSync(join(dir,file),"utf8")),meterRun.forRole("reviewer"));
    save(join(dir,file.replace(".run.json",".review.json")),{model:models.reviewer,report});
  }
  save(join(dir,"review-calls.json"),meterRun.calls);
  console.log(dir,usage());
} else {
  const game=loadWorld("content/world");
  const dir=join(root,id);
  mkdirSync(dir);
  const rows:string[]=[];
  const settings={scenario,profiles:selected,seed,runs,turns,campaign,branch:!!v.branch,provider,models,limit,ruleset:game.content.id};
  save(join(dir,"settings.json"),settings);
  console.log(dir,settings);
  const report=()=>{
    const tokens=usage();
    save(join(dir,"calls.json"),meterRun.calls);
    writeFileSync(join(dir,"summary.md"),[
      "# Bellreach playtest", "", [scenario,provider,script?"scripted player":models.player+" playing",models.dm+" narrating"].join(" · "), "",
      "| Run | Turns | End | Issues | Decisions and effects |","|---|---:|---|---|---|",...rows,"",
      tokens.calls+" model calls, "+tokens.input+" input tokens ("+tokens.cached+" cached), "+tokens.output+" output tokens.",""
    ].join("\n"));
  };
  try {
    for(let i=0;i<runs;i++){
      const start=checkpoint(game,scenario,seed+i);
      save(join(dir,"seed-"+(seed+i)+".json"),start);
      for(const profile of selected) for(const [index,directive] of directives.entries()){
        const key=[profile,seed+i,index+1].join("-");
        const path=join(dir,key);
        const begin=meterRun.calls.length;
        const recorded=(role:"player"|"dm")=>record(role,meterRun.forRole(role),entry=>
          appendFileSync(path+".tape.jsonl",JSON.stringify(entry)+"\n"));
        const result:Run=await run(game,start,{profile,turns,campaign:campaign||undefined,directive,fixedAction,script},
          recorded("player"),recorded("dm"),(t,s)=>{
            appendFileSync(path+".jsonl",JSON.stringify({...t,state:snapshot(s)})+"\n");
            console.log(key,t.turn,t.action,t.issues);
          });
        save(path+".run.json",{...result,seed:seed+i,models,provider,calls:[begin,meterRun.calls.length]});
        const issues=result.turns.flatMap(t=>t.issues.map(x=>"T"+t.turn+" "+x));
        rows.push("| "+[key,result.turns.length,result.stop,issues.join(", ")||"None detected",result.turns.flatMap(t=>t.flags).join(", ")].join(" | ")+" |");
        report();
      }
    }
  } finally {report();console.log(usage());}
}
