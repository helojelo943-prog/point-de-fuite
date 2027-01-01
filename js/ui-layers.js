import { $, GROUP_COLORS, S, activeLayer, ancestorColors, clamp, collectSubtreeIndices, el, groupDepth, hasAncestorInSet, ib, icon, isDescendant, isHiddenByVis, layer, maxSubtreeDepth, mk, mkMask, say, snapshotState } from './state.js';
import { pushState } from './history.js';
import { closeTransform, selUi } from './tools.js';
import { applyMaskToCanvas, draw, hasSel } from './render.js';
import { toneCanvas, TONE_DEFAULT } from './tone.js';
import { dirty } from './io.js';
import { syncGuidesBtn } from './app.js';

let dragGhost=null,suppressClick=false;
function thumb(l,isMask){
  const c=el('canvas',{className:'thumb'+(isMask?' maskThumb':''),width:76,height:64}),ctx=c.getContext('2d'),k=Math.min(76/S.W,64/S.H);
  if(isMask){
    ctx.fillStyle='#000';ctx.fillRect(0,0,76,64);
    if(l.mask)ctx.drawImage(l.mask.c,(76-S.W*k)/2,(64-S.H*k)/2,S.W*k,S.H*k);
  }else if(l.c){
    ctx.drawImage(l.c,(76-S.W*k)/2,(64-S.H*k)/2,S.W*k,S.H*k);
  }
  return c;
}
function makeRails(colors){
  if(!colors.length)return null;
  const wrap=el('span',{className:'lrails'});
  for(const col of colors){
    const r=el('span',{className:'lrail'});r.style.setProperty('--rc',col);
    wrap.append(r);
  }
  return wrap;
}
function showDragGhost(node,x,y){
  hideDragGhost();
  const g=el('div',{id:'layerGhost'});
  if(node.type==='group'){
    const d=el('span',{className:'gdot'});d.style.background=node.color||GROUP_COLORS[0];
    g.append(d);
  }else{
    g.append(thumb(node,false));
  }
  g.append(el('span',{textContent:node.name}));
  g.style.left=x+'px';g.style.top=y+'px';
  document.body.append(g);dragGhost=g;
}
function moveDragGhost(x,y){
  if(dragGhost){dragGhost.style.left=x+'px';dragGhost.style.top=y+'px'}
}
function hideDragGhost(){
  if(dragGhost){dragGhost.remove();dragGhost=null}
}
function clearDropIndicators(){
  document.querySelectorAll('#layers .item').forEach(x=>x.classList.remove('drop-above','drop-below','drop-in'));
}
function flashMoved(id){
  S.justMovedId=id;clearTimeout(S.justMovedTimer);
  S.justMovedTimer=setTimeout(()=>{S.justMovedId=null;document.querySelectorAll('#layers .just-moved').forEach(x=>x.classList.remove('just-moved'))},750);
}
let dragState=null;
function bindLayerGestures(row,node,idx){
  let sx=0,sy=0,pid=null,timer=null,dragging=false,swiped=false,fromGrip=false,scrollRaf=0,lastY=0;
  const autoScroll=()=>{
    if(!dragging)return;
    const side=$('side'),r=side.getBoundingClientRect();
    if(lastY<r.top+40)side.scrollTop-=8;
    else if(lastY>r.bottom-40)side.scrollTop+=8;
    scrollRaf=requestAnimationFrame(autoScroll);
  };
  const startDrag=(x,y)=>{
    if(dragging||S.curves)return;
    dragging=true;swiped=false;clearTimeout(timer);timer=null;
    dragState={dragId:node.id,targetId:null,mode:null};
    row.classList.remove('swipe-add','swipe-rem');row.style.transform='';
    row.classList.add('dragging');
    showDragGhost(node,x,y);
    navigator.vibrate?.(10);
    try{row.setPointerCapture(pid)}catch(_){}
    lastY=y;scrollRaf=requestAnimationFrame(autoScroll);
  };
  const updateDropTarget=(x,y)=>{
    clearDropIndicators();lastY=y;moveDragGhost(x,y);
    const elUnder=document.elementFromPoint(x,y);
    const rawTarget=elUnder?.closest?.('#layers .item[data-id], #layers .item[data-owner-id]');
    if(!rawTarget){dragState.targetId=null;dragState.mode=null;return}
    const isMaskHit=!rawTarget.dataset.id;
    const tid=rawTarget.dataset.id||rawTarget.dataset.ownerId;
    if(!tid||tid===node.id||isDescendant(tid,node.id)){dragState.targetId=null;dragState.mode=null;return}
    const tn=S.layers.find(x=>x.id===tid);if(!tn)return;
    let mode;
    if(isMaskHit){
      mode='below';
    }else{
      const rect=rawTarget.getBoundingClientRect(),rel=(y-rect.top)/Math.max(1,rect.height);
      if(tn.type==='group'&&rel>0.26&&rel<0.74)mode='in';
      else mode=rel<0.5?'above':'below';
    }
    if(mode==='in'&&node.type==='group'){
      const newDepth=groupDepth(tn)+1;
      if(newDepth+maxSubtreeDepth(node)>2)mode='above';
    }
    dragState.targetId=tid;dragState.mode=mode;
    rawTarget.classList.add(mode==='in'?'drop-in':mode==='above'?'drop-above':'drop-below');
  };
  const finish=(e)=>{
    if(e&&e.pointerId!==pid)return;
    clearTimeout(timer);timer=null;cancelAnimationFrame(scrollRaf);
    row.classList.remove('swipe-add','swipe-rem');row.style.transform='';
    if(dragging){
      dragging=false;row.classList.remove('dragging');hideDragGhost();clearDropIndicators();
      suppressClick=true;setTimeout(()=>{suppressClick=false},80);
      if(e&&e.type!=='pointercancel'&&dragState&&dragState.targetId&&dragState.targetId!==node.id){
        applyDrop(dragState.dragId,dragState.targetId,dragState.mode);
      }
      dragState=null;
    }else if(swiped){
      swiped=false;
      suppressClick=true;setTimeout(()=>{suppressClick=false},80);
      ui();
    }
    pid=null;fromGrip=false;
  };
  row.addEventListener('pointerdown',e=>{
    if(e.button>0)return;
    if(e.target.closest('button,input'))return;
    fromGrip=!!e.target.closest('.lgrip');
    pid=e.pointerId;sx=e.clientX;sy=e.clientY;lastY=sy;swiped=false;dragging=false;
    if(fromGrip){
      e.preventDefault();try{row.setPointerCapture(pid)}catch(_){}
    }else{
      timer=setTimeout(()=>startDrag(sx,sy),220);
    }
  });
  row.addEventListener('pointermove',e=>{
    if(e.pointerId!==pid)return;
    const dx=e.clientX-sx,dy=e.clientY-sy;
    if(!dragging){
      if(fromGrip){
        if(Math.hypot(dx,dy)>=4)startDrag(e.clientX,e.clientY);
        return;
      }
      if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){clearTimeout(timer);timer=null;return}
      if(Math.abs(dx)>14&&Math.abs(dx)>Math.abs(dy)*1.3){
        clearTimeout(timer);timer=null;try{row.setPointerCapture(pid)}catch(_){}
        const clampDx=clamp(dx,-38,38);
        row.style.transform=`translateX(${clampDx*0.55}px)`;
        row.classList.toggle('swipe-add',dx>18);
        row.classList.toggle('swipe-rem',dx<-18);
        if(!swiped&&Math.abs(dx)>36){
          swiped=true;
          if(dx>0)S.multiSel.add(node.id);else S.multiSel.delete(node.id);
          navigator.vibrate?.(8);
        }
      }
      return;
    }
    e.preventDefault();
    updateDropTarget(e.clientX,e.clientY);
  });
  row.addEventListener('pointerup',finish);
  row.addEventListener('pointercancel',finish);
}
function applyDrop(dragId,targetId,mode){
  const dIdx=S.layers.findIndex(x=>x.id===dragId),tIdx=S.layers.findIndex(x=>x.id===targetId);
  if(dIdx<0||tIdx<0||dragId===targetId||isDescendant(targetId,dragId))return;
  const dNode=S.layers[dIdx],tNode=S.layers[tIdx];
  if(mode==='in'&&tNode.type==='group'){
    const newDepth=groupDepth(tNode)+1;
    if(dNode.type==='group'&&newDepth+maxSubtreeDepth(dNode)>2){say('Profondeur max atteinte (3 niveaux).');return}
    const s=snapshotState();
    dNode.parentId=tNode.id;tNode.collapsed=false;
    S.layers.splice(dIdx,1);
    let ins=S.layers.findIndex(x=>x.id===targetId);
    for(let k=0;k<S.layers.length;k++)if((S.layers[k].parentId??null)===tNode.id)ins=Math.max(ins,k+1);
    S.layers.splice(ins,0,dNode);
    S.active=S.layers.indexOf(dNode);flashMoved(dNode.id);pushState(s);ui();dirty();
    say(`Déplacé dans « ${tNode.name} »`);
  }else{
    const newParentId=tNode.parentId??null;
    const newParent=newParentId?S.layers.find(x=>x.id===newParentId):null;
    const newDepth=newParent?groupDepth(newParent)+1:0;
    if(dNode.type==='group'&&newDepth+maxSubtreeDepth(dNode)>2){say('Profondeur max atteinte (3 niveaux).');return}
    const prevParent=dNode.parentId??null;
    const s=snapshotState();
    dNode.parentId=newParentId;
    S.layers.splice(dIdx,1);
    const nt=S.layers.findIndex(x=>x.id===targetId);
    const ins=mode==='above'?nt+1:nt;
    S.layers.splice(ins,0,dNode);
    const movedIdx=S.layers.indexOf(dNode);
    if(movedIdx===dIdx&&prevParent===newParentId)return;
    S.active=movedIdx;flashMoved(dNode.id);pushState(s);ui();dirty();
  }
}
function selectNode(i,wantMask){
  if(suppressClick||S.curves)return;
  const n=S.layers[i];if(!n)return;
  if(wantMask&&!n.mask)return;
  closeTransform(true);
  S.active=i;S.editMask=!!wantMask;ui();
}
function buildLayerRows(container,parentId,depth){
  for(let i=S.layers.length-1;i>=0;i--){
    const l=S.layers[i];
    if((l.parentId??null)!==parentId)continue;
    const isAct=i===S.active,isSel=S.multiSel.has(l.id),isGrp=l.type==='group';
    const isOpOpen=S.openOpId===l.id;
    const hiddenAnc=isHiddenByVis(l);
    const aCols=ancestorColors(l);
    const nodeWrap=el('div',{className:'lnode'});
    const rowCls='item'+(isAct&&!S.editMask?' on':'')+(isAct&&S.editMask?' mask-editing':'')+(isSel?' msel':'')+(isGrp?' is-group':'')+(l.mask?' has-mask':'')+(!l.vis||hiddenAnc?' is-dim':'')+(S.justMovedId===l.id?' just-moved':'');
    const row=el('div',{className:rowCls});
    row.dataset.id=l.id;
    const rails=makeRails(aCols);if(rails)row.append(rails);
    const grip=el('span',{className:'lgrip',title:'Glisser pour réorganiser',ariaLabel:'Déplacer'},icon('grip'));
    row.append(grip);
    if(isGrp){
      const chev=ib(l.collapsed?'chevR':'chevD',l.collapsed?'Déplier le groupe':'Replier le groupe',false,e=>{e.stopPropagation();const s=snapshotState();l.collapsed=!l.collapsed;pushState(s);ui();dirty()});
      chev.classList.add('lchev');
      const dot=el('button',{className:'gdot',title:'Changer la couleur du groupe',ariaLabel:'Couleur du groupe',onclick:e=>{e.stopPropagation();const s=snapshotState(),ci=(GROUP_COLORS.indexOf(l.color)+1)%GROUP_COLORS.length;l.color=GROUP_COLORS[ci];pushState(s);ui();dirty()}});
      dot.style.background=l.color||GROUP_COLORS[0];
      const fi=el('span',{className:'gficon'},icon('folder'));
      fi.style.color=l.color||GROUP_COLORS[0];
      row.append(chev,dot,fi);
    }else{
      row.append(thumb(l,false));
    }
    const main=el('div',{className:'lmain'});
    const nameEl=el('span',{className:'lname',textContent:l.name});
    main.append(nameEl);
    if(isGrp){
      const cc=S.layers.filter(x=>x.parentId===l.id).length;
      main.append(el('span',{className:'lsub',textContent:cc+(cc>1?' éléments':' élément')+(l.collapsed?' · replié':'')}));
    }
    if(!isGrp&&l.lockA)main.append(el('span',{className:'lsub',textContent:'Alpha verrouillé'}));
    if(!isGrp&&l.tone?.on)main.append(el('span',{className:'lsub',textContent:'Trame '+l.tone.lpi+' · '+l.tone.angle+'°'}));
    row.append(main);
    if(isSel)row.append(el('span',{className:'mcheck',title:'Sélectionné'},icon('checkS')));
    const pct=Math.round(l.op*100);
    const opBtn=el('button',{className:'opbtn'+(isOpOpen?' on':(pct<100?' mod':'')),textContent:pct+'%',title:'Options de '+l.name+' (nom, opacité)',ariaLabel:'Options de '+l.name,onclick:e=>{e.stopPropagation();S.openOpId=S.openOpId===l.id?null:l.id;ui()}});
    nameEl.addEventListener('dblclick',e=>{e.stopPropagation();if(S.curves)return;S.openOpId=l.id;ui();const inp=document.querySelector('#layers .item[data-id="'+l.id+'"]')?.parentElement?.querySelector('.nameinp');if(inp){inp.focus();inp.select()}});
    const eye=ib(l.vis?'eye':'eyeoff',l.vis?'Masquer':'Afficher',false,e=>{e.stopPropagation();const s=snapshotState();l.vis=!l.vis;pushState(s);ui();dirty()});
    eye.classList.add('leye');
    row.append(opBtn,eye);
    row.addEventListener('click',e=>{if(e.target.closest('button,input'))return;selectNode(i,false)});
    bindLayerGestures(row,l,i);
    nodeWrap.append(row);
    if(isOpOpen){
      let before=null;
      const valEl=el('span',{className:'opval',textContent:pct+'%'});
      const rng=el('input',{type:'range',min:0,max:100,value:pct,ariaLabel:'Opacité de '+l.name,
        oninput:e=>{before=before||snapshotState();l.op=e.target.value/100;valEl.textContent=e.target.value+'%';opBtn.textContent=e.target.value+'%';opBtn.classList.toggle('mod',+e.target.value<100);draw()},
        onchange:()=>{if(before)pushState(before);before=null;dirty()}});
      let cancelRename=false;
      const nameInp=el('input',{type:'text',className:'nameinp',value:l.name,maxLength:60,ariaLabel:'Nom de '+l.name,placeholder:'Nom du calque'});
      const commitRename=()=>{
        if(cancelRename){cancelRename=false;nameInp.value=l.name;return}
        if(!S.layers.includes(l))return;
        const next=nameInp.value.trim();
        if(!next){nameInp.value=l.name;return}
        if(next===l.name){nameInp.value=next;return}
        const s=snapshotState();
        l.name=next;
        pushState(s);
        nameEl.textContent=next;
        opBtn.title='Options de '+next+' (nom, opacité)';
        opBtn.ariaLabel='Options de '+next;
        rng.ariaLabel='Opacité de '+next;
        nameInp.ariaLabel='Nom de '+next;
        nameInp.value=next;
        const mSub=nodeWrap.querySelector('.item.is-mask .lsub');
        if(mSub)mSub.textContent=next;
        dirty();
      };
      nameInp.addEventListener('keydown',e=>{
        e.stopPropagation();
        if(e.key==='Enter'){e.preventDefault();nameInp.blur()}
        else if(e.key==='Escape'){e.preventDefault();cancelRename=true;nameInp.blur()}
      });
      nameInp.addEventListener('blur',commitRename);
      const nameOk=ib('check','Valider le nom',false,e=>{e.stopPropagation();commitRename();nameInp.blur()});
      nameOk.classList.add('nameok');
      nameOk.addEventListener('pointerdown',e=>e.preventDefault());
      const nameRow=el('div',{className:'opdrawer'});
      const nrRails=makeRails(aCols);if(nrRails)nameRow.append(nrRails);
      nameRow.append(el('span',{textContent:'Nom',style:'opacity:.75'}),nameInp,nameOk);
      nodeWrap.append(nameRow);
      const drawer=el('div',{className:'opdrawer'});
      const drRails=makeRails(aCols);if(drRails)drawer.append(drRails);
      drawer.append(el('span',{textContent:l.tone?.on?'Valeur':'Opacité',style:'opacity:.75'}),rng,valEl);
      nodeWrap.append(drawer);
      if(!isGrp){
        const on=!!l.tone?.on;
        const box=el('div',{className:'opdrawer tonebox'});
        box.append(el('button',{className:'tonebtn'+(l.lockA?' on':''),textContent:l.lockA?'Alpha verrouillé':"Verrouiller l'alpha",
          onclick:()=>{const s=snapshotState();l.lockA=!l.lockA;pushState(s);ui();dirty()}}));
        box.append(el('button',{className:'tonebtn'+(on?' on':''),textContent:on?'Trame activée':'Activer la trame',
          onclick:()=>{const s=snapshotState();l.tone={...TONE_DEFAULT,...l.tone,on:!on};pushState(s);ui();dirty()}}));
        if(on){
          const slider=(label,key,min,max,unit)=>{
            let prev=null;
            const val=el('span',{className:'opval',textContent:l.tone[key]+unit});
            const inp=el('input',{type:'range',min,max,value:l.tone[key],ariaLabel:label,
              oninput:e=>{prev=prev||snapshotState();l.tone={...l.tone,[key]:+e.target.value};val.textContent=e.target.value+unit;draw()},
              onchange:()=>{if(prev)pushState(prev);prev=null;ui();dirty()}});
            return el('div',{className:'tonerow'},el('span',{textContent:label,style:'opacity:.75'}),inp,val);
          };
          box.append(slider('Densité','lpi',20,85,' lpi'),slider('Angle','angle',0,90,'°'));
        }
        nodeWrap.append(box);
      }
    }
    if(l.mask){
      const mRow=el('div',{className:'item is-mask'+(isAct&&S.editMask?' on':'')+(!l.mask.vis||!l.vis||hiddenAnc?' is-dim':'')});
      mRow.dataset.ownerId=l.id;
      const mRails=makeRails(aCols);if(mRails)mRow.append(mRails);
      mRow.append(el('span',{className:'mlink'}));
      mRow.append(thumb(l,true));
      const mMain=el('div',{className:'lmain'});
      mMain.append(el('span',{className:'mbadge',textContent:isGrp?'Masque · Groupe':'Masque'}));
      mMain.append(el('span',{className:'lsub',textContent:l.name}));
      const mEye=ib(l.mask.vis?'eye':'eyeoff',l.mask.vis?'Désactiver le masque':'Activer le masque',false,e=>{e.stopPropagation();const s=snapshotState();l.mask.vis=!l.mask.vis;pushState(s);ui();dirty()});
      mEye.classList.add('leye');
      mRow.append(mMain,mEye);
      mRow.addEventListener('click',e=>{if(e.target.closest('button,input'))return;selectNode(i,true)});
      nodeWrap.append(mRow);
    }
    container.append(nodeWrap);
    if(isGrp&&!l.collapsed&&depth<2)buildLayerRows(container,l.id,depth+1);
  }
}
function ui(){
  const al=activeLayer();
  if(S.editMask&&(!al||!al.mask))S.editMask=false;
  const msBar=$('mselBar');
  if(S.multiSel.size>0){
    msBar.hidden=false;
    msBar.replaceChildren(
      el('span',{textContent:S.multiSel.size+(S.multiSel.size>1?' sélectionnés':' sélectionné')}),
      el('button',{textContent:'Tout déselect.',onclick:()=>{S.multiSel.clear();ui()}})
    );
  }else{msBar.hidden=true;msBar.replaceChildren()}
  const lm=$('lMask');
  if(lm){
    lm.classList.toggle('on',!!(al&&al.mask&&S.editMask));
    lm.title=al&&al.mask?(S.editMask?'Revenir au calque / groupe':'Éditer le masque'):'Ajouter un masque';
  }
  const ld=$('lDel');
  if(ld)ld.title=S.multiSel.size>0?'Supprimer la sélection ('+S.multiSel.size+')':(S.editMask&&al?.mask?'Supprimer le masque':'Supprimer');
  const lg=$('lGroup');
  if(lg){
    lg.classList.toggle('on',S.multiSel.size>0);
    lg.title=S.multiSel.size>0?'Grouper la sélection ('+S.multiSel.size+')':'Nouveau groupe';
  }
  const L=$('layers');L.replaceChildren();
  if(!$('side').hidden&&!$('pL').hidden)buildLayerRows(L,null,0);
  const G=$('guides');G.replaceChildren();
  const tg=S.guides.thirds;
  G.append(el('div',{className:'item'+(tg.vis?' on':'')},
    el('div',{className:'row'},
      el('button',{
        className:'guide-btn'+(tg.vis?' on':''),
        ariaLabel:'Règle des tiers',
        onclick:()=>{
          tg.vis=!tg.vis;
          if(tg.vis&&!S.showGuides){S.showGuides=true;syncGuidesBtn();say('Guides affichés')}
          ui();dirty();
        }
      },icon('thirds'),el('span',{textContent:'Règle des tiers'})),
      ...(tg.vis?[el('input',{
        type:'color',value:tg.color,ariaLabel:'Couleur de la règle des tiers',
        oninput:e=>{tg.color=e.target.value;draw();dirty()}
      })]:[])
    ),
    ...(tg.vis?[el('div',{className:'row'},
      icon('eye'),
      el('input',{
        type:'range',min:5,max:100,value:Math.round(tg.op*100),ariaLabel:'Opacité de la règle des tiers',
        oninput:e=>{tg.op=+e.target.value/100;draw();dirty()}
      })
    )]:[])
  ));
  const V=$('vps');V.replaceChildren();
  S.vps.forEach((v,i)=>{
    const tog=(n,label,on,fn)=>ib(n,label,on,()=>{fn();ui();dirty()});
    const rng=(n,label,min,max,val,set)=>el('div',{className:'row'},icon(n),el('input',{type:'range',min,max,value:val,ariaLabel:label,oninput:e=>{set(+e.target.value);draw();dirty()}}));
    V.append(el('div',{className:'item'},
      el('div',{className:'row'},
        el('input',{type:'color',value:v.color,ariaLabel:'Couleur',oninput:e=>{v.color=e.target.value;draw();dirty()}}),
        tog(v.vis?'eye':'eyeoff','Afficher ou masquer',false,()=>v.vis=!v.vis),
        tog(v.lock?'lock':'unlock','Verrouiller',v.lock,()=>v.lock=!v.lock),
        tog('target','Aimanter seulement sur ce point',S.forced===v.id,()=>S.forced=S.forced===v.id?null:v.id),
        tog('horizon',"Utiliser pour l'horizon",v.horizon,()=>v.horizon=!v.horizon)),
      rng('eye','Opacité des lignes',5,100,v.op*100,n=>v.op=n/100),
      rng('vp','Nombre de lignes',4,120,v.dens,n=>v.dens=n),
      el('div',{className:'row'},
        ib('line','Ajouter une ligne à ce point',false,()=>{if(!S.showGuides){S.showGuides=true;syncGuidesBtn()}S.adding={target:v};say('Trace une arête de plus pour ce point.')}),
        ib('trash','Supprimer ce point',false,()=>{const s=snapshotState();S.vps.splice(i,1);if(S.forced===v.id)S.forced=null;pushState(s);ui();dirty()}))));
  });
  if(S.brush[S.tool]){$('size').value=S.brush[S.tool].size;$('opa').value=S.brush[S.tool].op}
  $('size').disabled=$('opa').disabled=!S.brush[S.tool];
  $('vSize').textContent=S.brush[S.tool]?S.brush[S.tool].size:'';$('vOp').textContent=S.brush[S.tool]?S.brush[S.tool].op+'%':'';
  document.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===S.tool));
  syncGuidesBtn();
  selUi();
  draw();
}
function panel(id){
  const open=$('side').hidden||$(id).hidden;
  $('side').hidden=!open;$('pL').hidden=id!=='pL';$('pV').hidden=id!=='pV';$('menu').hidden=true;
  $('bLayers').classList.toggle('on',open&&id==='pL');$('bPersp').classList.toggle('on',open&&id==='pV');ui();
}
function ops(fn){if(S.curves||S.cur)return;closeTransform(true);const s=snapshotState();if(fn()===false)return;pushState(s);ui();dirty()}
$('lAdd').onclick=()=>ops(()=>{
  const a=S.layers[S.active];
  const isGrp=a&&a.type==='group';
  const pid=isGrp?a.id:(a?a.parentId:null);
  if(isGrp)a.collapsed=false;
  const n=layer('Calque '+(S.layers.filter(x=>x.type!=='group').length+1),{parentId:pid});
  let ins=isGrp?S.active:S.active+1;
  if(isGrp)for(let k=0;k<S.layers.length;k++)if((S.layers[k].parentId??null)===pid)ins=Math.max(ins,k+1);
  S.layers.splice(ins,0,n);S.active=S.layers.indexOf(n);S.editMask=false;S.multiSel.clear();
  flashMoved(n.id);
});
$('lGroup').onclick=()=>ops(()=>{
  if(S.multiSel.size>0){
    const topNodes=[...S.multiSel].map(id=>S.layers.find(x=>x.id===id)).filter(n=>n&&!hasAncestorInSet(n,S.multiSel));
    if(!topNodes.length)return false;
    const selIdx=topNodes.map(n=>S.layers.indexOf(n)).sort((a,b)=>a-b);
    const first=S.layers[selIdx[0]],pid=first.parentId??null;
    const parentG=pid?S.layers.find(x=>x.id===pid):null;
    const newDepth=parentG?groupDepth(parentG)+1:0;
    const extra=Math.max(0,...topNodes.map(n=>n.type==='group'?1+maxSubtreeDepth(n):0));
    if(newDepth+extra>2){say('Profondeur max atteinte (3 niveaux).');return false}
    const gCnt=S.layers.filter(x=>x.type==='group').length;
    const g=layer('Groupe '+(gCnt+1),{type:'group',parentId:pid,color:GROUP_COLORS[gCnt%GROUP_COLORS.length]});
    const insertAt=selIdx[selIdx.length-1]+1;
    S.layers.splice(insertAt,0,g);
    for(const n of topNodes)n.parentId=g.id;
    if(parentG)parentG.collapsed=false;
    S.active=S.layers.indexOf(g);S.editMask=false;S.multiSel.clear();
    flashMoved(g.id);
    return;
  }
  const a=S.layers[S.active];
  const intoGrp=a&&a.type==='group'&&groupDepth(a)<2;
  const pid=intoGrp?a.id:(a?a.parentId:null);
  const gCnt=S.layers.filter(x=>x.type==='group').length;
  const g=layer('Groupe '+(gCnt+1),{type:'group',parentId:pid,color:GROUP_COLORS[gCnt%GROUP_COLORS.length]});
  if(intoGrp){
    a.collapsed=false;
    let ins=S.active;
    for(let k=0;k<S.layers.length;k++)if((S.layers[k].parentId??null)===pid)ins=Math.max(ins,k+1);
    S.layers.splice(ins,0,g);
  }else{
    S.layers.splice(S.active+1,0,g);
    if(a&&a.type==='layer')a.parentId=g.id;
  }
  S.active=S.layers.indexOf(g);S.editMask=false;
  flashMoved(g.id);
});
$('lMask').onclick=()=>ops(()=>{
  const a=S.layers[S.active];if(!a)return false;
  if(!a.mask){
    if(hasSel()){
      const mc=mk(),mx=mc.getContext('2d');
      mx.fillStyle='#fff';mx.fillRect(0,0,S.W,S.H);
      mx.globalCompositeOperation='destination-in';mx.drawImage(S.selMask,0,0);
      mx.globalCompositeOperation='source-over';
      a.mask={c:mc,vis:true};
    }else a.mask=mkMask(true);
    S.editMask=true;
    say(a.type==='group'?'Masque ajouté au groupe (noir = masquer, blanc = afficher)':'Masque ajouté (noir = masquer, blanc = afficher)');
  }else{
    S.editMask=!S.editMask;
    say(S.editMask?'Édition du masque':'Édition du calque');
  }
});
$('lDup').onclick=()=>ops(()=>{
  const a=S.layers[S.active];if(!a)return false;
  if(a.type==='group'){
    const n=layer(a.name+' copie',{type:'group',parentId:a.parentId,op:a.op,vis:a.vis,color:a.color,collapsed:a.collapsed});
    if(a.mask){const mc=mk();mc.getContext('2d').drawImage(a.mask.c,0,0);n.mask={c:mc,vis:a.mask.vis}}
    S.layers.splice(++S.active,0,n);
  }else{
    const n=layer(a.name+' copie',{parentId:a.parentId,op:a.op,vis:a.vis,tone:a.tone,lockA:a.lockA});
    const nx=n.c.getContext('2d');
    nx.drawImage(a.c,0,0);
    if(hasSel()){
      // Avec une sélection active, on conserve uniquement les pixels compris dans S.selMask.
      nx.globalCompositeOperation='destination-in';
      nx.drawImage(S.selMask,0,0);
      nx.globalCompositeOperation='source-over';
      say('Sélection dupliquée sur un nouveau calque');
    }
    if(a.mask){const mc=mk();mc.getContext('2d').drawImage(a.mask.c,0,0);n.mask={c:mc,vis:a.mask.vis}}
    S.layers.splice(++S.active,0,n);
  }
  S.editMask=false;
});
$('lDel').onclick=()=>ops(()=>{
  if(S.multiSel.size>0){
    const toDel=new Set();
    for(const id of S.multiSel){
      toDel.add(id);
      for(const idx of collectSubtreeIndices(id))toDel.add(S.layers[idx].id);
    }
    const keep=S.layers.filter(x=>!toDel.has(x.id));
    if(!keep.length){say('Impossible de tout supprimer.');return false}
    S.layers=keep;S.active=clamp(S.active,0,S.layers.length-1);S.editMask=false;S.multiSel.clear();
    return;
  }
  const a=S.layers[S.active];if(!a)return false;
  if(S.editMask&&a.mask){
    a.mask=null;S.editMask=false;say('Masque supprimé');return;
  }
  if(S.layers.length<2)return false;
  const toDel=new Set([a.id]);
  if(a.type==='group')for(const idx of collectSubtreeIndices(a.id))toDel.add(S.layers[idx].id);
  const keep=S.layers.filter(x=>!toDel.has(x.id));
  if(!keep.length)return false;
  if(S.openOpId&&toDel.has(S.openOpId))S.openOpId=null;
  S.layers=keep;S.active=Math.max(0,Math.min(S.active-1,S.layers.length-1));S.editMask=false;
});
$('lMerge').onclick=()=>ops(()=>{
  const t=S.layers[S.active];if(!t||t.type!=='layer')return false;
  let bIdx=-1;
  for(let i=S.active-1;i>=0;i--){if((S.layers[i].parentId??null)===(t.parentId??null)){bIdx=i;break}}
  if(bIdx<0)return false;
  const b=S.layers[bIdx];
  if(b.type!=='layer'){say('Impossible de fusionner avec un groupe.');return false}
  const n=layer(b.name,{parentId:b.parentId}),c=n.c.getContext('2d');
  for(const l of [b,t]){
    if(!l.vis)continue;
    const mc=l.mask&&l.mask.vis?l.mask.c:null;
    const src=l.tone?.on?toneCanvas(l,l.c,mc,null):mc?applyMaskToCanvas(l.c,mc):l.c;
    c.globalAlpha=l.tone?.on?1:l.op;c.drawImage(src,0,0);
  }
  c.globalAlpha=1;
  S.layers.splice(S.active,1);
  S.layers[bIdx]=n;
  S.active=bIdx;S.editMask=false;
});

export { ui, panel, ops };
