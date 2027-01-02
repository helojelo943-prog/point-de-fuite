import { $, S, clamp, defaultGuides, layer, mk, normalizeMaskCanvas, say, setSize } from './state.js';
import { closeCurves, closeTransform } from './tools.js';
import { draw, fit, renderNodeList } from './render.js';
import { drawGuides } from './perspective.js';
import { newDoc, syncGuidesBtn } from './app.js';
import { ops, ui } from './ui-layers.js';

const UNIT={px:()=>1,cm:d=>d/2.54,mm:d=>d/25.4};
const PRESET_KEY='pdf-presets';
const PRESET_GROUPS=[
  {label:'Impression & Manga',items:[
    {id:'a5',label:'A5 · 148 × 210 mm (300 DPI)',w:148,h:210,u:'mm',dpi:300},
    {id:'a4',label:'A4 · 210 × 297 mm (300 DPI)',w:210,h:297,u:'mm',dpi:300},
    {id:'a3-200',label:'A3 · 297 × 420 mm (200 DPI)',w:297,h:420,u:'mm',dpi:200},
    {id:'b5',label:'B5 manga · 182 × 257 mm (300 DPI)',w:182,h:257,u:'mm',dpi:300},
    {id:'b4-200',label:'B4 manga · 257 × 364 mm (200 DPI)',w:257,h:364,u:'mm',dpi:200},
    {id:'b4-300',label:'B4 manga · 257 × 364 mm (300 DPI)',w:257,h:364,u:'mm',dpi:300},
    {id:'comic',label:'US Comic · 170 × 260 mm (300 DPI)',w:170,h:260,u:'mm',dpi:300}
  ]},
  {label:'Écran & Vidéo',items:[
    {id:'fhd',label:'16:9 Full HD (1920 × 1080)',w:1920,h:1080,u:'px'},
    {id:'qhd',label:'16:9 QHD (2560 × 1440)',w:2560,h:1440,u:'px'},
    {id:'uhd',label:'16:9 4K (3840 × 2160)',w:3840,h:2160,u:'px'},
    {id:'ipad',label:'iPad 4:3 (2048 × 1536)',w:2048,h:1536,u:'px'},
    {id:'ipad13',label:'iPad 13" (2732 × 2048)',w:2732,h:2048,u:'px'}
  ]},
  {label:'Web & Réseaux',items:[
    {id:'sq1080',label:'Carré (1080 × 1080)',w:1080,h:1080,u:'px'},
    {id:'sq2048',label:'Carré HD (2048 × 2048)',w:2048,h:2048,u:'px'},
    {id:'p45',label:'Portrait 4:5 (1600 × 2000)',w:1600,h:2000,u:'px'},
    {id:'v916',label:'Vertical 9:16 (1080 × 1920)',w:1080,h:1920,u:'px'},
    {id:'webtoon',label:'Webtoon (800 × 4000)',w:800,h:4000,u:'px'}
  ]}
];
const ok=(w,h)=>w>=16&&h>=16&&w<=8192&&h<=8192&&w*h<=16777216;
const parseNum=v=>{const n=parseFloat(String(v).replace(',','.'));return Number.isFinite(n)?n:0};
function loadCustomPresets(){
  try{
    const raw=JSON.parse(localStorage.getItem(PRESET_KEY)||'[]');
    if(!Array.isArray(raw))return[];
    return raw.filter(p=>{
      if(!p||typeof p.id!=='string'||typeof p.label!=='string')return false;
      if(!UNIT[p.u]||!(p.w>0)||!(p.h>0))return false;
      const d=p.u==='px'?300:(Number.isFinite(+p.dpi)&&+p.dpi>0?+p.dpi:300);
      const k=UNIT[p.u](d);
      return ok(Math.round(p.w*k),Math.round(p.h*k));
    }).slice(0,30);
  }catch{return[]}
}
let customPresets=loadCustomPresets();
function saveCustomPresets(){
  try{localStorage.setItem(PRESET_KEY,JSON.stringify(customPresets))}catch{}
}
function presetByVal(val){
  if(!val)return null;
  if(val.startsWith('c:'))return customPresets.find(p=>'c:'+p.id===val)||null;
  if(val.startsWith('b:')){
    for(const g of PRESET_GROUPS){const hit=g.items.find(p=>'b:'+p.id===val);if(hit)return hit}
  }
  return null;
}
function renderPresets(selVal){
  const sel=$('preset');
  sel.replaceChildren();
  if(customPresets.length){
    const og=document.createElement('optgroup');og.label='Mes formats';
    for(const p of customPresets){const o=document.createElement('option');o.value='c:'+p.id;o.textContent=p.label;og.append(o)}
    sel.append(og);
  }
  for(const g of PRESET_GROUPS){
    const og=document.createElement('optgroup');og.label=g.label;
    for(const p of g.items){const o=document.createElement('option');o.value='b:'+p.id;o.textContent=p.label;og.append(o)}
    sel.append(og);
  }
  const custom=document.createElement('option');custom.value='';custom.textContent='Sur mesure';
  sel.append(custom);
  sel.value=selVal!==undefined?selVal:'';
  if(sel.value!==(selVal||''))sel.value='';
  $('nPresetDel').hidden=!sel.value.startsWith('c:');
}
function readDpi(){const d=parseNum($('dpi').value);return d>0?d:300}
function dims(){const k=UNIT[$('unit').value](readDpi());return[Math.round(parseNum($('nW').value)*k),Math.round(parseNum($('nH').value)*k)]}
function matchPresetVal(){
  const w=parseNum($('nW').value),h=parseNum($('nH').value),u=$('unit').value,d=readDpi();
  const eq=(p)=>p.u===u&&Math.abs(p.w-w)<1e-6&&Math.abs(p.h-h)<1e-6&&(u==='px'||(p.dpi||300)===d);
  const ch=customPresets.find(eq);if(ch)return'c:'+ch.id;
  for(const g of PRESET_GROUPS){const bh=g.items.find(eq);if(bh)return'b:'+bh.id}
  return'';
}
function syncPresetFromInputs(){
  const val=matchPresetVal();
  if($('preset').value!==val)$('preset').value=val;
  $('nPresetDel').hidden=!val.startsWith('c:');
}
function info(){
  const [w,h]=dims(),valid=ok(w,h);
  const mb=(w*h*4/1048576).toFixed(w*h*4/1048576<10?1:0).replace('.',',');
  $('nInfo').textContent=w+' × '+h+' px'+(valid?' · ~'+mb+' Mo/calque'+(w*h>9e6?' · lourd, limite les calques':''):' · taille impossible (16–8192 px, 16,7 Mpx max)');
  $('nOk').disabled=!valid;
  $('nPresetSave').disabled=!valid;
}
function closeSaveRow(){$('nSaveRow').hidden=true;$('nPresetName').value=''}
function commitSavePreset(){
  const [pw,ph]=dims();if(!ok(pw,ph))return;
  const w=parseNum($('nW').value),h=parseNum($('nH').value),u=$('unit').value,d=readDpi();
  const autoLabel=w+' × '+h+' '+u+(u==='px'?'':' ('+d+' DPI)');
  const label=$('nPresetName').value.trim()||autoLabel;
  const p={id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),label,w,h,u};
  if(u!=='px')p.dpi=d;
  if(customPresets.length>=30)customPresets.shift();
  customPresets.push(p);saveCustomPresets();
  closeSaveRow();renderPresets('c:'+p.id);say('Format enregistré : '+label);
}
renderPresets(matchPresetVal());
['nW','nH','unit','dpi'].forEach(i=>{const el=$(i);el.oninput=()=>{syncPresetFromInputs();info()};if(i==='unit')el.onchange=()=>{syncPresetFromInputs();info()}});
$('preset').onchange=e=>{
  const p=presetByVal(e.target.value);
  $('nPresetDel').hidden=!e.target.value.startsWith('c:');
  if(!p)return;
  $('nW').value=p.w;$('nH').value=p.h;$('unit').value=p.u;
  if(p.dpi)$('dpi').value=p.dpi;
  info();
};
$('nSwap').onclick=()=>{const t=$('nW').value;$('nW').value=$('nH').value;$('nH').value=t;syncPresetFromInputs();info()};
$('nPresetSave').onclick=()=>{const [w,h]=dims();if(!ok(w,h))return;$('nSaveRow').hidden=false;$('nPresetName').value='';$('nPresetName').focus()};
$('nPresetSaveNo').onclick=closeSaveRow;
$('nPresetSaveOk').onclick=commitSavePreset;
$('nPresetName').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();commitSavePreset()}else if(e.key==='Escape'){e.preventDefault();closeSaveRow()}});
$('nPresetDel').onclick=()=>{
  const val=$('preset').value;if(!val.startsWith('c:'))return;
  const idx=customPresets.findIndex(p=>'c:'+p.id===val);if(idx<0)return;
  customPresets.splice(idx,1);saveCustomPresets();
  renderPresets(matchPresetVal());info();say('Format supprimé.');
};
$('bNew').onclick=()=>{closeSaveRow();renderPresets(matchPresetVal());$('dNew').hidden=false;info()};
$('nNo').onclick=()=>{closeSaveRow();$('dNew').hidden=true};
$('nOk').onclick=()=>{const [w,h]=dims();if(!ok(w,h))return;closeSaveRow();closeTransform(false);closeCurves(false);$('dNew').hidden=true;newDoc(w,h);S.cb.tlReset?.()};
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
    const mime=filename.endsWith('.png')?'image/png':filename.endsWith('.mp4')?'video/mp4':filename.endsWith('.webm')?'video/webm':'application/json';
    const f=new File([data],filename,{type:mime});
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
const project_=(enc=c=>c.toDataURL())=>({v:2,W: S.W,H: S.H,active: S.active,editMask: S.editMask,layerSeq: S.layerSeq,vps: S.vps,nextId: S.nextId,showGuides: S.showGuides,guides: { thirds: { ...S.guides.thirds } },brush: S.brush,layers:S.layers.map(l=>({id:l.id,type:l.type||'layer',parentId:l.parentId??null,name:l.name,op:l.op,vis:l.vis,collapsed:!!l.collapsed,color:l.color||null,tone:l.tone||null,lockA:!!l.lockA,png:l.type==='group'?null:enc(l.c,l),mask:l.mask?{vis:l.mask.vis,png:enc(l.mask.c,l)}:null}))});
async function load(p){
  if(!(p&&(p.v===1||p.v===2)&&ok(p.W,p.H)&&p.layers?.length))throw new Error('format');
  // PNG en texte (fichiers projet) ou en Blob (sauvegarde automatique).
  const img=x=>!x?Promise.resolve(null):x instanceof Blob?createImageBitmap(x):loadImg(x);
  const imgs=await Promise.all(p.layers.map(l=>img(l.png)));
  const mImgs=await Promise.all(p.layers.map(l=>img(l.mask?.png)));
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
  S.active=clamp(p.active|0,0,S.layers.length-1);S.editMask=!!(p.editMask&&S.layers[S.active]?.mask);S.vps=p.vps||[];S.nextId=p.nextId||1;S.showGuides=p.showGuides!==false;const gd=defaultGuides();if(p.guides?.thirds){const gt=p.guides.thirds;gd.thirds.vis=!!gt.vis;if(typeof gt.color==='string'&&/^#[0-9a-fA-F]{6}$/.test(gt.color))gd.thirds.color=gt.color;if(Number.isFinite(+gt.op))gd.thirds.op=clamp(+gt.op,0.05,1)}S.guides=gd;Object.assign(S.brush,p.brush);
  S.undo=[];S.redo=[];S.adding=S.pending=S.forced=null;syncGuidesBtn();fit();ui();
}
$('bSave').onclick=()=>(closeTransform(true),save('projet-perspective.json',JSON.stringify(project_())));
$('fProj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{await load(JSON.parse(await f.text()));dirty()}catch(err){say("Ce fichier n'est pas un projet de cette appli.")}};
const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('pdf',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>res(r.result);r.onerror=rej});
let at=0,warned=false;
function dirty(){S.rev++;clearTimeout(at);at=setTimeout(autosave,4000);draw()}
// Une image encodée par canvas, refaite seulement si son calque a changé.
const blobs=new WeakMap();
function blobOf(c,l){
  const rev=l.rev||0,hit=blobs.get(c);
  if(hit&&hit.rev===rev)return hit.p;
  const p=new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('png')),'image/png'));
  blobs.set(c,{rev,p});p.catch(()=>blobs.delete(c));
  return p;
}
let saveSeq=0;
async function autosave(){
  if(S.cur||S.curves||S.tr){dirty();return}
  const seq=++saveSeq;
  try{
    // project_ photographie l'état tout de suite ; l'encodage se termine ensuite sans bloquer.
    const jobs=[],data=project_((c,l)=>{const j={p:blobOf(c,l)};jobs.push(j);return j});
    await Promise.all(jobs.map(async j=>{j.blob=await j.p}));
    for(const o of data.layers){if(o.png)o.png=o.png.blob;if(o.mask)o.mask.png=o.mask.png.blob}
    const db=await idb();
    if(seq!==saveSeq)return; // une sauvegarde plus récente est en route
    db.transaction('p','readwrite').objectStore('p').put(data,'last');
  }
  catch(e){if(!warned){say('Sauvegarde automatique indisponible : sauve le projet en fichier.');warned=true}}
}

export { load, idb, at, dirty, autosave, save };
