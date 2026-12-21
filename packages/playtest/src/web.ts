import { startGameServer } from "./web-server.js";
startGameServer().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
