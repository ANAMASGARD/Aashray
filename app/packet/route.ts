import { bounded } from "@/server/media";
import { openPacket } from "@/server/packets";
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
};
export async function POST(req: Request) {
  try {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 200
    )
      throw Error();
    return Response.json(
      await openPacket(
        JSON.parse((await bounded(req.body, 200)).toString("utf8")),
      ),
      { headers },
    );
  } catch {
    return Response.json(
      { error: "Link unavailable, expired or revoked." },
      { headers, status: 404 },
    );
  }
}
// Standalone reader. No Clerk, analytics, third-party assets or token-bearing GET.
export async function GET() {
  const nonce = crypto.randomUUID();
  return new Response(
    `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Aashray · Incident packet</title>
 <style nonce="${nonce}">body{background:#fff9ed;color:#181513;font:17px/1.65 system-ui;margin:5vh auto;padding:20px;max-width:760px}main{background:white;white-space:pre-wrap;overflow-wrap:anywhere;border:2px solid;border-radius:18px;box-shadow:4px 4px;padding:24px}</style>
 <main><div role="status">Checking this link…</div></main>
 <script nonce="${nonce}">
 let token="",generation=0;
 function openLink(){token=location.hash.slice(1);history.replaceState(null,'',location.pathname);target.textContent='Checking this link…';read()}
 const target=document.querySelector('main div');
 async function read(){const current=++generation;
 try{
 const r=await fetch('/packet',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
 if(!r.ok)throw Error();
 const value=(await r.json()).text;if(current===generation)target.textContent=value;
 }catch{if(current===generation)target.textContent='Link unavailable, expired or revoked.'}}
 openLink();window.onhashchange=openLink;window.onpagehide=()=>{generation++;target.textContent=''};window.onpageshow=e=>{if(e.persisted)read()};document.onvisibilitychange=()=>{if(!document.hidden)read()};
 </script></html>`,
    {
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
      },
    },
  );
}
