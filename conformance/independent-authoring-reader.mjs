// Independent reference reader: Node standard library only, no Core or Scribe imports.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const archive=JSON.parse(gunzipSync(fs.readFileSync(process.argv[2])));
if(archive.kind!=='xananode.substrate')throw Error('Not a substrate');
const nodes=[],seenPaths=new Set();
for(const f of archive.files){
 if(seenPaths.has(f.path.toLowerCase()))throw Error('Duplicate path');seenPaths.add(f.path.toLowerCase());
 if(!f.path.startsWith('nodes/')||!f.path.endsWith('.json'))continue;
 const n=JSON.parse(Buffer.from(f.content,'base64'));
 if(n.preservation?.digest){const {preservation,...payload}=n;const hash='sha256:'+createHash('sha256').update(stable(payload)).digest('hex');if(hash!==preservation.digest)throw Error('Integrity failure');}
 nodes.push(n);
}
const by=new Map(nodes.map(n=>[n.protocol_id||n.id,n]));if(by.size!==nodes.length)throw Error('Duplicate identity');
const root=nodes.find(n=>n.local_id==='manuscript');if(!root)throw Error('Missing assembly');
const chapters=[],text=[];
function visit(id,stack=[]){if(stack.includes(id))throw Error('Assembly cycle');const n=by.get(id);if(!n)throw Error('Missing assembly reference');if(n.content_role==='chapter')chapters.push(id);if(n.content_role==='prose')text.push(n.body);else for(const child of n.nodes||[])visit(child,[...stack,id]);}
visit(root.protocol_id);
const relationships=nodes.flatMap(n=>(n.relationships||[]).map(r=>({...r,source:r.source||n.protocol_id})));
const unresolved=relationships.filter(r=>!by.has(r.target)).map(r=>({id:r.id||null,target:r.target,status:'unresolved'}));
process.stdout.write(JSON.stringify({nodes:nodes.sort((a,b)=>a.protocol_id.localeCompare(b.protocol_id)),chapters,text,unresolved,decisions:nodes.filter(n=>n.content_role==='decision').map(n=>({proposal:n.proposal,outcome:n.outcome})).sort((a,b)=>a.proposal.localeCompare(b.proposal))}));
