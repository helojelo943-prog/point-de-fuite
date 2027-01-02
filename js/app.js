import { pushState, stepHistory } from './history.js';
import { applyTr, beginPick, cancelLongPress, cancelOpenPath, clearSel, closeCurves, closeToolProps, closeTransform, commitSelPath, endPick, endStroke, eraseSel, fillSel, floodFillAt, flushStroke, invertSel, moveStroke, openCurves, openToolProps, openTransform, renderCurvesNow, scrubErase, selDown, selMove, selUi, selUndoPoint, selUp, setCurveMode, setSelMode, startStroke, trDown, trMove, updatePick } from './tools.js';
import { $, S, clamp, defaultGuides, ensureLiveMask, freeTempCanvases, icon, layer, say, screenToDoc, setSize, snapshotState, view } from './state.js';
import { animateCam, compositeMaskedStroke, draw, fit, hasSel, maskStrokeApply, renderNodeList, resetRot, sizeRing, stopCamAnim, updateRotBtn } from './render.js';
import { finishLine } from './perspective.js';
import { panel, ui } from './ui-layers.js';
import { at, autosave, dirty, idb, load } from './io.js';
import { initTimelapse, openTimelapse } from './timelapse.js';

Object.assign(S.cb, { draw, ui, dirty, clearSel, selUi });
const step = (from, to, key) => stepHistory(from, to, key, { selUndoPoint, closeTransform });
(async()=>{try{S.downloads=await window.claude?.use('downloads')}catch(e){}})();
document.querySelectorAll('[data-i]').forEach(n=>n.prepend(icon(n.dataset.i)));
function syncGuidesBtn(){
  const b=$('bGuides');
  b.classList.toggle('on',S.showGuides);
  b.replaceChildren(icon(S.showGuides?'eye':'eyeoff'));
  const lbl=S.showGuides?'Masquer tous les guides':'Afficher tous les guides';
  b.setAttribute('aria-label',lbl);b.title=lbl;
}
function newDoc(w,h){
  setSize(w,h);S.layers=[layer('Croquis'),layer('Encrage')];S.active=0;S.editMask=false;S.multiSel.clear();S.openOpId=null;S.justMovedId=null;S.vps=[];S.undo=[];S.redo=[];
  S.showGuides=true;S.guides=defaultGuides();syncGuidesBtn();fit();ui();dirty();
}
function ensurePickCanvas(){
  if(!S.pickCanvas){S.pickCanvas=document.createElement('canvas');S.pickCtx=S.pickCanvas.getContext('2d',{willReadFrequently:true})}
  if(S.pickCanvas.width!==S.W||S.pickCanvas.height!==S.H){S.pickCanvas.width=S.W;S.pickCanvas.height=S.H}
}
function drawSourceTo(ctx,src){
  ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  ctx.clearRect(0,0,S.W,S.H);
  if(src==='all'){
    ctx.fillStyle='#fff';ctx.fillRect(0,0,S.W,S.H);
    renderNodeList(ctx,null,true,0);
    ctx.globalAlpha=1;
  }else{
    const l=S.layers[S.active];if(!l||!l.vis)return;
    if(S.editMask&&l.mask){
      ctx.fillStyle='#000';ctx.fillRect(0,0,S.W,S.H);
      ctx.drawImage(l.mask.c,0,0);
    }else if(l.type==='group'){
      renderNodeList(ctx,l.id,true,0);
    }else if(l.c){
      ctx.drawImage(l.c,0,0);
    }
  }
}
function showLoupe(sx0,sy0,res,isTouch){
  const lp=$('loupe'),ring=$('loupeRing'),dot=$('loupeDot'),txt=$('loupeTxt');
  const offY=isTouch?-76:0;
  const lx=clamp(sx0,46,innerWidth-46),ly=clamp(sy0+offY,54,innerHeight-54);
  lp.style.left=lx+'px';lp.style.top=ly+'px';
  dot.style.left=sx0+'px';dot.style.top=sy0+'px';
  ring.style.setProperty('--old',S.pickState.oldHex);
  if(!res||res.empty){ring.classList.add('empty');txt.textContent='Transparent'}
  else{ring.classList.remove('empty');ring.style.setProperty('--new',res.hex);txt.textContent=res.hex.toUpperCase()}
  lp.hidden=false;dot.hidden=false;
}
let raf=0;
function getLayerSourceCanvas(l,i){
  if(l.type==='group')return null;
  let src=l.c;
  if(i===S.active&&!S.editMask&&S.cur){
    if(hasSel()){
      compositeMaskedStroke(S.tx,l.c,S.cur.erase,S.cur.box);
    }else{
      S.tx.globalCompositeOperation='source-over';S.tx.clearRect(0,0,S.W,S.H);S.tx.drawImage(l.c,0,0);
      S.tx.globalCompositeOperation=S.cur.erase?'destination-out':'source-over';S.tx.drawImage(S.stroke,0,0);
    }
    src=S.tmp;
  }else if(i===S.active&&!S.editMask&&(S.curves||S.tr)){src=S.tmp}
  return src;
}
function getLayerMaskCanvas(l,i){
  if(!l.mask||!l.mask.vis)return null;
  if(i===S.active&&S.editMask&&S.cur){
    ensureLiveMask();
    S.liveMaskCtx.setTransform(1,0,0,1,0,0);
    S.liveMaskCtx.globalAlpha=1;
    S.liveMaskCtx.globalCompositeOperation='source-over';
    S.liveMaskCtx.clearRect(0,0,S.W,S.H);
    S.liveMaskCtx.drawImage(l.mask.c,0,0);
    maskStrokeApply(S.liveMaskCtx,S.stroke,S.cur.box,S.cur.maskVal);
    return S.liveMaskCanvas;
  }else if(i===S.active&&S.editMask&&(S.curves||S.tr)){
    return S.tmp;
  }
  return l.mask.c;
}
const GR=256,grain=new Float32Array(GR*GR);
function toggleFs(){
  S.fs=!S.fs;
  document.body.classList.toggle('fs',S.fs);
  $('fsExit').hidden=!S.fs;
  try{
    if(S.fs&&!document.fullscreenElement&&document.documentElement.requestFullscreen){
      document.documentElement.requestFullscreen().catch(()=>{});
    }else if(!S.fs&&document.fullscreenElement&&document.exitFullscreen){
      document.exitFullscreen().catch(()=>{});
    }
  }catch(e){}
  say(S.fs?'Plein écran (4 doigts pour quitter)':'Interface affichée');
  draw();
}
function onFsChange(){
  if(!document.fullscreenElement&&!document.webkitFullscreenElement&&S.fs){
    S.fs=false;document.body.classList.remove('fs');$('fsExit').hidden=true;draw();
  }
}
document.addEventListener('fullscreenchange',onFsChange);
document.addEventListener('webkitfullscreenchange',onFsChange);
$('bUndo').onclick=()=>step(S.undo,S.redo,'before');
$('bRedo').onclick=()=>step(S.redo,S.undo,'after');
let lastTap=null;
const touches=new Map();
let penId=null,gest=null,nav0=null,scrub=null,panPen=null;
function pos(e){const r=view.getBoundingClientRect();return{sx:e.clientX-r.left,sy:e.clientY-r.top}}
function pt(e){
  const q=pos(e),d=screenToDoc(q.sx,q.sy);let tilt=0;
  if(e.altitudeAngle!==undefined&&e.pointerType==='pen')tilt=1-e.altitudeAngle/(Math.PI/2);
  else if(e.tiltX||e.tiltY)tilt=Math.min(1,Math.hypot(e.tiltX,e.tiltY)/90);
  return{x:d.x,y:d.y,pr:e.pointerType==='pen'?e.pressure:e.pointerType==='touch'?.7:.8,tilt};
}
const draws=e=>e.pointerType!=='touch'||$('finger').checked;
function metrics2(a,b){
  return{x:(a.sx+b.sx)/2,y:(a.sy+b.sy)/2,d:Math.hypot(b.sx-a.sx,b.sy-a.sy)||1,a:Math.atan2(b.sy-a.sy,b.sx-a.sx)};
}
function centroid(vals){
  let x=0,y=0,n=0;for(const v of vals){x+=v.sx;y+=v.sy;n++}
  return n?{x:x/n,y:y/n}:{x:0,y:0};
}
function beginNav2(){
  const vals=[...touches.values()];
  if(vals.length!==2)return;
  const m0=metrics2(vals[0],vals[1]),nowT=performance.now();
  nav0={
    camX:S.cam.x,camY:S.cam.y,camS:S.cam.s,camR:S.cam.r,
    ax:m0.x,ay:m0.y,d0:m0.d,startD:m0.d,lastD:m0.d,
    lastAngle:m0.a,totalDa:0,rotActive:false,rotOffset:0,
    startT:nowT,lastT:nowT,hist:[{t:nowT,d:m0.d}]
  };
}
function beginScrub3(){
  const c3=centroid(touches.values());
  scrub={
    startX:c3.x,startY:c3.y,anchorX:c3.x,anchorY:c3.y,
    lastX:c3.x,lastY:c3.y,axis:null,dir:0,reversals:0,totalDist:0,
    t0:performance.now(),done:false
  };
}
function resetPointers(){
  stopCamAnim();
  cancelLongPress();
  if(S.pickState)endPick(true);
  if(S.cur||S.liq)endStroke(true);
  touches.clear();gest=null;nav0=null;scrub=null;lastTap=null;
  penId=null;panPen=null;S.tdrag=null;S.drag=null;S.pending=null;S.fillPending=null;S.selClosingTap=false;
}
window.addEventListener('blur',resetPointers);
['gesturestart','gesturechange','gestureend'].forEach(ev=>{
  view.addEventListener(ev,e=>e.preventDefault(),{passive:false});
  $('stage').addEventListener(ev,e=>e.preventDefault(),{passive:false});
});
view.addEventListener('pointerdown',e=>{
  e.preventDefault();
  stopCamAnim();
  if(e.pointerType==='touch'){
    if(penId!==null&&!gest&&!$('finger').checked)return;
    touches.set(e.pointerId,pos(e));
    if(touches.size===1){
      gest={t:performance.now(),max:1,moved:0,wasMulti:false,scrubTriggered:false,pendingPinch:null,cancelled:false};
      if(!S.tr&&!S.adding&&!S.curves&&!(S.tool==='sel'&&S.selPts.length>0)){
        const q0=pos(e);
        S.lpId=e.pointerId;S.lpStart=q0;
        S.lpTimer=setTimeout(()=>{
          S.lpTimer=0;
          if(gest&&!gest.wasMulti&&!gest.cancelled&&touches.size===1&&S.lpStart){
            gest.cancelled=true;
            if(S.cur||S.liq){endStroke(true);penId=null}
            S.fillPending=null;S.drag=S.pending=S.tdrag=null;
            beginPick(S.lpId,S.lpStart.sx,S.lpStart.sy,true);
          }
        },450);
      }
    }else{
      cancelLongPress();
      if(S.pickState)endPick(true);
      if(!gest)gest={t:performance.now(),max:touches.size,moved:0,wasMulti:true,scrubTriggered:false,pendingPinch:null,cancelled:false};
      gest.max=Math.max(gest.max,touches.size);
      gest.wasMulti=true;
      gest.pendingPinch=null;
      lastTap=null;
      if(touches.size===2&&gest.max===2){beginNav2();scrub=null}
      else if(touches.size===3){nav0=null;beginScrub3()}
      else{nav0=null;scrub=null}
    }
    if(touches.size>1&&penId!==null&&touches.has(penId)){
      if(S.tool==='sel'&&S.selUndo.length&&!S.selClosingTap)S.selPts.length=S.selUndo.pop();
      endStroke(true);S.pending=S.drag=S.tdrag=null;S.fillPending=null;S.selClosingTap=false;penId=null;selUi();
    }
    if(!draws(e)||touches.size>1)return;
  }
  $('menu').hidden=true;closeToolProps();
  if(penId!==null||S.curves||S.pickState)return;
  penId=e.pointerId;view.setPointerCapture(e.pointerId);
  const p=pt(e);S.ring=null;
  if(S.tr)trDown(p);
  else if(S.adding)S.pending=[p,p];
  else if(S.tool==='pick'){const q=pos(e);beginPick(e.pointerId,q.sx,q.sy,e.pointerType==='touch')}
  else if(S.tool==='fill'){S.fillPending=p}
  else if(S.tool==='sel')selDown(p);
  else if(S.tool==='persp'){
    let best=14/S.cam.s;S.drag=null;
    if(S.showGuides)for(const v of S.vps)if(v.vis&&!v.lock)for(const l of v.lines)l.forEach((q,i)=>{const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<best){best=d;S.drag={l,i,s:snapshotState()}}});
    if(!S.drag)panPen=pos(e);
  }else startStroke(p);
  draw();
});
view.addEventListener('pointermove',e=>{
  if(S.pickState&&e.pointerId===S.pickState.id){
    const q=pos(e);updatePick(q.sx,q.sy);return;
  }
  if(S.lpTimer&&e.pointerId===S.lpId&&S.lpStart){
    const q=pos(e);
    if(Math.hypot(q.sx-S.lpStart.sx,q.sy-S.lpStart.sy)>10)cancelLongPress();
  }
  if(e.pointerType==='touch'&&touches.has(e.pointerId)){
    const prev=touches.get(e.pointerId),now=pos(e);
    touches.set(e.pointerId,now);
    if(gest)gest.moved+=Math.hypot(now.sx-prev.sx,now.sy-prev.sy);
    if(touches.size===3){
      if(scrub&&!scrub.done){
        const c3=centroid(touches.values()),nowT=performance.now();
        scrub.totalDist+=Math.hypot(c3.x-scrub.lastX,c3.y-scrub.lastY);
        scrub.lastX=c3.x;scrub.lastY=c3.y;
        if(nowT-scrub.t0>1800){
          scrub.t0=nowT;scrub.startX=scrub.anchorX=c3.x;scrub.startY=scrub.anchorY=c3.y;
          scrub.axis=null;scrub.dir=0;scrub.reversals=0;scrub.totalDist=0;
        }
        if(!scrub.axis){
          const dx=c3.x-scrub.startX,dy=c3.y-scrub.startY;
          if(Math.hypot(dx,dy)>=22){
            scrub.axis=Math.abs(dx)>=Math.abs(dy)?'x':'y';
            scrub.dir=(scrub.axis==='x'?dx:dy)>=0?1:-1;
            scrub.anchorX=c3.x;scrub.anchorY=c3.y;
          }
        }else{
          const delta=scrub.axis==='x'?(c3.x-scrub.anchorX):(c3.y-scrub.anchorY);
          if(delta*scrub.dir>0){
            scrub.anchorX=c3.x;scrub.anchorY=c3.y;
          }else if(Math.abs(delta)>=28){
            scrub.dir=-scrub.dir;scrub.reversals++;
            scrub.anchorX=c3.x;scrub.anchorY=c3.y;
            if(scrub.reversals>=2&&scrub.totalDist>=110){
              scrub.done=true;if(gest)gest.scrubTriggered=true;
              scrubErase();
            }
          }
        }
      }
      return;
    }
    if(touches.size>=4)return;
    if(touches.size===2&&nav0){
      const vals=[...touches.values()];
      const B=metrics2(vals[0],vals[1]),nowT=performance.now();
      nav0.lastD=B.d;nav0.lastT=nowT;
      const stepDa=Math.atan2(Math.sin(B.a-nav0.lastAngle),Math.cos(B.a-nav0.lastAngle));
      nav0.lastAngle=B.a;nav0.totalDa+=stepDa;

      const s=clamp(nav0.camS*B.d/nav0.d0,.02,32);
      let r=nav0.camR;
      if(!nav0.rotActive&&Math.abs(nav0.totalDa)>0.10){
        nav0.rotActive=true;nav0.rotOffset=nav0.totalDa;
      }
      if(nav0.rotActive){
        const rawR=nav0.camR+(nav0.totalDa-nav0.rotOffset);
        const step=Math.PI/2,nearest=Math.round(rawR/step)*step;
        r=Math.abs(rawR-nearest)<0.06?nearest:rawR;
      }
      const f=s/nav0.camS,da=r-nav0.camR;
      const c=Math.cos(da),sn=Math.sin(da);
      const vx0=nav0.camX-nav0.ax,vy0=nav0.camY-nav0.ay;
      S.cam.x=B.x+(vx0*c-vy0*sn)*f;
      S.cam.y=B.y+(vx0*sn+vy0*c)*f;
      S.cam.s=s;S.cam.r=r;
      updateRotBtn();draw();return;
    }
    if(!draws(e)){
      if(penId===null&&(!gest||!gest.wasMulti)){
        S.cam.x+=now.sx-prev.sx;S.cam.y+=now.sy-prev.sy;draw();
      }
      return;
    }
  }
  if(e.pointerId!==penId){
    if(e.pointerType!=='touch'&&penId===null&&!S.tr){
      if(S.brush[S.tool]){S.ring=pt(e);draw()}
      else if(S.tool==='sel'&&S.selPts.length>0){S.selHover=pt(e);draw()}
    }
    return;
  }
  const list=(e.getCoalescedEvents&&e.getCoalescedEvents());
  const evs=list&&list.length?list:[e];
  if(S.tdrag)trMove(pt(e));
  else if(S.pending)S.pending[1]=pt(e);
  else if(S.tool==='sel')selMove(pt(e));
  else if(S.drag){const p=pt(e);S.drag.l[S.drag.i]={x:p.x,y:p.y}}
  else if(panPen){const q=pos(e);S.cam.x+=q.sx-panPen.sx;S.cam.y+=q.sy-panPen.sy;panPen=q}
  else if(S.cur||S.liq){evs.forEach(x=>moveStroke(pt(x)));if(S.cur)flushStroke()}
  draw();
});
function up(e){
  const isTouch=e.pointerType==='touch';
  if(e.pointerId===S.lpId)cancelLongPress();
  if(S.pickState&&e.pointerId===S.pickState.id){
    if(isTouch)touches.delete(e.pointerId);
    if(touches.size===0)gest=null;
    if(e.pointerId===penId)penId=null;
    endPick(e.type==='pointercancel');
    return;
  }
  const prevSize=touches.size;
  if(isTouch&&touches.delete(e.pointerId)){
    if(e.type==='pointercancel'&&gest)gest.cancelled=true;
    if(prevSize===2&&touches.size<2&&nav0){
      if(e.type==='pointerup'&&gest&&gest.max===2&&!gest.scrubTriggered&&!gest.cancelled){
        const nowT=performance.now();
        const dur=nav0.lastT-nav0.startT;
        const totalDur=nowT-nav0.startT;
        const sinceLast=nowT-nav0.lastT;
        const totalRatio=nav0.lastD/Math.max(1,nav0.startD);
        const totalDelta=Math.abs(nav0.lastD-nav0.startD);
        const logSpeed=Math.abs(Math.log(Math.max(0.01,totalRatio)))/Math.max(0.04,totalDur/1000);
        const isQuickTotal=
          dur>=25&&
          totalDur<160&&
          sinceLast<45&&
          totalDelta>=100&&
          (totalRatio<=0.56||totalRatio>=1.78)&&
          logSpeed>=3.8&&
          Math.abs(nav0.totalDa)<0.25;
        if(isQuickTotal){
          gest.pendingPinch=totalRatio<1?'fit':'cover';
        }
      }
      nav0=null;
    }
    if(prevSize===3&&touches.size<3)scrub=null;
    if(!touches.size&&gest){
      const g=gest;gest=null;nav0=null;scrub=null;
      if(!g.cancelled&&!g.scrubTriggered){
        if(g.max===2&&g.pendingPinch){
          animateCam(g.pendingPinch);
          say(g.pendingPinch==='fit'?'Vue complète':'Cadrage plein écran');
        }else{
          const dt=performance.now()-g.t;
          const maxTime=g.max>=2?500:420;
          const avgMove=g.moved/Math.max(1,g.max);
          if(dt<maxTime&&avgMove<(g.max>=4?40:35)){
            if(g.max===2)$('bUndo').click();
            else if(g.max===3)$('bRedo').click();
            else if(g.max===4)toggleFs();
            else if(g.max===1&&!$('finger').checked&&!S.tr&&!S.adding&&!S.curves&&S.tool!=='persp'&&!(S.tool==='sel'&&S.selPts.length>0)){
              const q=pos(e),now=performance.now();
              if(lastTap&&now-lastTap.t<480&&Math.hypot(q.sx-lastTap.sx,q.sy-lastTap.sy)<90){
                lastTap=null;const next=S.tool==='gomme'?S.lastPencil:'gomme';setTool(next);say(next==='gomme'?(S.toolOpts.gomme.mode==='size'?'Gomme (taille)':'Gomme (opacité)'):'Crayon');
              }else lastTap={t:now,...q};
            }
          }
        }
      }
    }
  }
  if(e.pointerId!==penId)return;
  penId=null;panPen=null;S.tdrag=null;
  const cancelled=e.type==='pointercancel';
  if(S.tool==='sel'&&!S.cur&&!S.drag&&!S.pending){
    if(cancelled&&S.selUndo.length&&!S.selClosingTap)S.selPts.length=S.selUndo.pop();
    selUp();
  }else if(S.fillPending){const fp=S.fillPending;S.fillPending=null;if(!cancelled)floodFillAt(fp)}
  else if(S.pending){if(cancelled)S.pending=null;else finishLine()}
  else if(S.drag){if(!cancelled){pushState(S.drag.s);dirty()}S.drag=null}
  else endStroke(cancelled);
  draw();
}
view.addEventListener('pointerup',up);
view.addEventListener('pointercancel',up);
view.addEventListener('pointerleave',()=>{S.ring=null;S.selHover=null;draw()});
view.addEventListener('wheel',e=>{
  e.preventDefault();stopCamAnim();const q=pos(e);
  if(e.altKey||e.shiftKey){
    const da=e.deltaY*0.003,c=Math.cos(da),s=Math.sin(da),vx0=S.cam.x-q.sx,vy0=S.cam.y-q.sy;
    S.cam.x=q.sx+vx0*c-vy0*s;S.cam.y=q.sy+vx0*s+vy0*c;S.cam.r+=da;updateRotBtn();draw();return;
  }
  const s=clamp(S.cam.s*Math.exp(-e.deltaY*.0015),.02,32),f=s/S.cam.s;
  S.cam.x=q.sx-(q.sx-S.cam.x)*f;S.cam.y=q.sy-(q.sy-S.cam.y)*f;S.cam.s=s;draw();
},{passive:false});
function finalizeOpenSelOnToolSwitch(){
  if(S.selPts.length>=3)commitSelPath();
  else if(S.selPts.length>0)cancelOpenPath();
}
function setTool(t){
  if(S.curves||S.cur||S.liq)return;
  lastTap=null;
  if(t===S.tool&&(t==='fill'||t==='pick'||t==='encre'||t==='fin'||t==='gras'||t==='liquify'||t==='gomme')){
    if(S.toolPropsFor===t)closeToolProps();else openToolProps(t);
    return;
  }
  if(t===S.tool&&t==='sel')return;
  closeToolProps();
  if(S.tool==='sel'&&t!=='sel')finalizeOpenSelOnToolSwitch();
  closeTransform(true);S.tool=t;S.adding=S.pending=null;S.fillPending=null;S.selHover=null;
  if(t==='encre'||t==='fin'||t==='gras')S.lastPencil=t;
  if(t==='transform')openTransform();
  ui();
}
$('tOk').onclick=()=>closeTransform(true);
$('tNo').onclick=()=>closeTransform(false);
$('tFlip').onclick=()=>{if(S.tr){S.tr.fx*=-1;applyTr()}};
$('sModeNew').onclick=()=>setSelMode('new');
$('sModeAdd').onclick=()=>setSelMode('add');
$('sModeSub').onclick=()=>setSelMode('sub');
$('sModeInt').onclick=()=>setSelMode('int');
$('sUndo').onclick=selUndoPoint;
$('sClose').onclick=commitSelPath;
$('sTr').onclick=()=>setTool('transform');
$('sInv').onclick=invertSel;
$('sFill').onclick=()=>fillSel();
$('sErase').onclick=()=>eraseSel(false);
$('sClear').onclick=()=>{if(S.selPts.length>0)cancelOpenPath();else clearSel()};
$('bLayers').onclick=()=>panel('pL');
$('bPersp').onclick=()=>panel('pV');
$('bMenu').onclick=()=>$('menu').hidden=!$('menu').hidden;
$('bTimelapse').onclick=()=>{closeTransform(true);openTimelapse()};
$('menu').addEventListener('click',e=>{if(e.target.tagName==='BUTTON')$('menu').hidden=true});
$('menu').addEventListener('change',()=>$('menu').hidden=true);
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>setTool(b.dataset.t));
$('size').oninput=e=>{if(!S.brush[S.tool])return;S.brush[S.tool].size=+e.target.value;$('vSize').textContent=e.target.value;sizeRing()};
$('size').onchange=()=>{S.ring=null;draw()};
$('opa').oninput=e=>{if(!S.brush[S.tool])return;S.brush[S.tool].op=+e.target.value;$('vOp').textContent=e.target.value+'%'};
$('vAdd').onclick=()=>{if(!S.showGuides){S.showGuides=true;syncGuidesBtn()}S.adding={lines:[]};S.pending=null;say('Trace une 1re arête qui fuit vers ce point.');draw()};
$('bSnap').onclick=e=>{S.snap=!S.snap;e.currentTarget.classList.toggle('on',S.snap)};
$('bGuides').onclick=()=>{S.showGuides=!S.showGuides;syncGuidesBtn();say(S.showGuides?'Guides affichés':'Guides masqués');draw()};
$('bFs').onclick=toggleFs;
$('fsExit').onclick=toggleFs;
$('rotReset').onclick=resetRot;
$('bFit').onclick=()=>animateCam('fit');
addEventListener('resize',draw);
new ResizeObserver(draw).observe($('stage'));
const cv=$('curve'),cc=cv.getContext('2d');
function lut(pts){
  const n=pts.length,s=[],m=[],out=new Uint8ClampedArray(256);
  for(let i=0;i<n-1;i++)s[i]=(pts[i+1][1]-pts[i][1])/(pts[i+1][0]-pts[i][0]);
  for(let i=0;i<n;i++)m[i]=i===0?s[0]:i===n-1?s[n-2]:s[i-1]*s[i]<=0?0:2/(1/s[i-1]+1/s[i]);
  for(let x=0;x<256;x++){
    if(x<=pts[0][0]){out[x]=pts[0][1];continue}
    if(x>=pts[n-1][0]){out[x]=pts[n-1][1];continue}
    let i=0;while(x>pts[i+1][0])i++;
    const h=pts[i+1][0]-pts[i][0],t=(x-pts[i][0])/h,t2=t*t,t3=t2*t;
    out[x]=(2*t3-3*t2+1)*pts[i][1]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*pts[i+1][1]+(t3-t2)*h*m[i+1];
  }
  return out;
}
let craf=0;
function preview(){
  if(craf)return;craf=requestAnimationFrame(()=>{craf=0;renderCurvesNow()});
}
function plot(t){
  cc.fillStyle='#1c2027';cc.fillRect(0,0,256,256);
  const h=S.curves.hist[S.curves.mode],mx=Math.max(1,...h);cc.fillStyle='#4a5261';
  h.forEach((n,x)=>{const y=Math.sqrt(n/mx)*256;cc.fillRect(x,256-y,1,y)});
  cc.strokeStyle='#fff';cc.lineWidth=2;cc.beginPath();
  for(let x=0;x<256;x++)cc[x?'lineTo':'moveTo'](x,255-t[x]);cc.stroke();
  cc.fillStyle='#4c93f0';for(const [x,y] of S.curves.pts){cc.beginPath();cc.arc(x,255-y,6,0,7);cc.fill()}
}
$('bCurves').onclick=openCurves;
$('cOk').onclick=()=>closeCurves(true);
$('cNo').onclick=()=>closeCurves(false);
$('cVal').onclick=()=>setCurveMode('v');
$('cAlpha').onclick=()=>setCurveMode('a');
$('cReset').onclick=()=>setCurveMode(S.curves.mode);
let cdrag=null,tap={t:0};
const cpt=e=>{const r=cv.getBoundingClientRect();return[clamp((e.clientX-r.left)/r.width*255,0,255),clamp(255-(e.clientY-r.top)/r.height*255,0,255)]};
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetPointers();S.cb.tlPause?.();if(!S.cur&&!S.curves){freeTempCanvases();autosave()}}});
(async()=>{
  newDoc(2560,1440);clearTimeout(at);
  initTimelapse();
  try{
    const db=await idb(),r=db.transaction('p').objectStore('p').get('last');
    const p=await new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=rej});
    if(p&&!S.undo.length){await load(p);say('Dernier dessin repris.')}
  }catch(e){}
})();

export { syncGuidesBtn, newDoc };
