// Copy only source into a disposable test application. Production never imports this file.
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, execFileSync } from "node:child_process";
const url = process.env.TEST_DATABASE_URL;
if (!/^postgres(ql)?:\/\/[^/]*@127\.0\.0\.1:\d+\/aashray_test$/.test(url ?? ""))
  throw Error("Requires an isolated local database");
const root = mkdtempSync(join(tmpdir(), "aashray-e2e-"));
const write = (file, content) => writeFileSync(join(root, file), content);
const replace = (file, from, to) => {
  const content = readFileSync(join(root, file), "utf8");
  if (!content.includes(from)) throw Error("Fixture import changed in " + file);
  write(file, content.replace(from, to));
};
for (const path of [
  "app",
  "components",
  "hooks",
  "db",
  "lib",
  "server",
  "workflows",
  "public",
  "tsconfig.json",
  "package.json",
  "next.config.ts",
  "package-lock.json",
])
  cpSync(path, join(root, path), {
    recursive: true,
    filter: (p) => !p.includes(".well-known"),
  });
replace(
  "app/layout.tsx",
  "<body>",
  '<body><div style={{background:"#ffdc58",color:"#181513",textAlign:"center",padding:4}}>Synthetic exercise · No dispatch</div>',
);
execFileSync("cp", ["-a", "--reflink=auto", "node_modules", root]);
write(
  "server/clerk-test.ts",
  `import {cookies} from "next/headers"
export async function auth(){return {userId:(await cookies()).get("fixture-user")?.value??null}}
export async function currentUser(){const {userId:id}=await auth();return {id,primaryEmailAddress:null,firstName:null,lastName:null,username:null,imageUrl:null,createdAt:Date.now(),updatedAt:Date.now()}}`,
);
replace("server/access.ts", "@clerk/nextjs/server", "./clerk-test");
write(
  "components/account-test.tsx",
  "export function useAuth(){return {isSignedIn:false}} export function UserButton(){return <span>Test account</span>}",
);
replace("components/dashboard.tsx", "@clerk/nextjs", "./account-test");
write(
  "server/blob-test.ts",
  `import {writeFile,readFile,unlink} from "node:fs/promises"
const local=(p:string)=>"./"+p.replace(/[^a-zA-Z0-9-]/g,"")
export function put(p:string,b:Buffer){return writeFile(local(p),b)}
export async function get(p:string){return {stream:new Blob([new Uint8Array(await readFile(local(p)))]).stream()}}
export function del(p:string){return unlink(local(p))}`,
);
replace("server/media.ts", "@vercel/blob", "./blob-test");
write(
  "server/telegram-test.ts",
  `export class Api{async sendMessage(){return {ok:true,message_id:Math.floor(Math.random()*1e9)}} async getFile(){return {file_path:"photos/mock.png"}}}`,
);
replace("server/telegram.ts", 'from "grammy"', 'from "./telegram-test"');
write(
  "server/model-test.ts",
  `import { createEvent } from "@google/adk"
export * from "@google/adk"
export class Runner{
 constructor(private options:any){}
 async *runAsync({userId,sessionId,newMessage}:any){
 const {appName,sessionService}=this.options
 const session=await sessionService.getSession({appName,userId,sessionId})
 const add=async(author:string,content:unknown)=>{const event=createEvent({author,content:content as any,invocationId:crypto.randomUUID()});await sessionService.appendEvent({session,event});return event}
 await add("user",newMessage)
 const body=newMessage.parts[0].text
 const category=appName==="voice"?"Flood":(JSON.parse(body).analysis?.category??JSON.parse(body).category)==="Road accident"?"Road accident":"Flood"
 const data=appName==="voice"?{draft:body,reply:"Where is the flooding?",category,language:"en-IN"}:
 appName==="intake"?{summary:category+" near the crossing",title:category+" near the crossing",originalLanguage:"Hindi",translatedSummary:"घटना की सूचना मिली है।",reportedLocation:"crossing",reportedTime:"",reportedPeopleAffected:null,observedFacts:[],reporterClaims:[JSON.parse(body).text||"Report with attachment"],hazards:[],missingInformation:[]}:
 appName==="triage"?{category,urgency:"Critical",aiInferences:[],uncertaintyReasons:["Unconfirmed"],requiresImmediateAttention:true,guidanceIds:[]}:
 appName==="correlation"?(()=>{const candidate=JSON.parse(body).candidates.find((c:any)=>c.category===category);return {candidateId:candidate?.id??null,decision:candidate?"attach":"create",reason:"Fixture",contradictions:[]}})():
 {summary:category+" near the crossing",hindiSummary:"घटना की सूचना मिली है।",recommendedActions:["Request review"],adminNote:"Review"}
 yield await add("intake",{role:"model",parts:[{text:JSON.stringify(data)}]})
 }
}
export class GoogleGenAI{models={embedContent:async()=>({embeddings:[{values:[1,...Array(767).fill(0)]}]})}}`,
);
const live = process.env.LIVE_AGENT_TEST === "1";
if (live && !process.env.GOOGLE_API_KEY) throw Error("Google API key required");
if (!live) {
  replace("server/agents.ts", 'from "@google/adk"', 'from "./model-test"');
  replace("server/agents.ts", 'from "@google/genai"', 'from "./model-test"');
}
replace("server/telegram.ts", "await fetch(", "await fixtureDownload(");
write(
  "server/telegram.ts",
  readFileSync(join(root, "server/telegram.ts"), "utf8") +
    '\nasync function fixtureDownload(){return new Response(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64"))}',
);
write(
  "server/speech-test.ts",
  `export * from "gnani-adk"
export class Prisma{async transcribe(b:Blob){if(!b.size)throw Error("No microphone input");return {text:"School ke paas बाढ़ है, children trapped",language:"en-IN",truncated:false}}}`,
);
replace("server/speech.ts", 'from "gnani-adk"', 'from "./speech-test"');
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3101",
  ],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      PATH: process.env.PATH,
      HOME: root,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN: process.env.TEST_MAPBOX_TOKEN ?? "",
      WORKFLOW_RUN_AHEAD_DEPTH: "0",
      DATABASE_URL: url,
      TELEGRAM_ALLOWED_CHAT_IDS: "-77",
      TELEGRAM_BOT_USERNAME: "AashrayAIBot",
      TELEGRAM_BOT_TOKEN: "fixture",
      GNANI_API_KEY: "fixture",
      TELEGRAM_WEBHOOK_SECRET: "aashray-fixture",
      BLOB_READ_WRITE_TOKEN: "fixture",
      TELEGRAM_ADMIN_CHAT_ID: "-88",
      GOOGLE_API_KEY: live ? process.env.GOOGLE_API_KEY : "fixture",
      ADMIN_CLERK_USER_IDS: "test-ops",
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill("SIGTERM"));
child.on("exit", (code) => {
  rmSync(root, { recursive: true, force: true });
  process.exitCode = code ?? 0;
});
