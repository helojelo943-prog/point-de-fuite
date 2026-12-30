import { $, S, clamp, layer, mk, normalizeMaskCanvas, say, setSize, NS } from './state.js';
import { closeCurves, closeTransform } from './tools.js';
import { draw, fit, renderNodeList } from './render.js';
import { drawGuides } from './perspective.js';
import { newDoc, syncGuidesBtn } from './app.js';
import { ops, ui } from './ui-layers.js';

const UNIT={px:()=>1,cm:d=>d/2.54,mm:d=>d/25.4};
function dims(){const k=UNIT[$('unit').value](+$('dpi').value||300);return[Math.round($('nW').value*k),Math.round($('nH').value*k)]}
const ok=(w,h)=>w>=16&&h>=16&&w<=8192&&h<=8192&&w*h<=16777216;
function info(){const [w,h]=dims();$('nInfo').textContent=w+' × '+h+' px'+(ok(w,h)?(w*h>9e6?' · lourd, limite les calques':''):' · taille impossible (16,7 millions de pixels au maximum)')}
['nW','nH','unit','dpi'].forEach(i=>$(i).oninput=info);
$('preset').onchange=e=>{if(!e.target.value)return;const [w,h,u]=e.target.value.split(',');$('nW').value=w;$('nH').value=h;$('unit').value=u;info()};
$('bNew').onclick=()=>{$('dNew').hidden=false;info()};
$('nNo').onclick=()=>$('dNew').hidden=true;
$('nOk').onclick=()=>{const [w,h]=dims();if(!ok(w,h))return;closeTransform(false);closeCurves(false);$('dNew').hidden=true;newDoc(w,h)};
const loadImg=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src});
$('fImg').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;const u=URL.createObjectURL(f);
  try{
    const i=await loadImg(u);closeCurves(false);
    ops(()=>{const n=layer('Image'),k=Math.min(S.W/i.width,S.H/i.height);n.c.getContext('2d').drawImage(i,(S.W-i.width*k)/2,(S.H-i.height*k)/2,i.width*k,i.height*k);S.layers.unshift(n);S.active=Math.min(S.active+1,S.layers.length-1)});
  }catch(err){say("Image illisible. Essaie un PNG ou un JPEG.")}
  URL.revokeObjectURL(u);
};
async function save(filename,data){
  if(!S.downloads){
    const f=new File([data],filename,{type:filename.endsWith('.png')?'image/png':'application/json'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}}
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true;
  }
  try{await S.downloads.save({filename,data});return true}
  catch(e){if(e.code!=='declined')say("Enregistrement impossible ("+e.code+").");return false}
}
$('bExport').onclick=()=>{closeTransform(true);$('dExp').hidden=false;$('eImg').hidden=$('eHint').hidden=true};
$('eNo').onclick=()=>$('dExp').hidden=true;
$('eOk').onclick=()=>{
  const out=mk(),c=out.getContext('2d');
  if($('eBg').checked){c.fillStyle='#fff';c.fillRect(0,0,S.W,S.H)}
  if($('eDraw').checked)renderNodeList(c,null,true);
  c.globalAlpha=1;if($('eGuide').checked)drawGuides(c,Math.min(1,1200/Math.max(S.W,S.H)),true);
  out.toBlob(b=>save('dessin.png',b),'image/png');
};
const project_=()=>({v:2,W: S.W,H: S.H,active: S.active,editMask: S.editMask,layerSeq: S.layerSeq,vps: S.vps,nextId: S.nextId,showGuides: S.showGuides,brush: S.brush,layers:S.layers.map(l=>({id:l.id,type:l.type||'layer',parentId:l.parentId??null,name:l.name,op:l.op,vis:l.vis,collapsed:!!l.collapsed,color:l.color||null,tone:l.tone||null,lockA:!!l.lockA,png:l.type==='group'?null:l.c.toDataURL(),mask:l.mask?{vis:l.mask.vis,png:l.mask.c.toDataURL()}:null}))});
async function load(p){
  if(!(p&&(p.v===1||p.v===2)&&ok(p.W,p.H)&&p.layers?.length))throw new Error('format');
  const imgs=await Promise.all(p.layers.map(l=>l.png?loadImg(l.png):Promise.resolve(null)));
  const mImgs=await Promise.all(p.layers.map(l=>l.mask?.png?loadImg(l.mask.png):Promise.resolve(null)));
  closeTransform(false);closeCurves(false);setSize(p.W,p.H);
  let maxSeq=p.layerSeq||1;S.multiSel.clear();S.openOpId=null;S.justMovedId=null;
  S.layers=p.layers.map((l,i)=>{
    const m=/^n(\d+)$/.exec(String(l.id||''));if(m)maxSeq=Math.max(maxSeq,+m[1]+1);
    const n=layer(String(l.name),{id:l.id,type:l.type||'layer',parentId:l.parentId??null,op:+l.op,vis:!!l.vis,collapsed:!!l.collapsed,color:l.color||null,tone:l.tone||null,lockA:!!l.lockA});
    if(n.type==='layer'&&imgs[i])n.c.getContext('2d').drawImage(imgs[i],0,0);
    if(mImgs[i]){const mc=mk();mc.getContext('2d').drawImage(mImgs[i],0,0);normalizeMaskCanvas(mc);n.mask={c:mc,vis:l.mask.vis!==false}}
    return n;
  });
  S.layerSeq=maxSeq;
  S.active=clamp(p.active|0,0,S.layers.length-1);S.editMask=!!(p.editMask&&S.layers[S.active]?.mask);S.vps=p.vps||[];S.nextId=p.nextId||1;S.showGuides=p.showGuides!==false;Object.assign(S.brush,p.brush);
  S.undo=[];S.redo=[];S.adding=S.pending=S.forced=null;syncGuidesBtn();fit();ui();
}
$('bSave').onclick=()=>(closeTransform(true),save('projet-perspective.json',JSON.stringify(project_())));
$('fProj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{await load(JSON.parse(await f.text()));dirty()}catch(err){say("Ce fichier n'est pas un projet de cette appli.")}};
const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('pdf'+NS,1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>res(r.result);r.onerror=rej});
let at=0,warned=false;
function dirty(){clearTimeout(at);at=setTimeout(autosave,4000);draw()}
async function autosave(){
  if(S.cur||S.curves||S.tr){dirty();return}
  try{const db=await idb(),t=db.transaction('p','readwrite');t.objectStore('p').put(project_(),'last')}
  catch(e){if(!warned){say('Sauvegarde automatique indisponible : sauve le projet en fichier.');warned=true}}
}

export { load, idb, at, dirty, autosave };
