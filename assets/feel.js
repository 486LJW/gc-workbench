'use strict';
// 各层文档各自处理指针、键盘和减弱动态设置。工具 iframe 重建后通过捕获 load 重新接入。
(()=>{
  if (!window.MutationObserver||!window.matchMedia) return;
  const control='button,a[href],summary,select,[role="button"],[role="tab"],[role="switch"],input:is([type="button"],[type="submit"],[type="radio"],[type="checkbox"]),label[for]';
  const rowSelector='tbody tr,.review-row,.request-link,.event-card,.task-card,.book-pick,.collection .tool-list a,.record,.book-metric,.task-item,.task-row,details,.response-card,.todo-item,.feed-row,.overview-sync-item,.catalog-card,.service-card,.cloud-record';
  const digits='[id^="metric-"],#apply-stats dd,.meter dd,#review-count,#pending-count,#my-apply-count,.metric strong,.kpi strong,.kpi-card strong,.stat strong,.value b,.stat-value,.growth-grid dd,.member-real-metrics dd';
  const spring='cubic-bezier(.22,1.38,.36,1)';
  const glass='cubic-bezier(.18,.78,.2,1)';
  const css=`
@media screen {
  :is(${control}) {touch-action:manipulation;-webkit-tap-highlight-color:transparent}
  :is(${control}):focus-visible{outline:3px solid var(--gc-focus,#1476df);outline-offset:3px}
  .dark :focus-visible,.desk-bar :focus-visible{outline-color:#a4d7ff}
  body.active #workspace{overflow:clip;min-width:0}
  .gc-glint{position:fixed;pointer-events:none;z-index:2147483646;overflow:hidden;contain:strict;display:block}
  .gc-glint i{display:block;position:absolute;border-radius:100%;background:radial-gradient(circle,#ffffff95 0%,#84c1ff5e 38%,#589cff13 68%,transparent 72%);pointer-events:none}
  html body dialog::backdrop{background:rgba(12,23,44,.36);backdrop-filter:blur(10px) saturate(1.12)}
  html body dialog{box-shadow:0 26px 100px -22px #07172a61,0 0 0 1px #7391bf20}
  html body :is(input[type="checkbox"],input[type="radio"]){cursor:pointer}
  @media (prefers-reduced-transparency:reduce){html body dialog::backdrop{backdrop-filter:none;background:rgba(12,23,44,.72)}}
}
@media screen and (prefers-reduced-motion:no-preference) {
  html:not([data-gc-fx=off]) body :is(${control}){
    transition-property:transform,opacity,background-color,color,border-color,box-shadow!important;transition-duration:.36s,.18s,.22s,.2s,.22s,.28s!important;transition-timing-function:${spring},ease-out,ease,ease,ease,ease!important;
  }
  @media (hover:hover) and (pointer:fine) {
    html:not([data-gc-fx=off]) body :is(button:not(#reveal,.mode-button,.launch-card),a[href],summary,[role=tab]:not(.mode-button)):not(:disabled,:active,[data-gc-down],.skip):hover{transform:translate3d(0,-1.5px,0)}
    html:not([data-gc-fx=off]) body :is(.segments button,.templates button):not(:active,[data-gc-down]):hover{transform:none}
    html:not([data-gc-fx=off]) body :is(.tool-list a,.item,.book-pick,.book-metric):not(:active,[data-gc-down]):hover{transform:translate3d(0,-3px,0) scale(1.006)}
  }
  html:not([data-gc-fx=off]) body :is(${control}):not(:disabled):is(:active,[data-gc-down]){
    transform:scale(.956)!important;opacity:.83!important;transition-duration:65ms,50ms,80ms,80ms,80ms,80ms!important;transition-timing-function:ease-out!important
  }
  html:not([data-gc-fx=off]) body :is(.request-link,.tool-list a,.item,.book-pick):is(:active,[data-gc-down]){transform:scale(.981)!important}
  html:not([data-gc-fx=off]) body #reveal:is(:active,[data-gc-down]){transform:translateY(-50%) scale(.94)!important}
  html:not([data-gc-fx=off]) body :is(input[type=checkbox],input[type=radio]):active{transform:scale(.84)!important}
  html:not([data-gc-fx=off]) body dialog{
    animation:none!important;opacity:0;transform:translate3d(0,10px,0) scale(.983);
    transition:transform 160ms ease,opacity 150ms ease,display 160ms allow-discrete,overlay 160ms allow-discrete;
  }
  html:not([data-gc-fx=off]) body dialog[open]{opacity:1;transform:none;transition:transform .31s ${glass},opacity .19s ease}
  html:not([data-gc-fx=off]) body dialog::backdrop{opacity:0;transition:opacity .18s,display .18s allow-discrete,overlay .18s allow-discrete}
  html:not([data-gc-fx=off]) body dialog[open]::backdrop{opacity:1}
  @starting-style{
    html:not([data-gc-fx=off]) body dialog[open]{opacity:0;transform:translate3d(0,16px,0) scale(.978)}
    html:not([data-gc-fx=off]) body dialog[open]::backdrop{opacity:0}
  }
  html:not([data-gc-fx=off]) :is(.choices,.panels) button::after{transform-origin:left center;transition:none}
  .directory.expanded,.drawer.open,[role=dialog]:not(dialog,[hidden]){animation:gc-reveal .24s ${glass}}
  @keyframes gc-reveal{from{opacity:0;transform:translate3d(0,-8px,0)}to{opacity:1;transform:none}}
}
@media screen and (prefers-reduced-motion:reduce) {
  html,html body,html body *,html body *::before,html body *::after,html body dialog::backdrop{
    animation:none!important;transition:none!important;transition-duration:0s!important;scroll-behavior:auto!important
  }
  html body :is(${control}):active:not(:disabled){opacity:.78!important}
  html body :is(button:not(#reveal),a[href],summary):not(.skip):is(:hover,:active){transform:none!important}
}`;
  const installed=new WeakSet();
  function attach(doc,level) {
    const win=doc?.defaultView;
    if (!win||!doc.body||installed.has(doc)) return;
    installed.add(doc);
    const root=doc.documentElement, style=doc.createElement('style');
    style.textContent=css;style.id='gc-feel';doc.head.append(style);
    const reduce=win.matchMedia('(prefers-reduced-motion: reduce)');
    const enabled=()=>!reduce.matches&&!doc.hidden&&root.dataset.gcFx!=='off';
    const jobs=new Set();
    function animate(node,frames,ms,extra={}) {
      if (!enabled()||!node?.animate) return;
      const job=node.animate(frames,{duration:ms,easing:glass,...extra});
      jobs.add(job);
      job.onfinish=job.oncancel=()=>jobs.delete(job);return job;
    }
    const jobsOff=()=>{for (const job of jobs) job.cancel();jobs.clear();};
    const listen=(type,fn)=>doc.addEventListener(type,fn,{capture:true,passive:true});
    let held=null;
    function release() {
      if (held) held.removeAttribute('data-gc-down');
      held=null;
    }
    function press(event) {
      const target=event.target.closest?.(control);
      if (!enabled()||!target||target.disabled||event.button>0||event.isPrimary===false) return;
      release();
      held=target;target.setAttribute('data-gc-down','');
      if (target.matches('select,input')) return;
      const rect=target.getBoundingClientRect();
      if (!rect.width||!rect.height) return;
      const mask=doc.createElement('span'),spark=doc.createElement('i');
      mask.className='gc-glint';mask.setAttribute('aria-hidden','true');mask.append(spark);
      const size=Math.min(480,Math.max(rect.width*1.55,rect.height*2));
      const x=event.clientX??rect.left+rect.width/2,y=event.clientY??rect.top+rect.height/2;
      Object.assign(mask.style,{top:rect.top+'px',left:rect.left+'px',width:rect.width+'px',height:rect.height+'px',
        borderRadius:win.getComputedStyle(target).borderRadius});
      Object.assign(spark.style,{width:size+'px',height:size+'px',top:y-rect.top-size/2+'px',left:x-rect.left-size/2+'px'});
      (target.closest('dialog')||doc.body).append(mask);
      const job=animate(spark,[{transform:'scale(.05)',opacity:.85},{transform:'scale(1)',opacity:0}],440);
      if (job) job.finished.then(()=>mask.remove(),()=>mask.remove());else mask.remove();
    }
    listen('pointerdown',press);
    for (const type of ['pointerup','pointercancel','keyup','dragstart','scroll']) listen(type,release);
    win.addEventListener('blur',release);
    listen('keydown',e=>{
      if (!e.repeat&&[' ','Enter'].includes(e.key)&&!e.target.matches('input,select,textarea')) press(e);
      const group=e.target.closest?.('.choices,.panels,.segments');
      if (group&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
        const all=[...group.querySelectorAll('button:not(:disabled)')];
        const i=e.key==='Home'?0:e.key==='End'?all.length-1:(all.indexOf(e.target)+(e.key==='ArrowLeft'?-1:1)+all.length)%all.length;
        all[i]?.focus();all[i]?.click();
      }
    });
    listen('change',e=>{
      if (e.target.matches('input[type=checkbox],input[type=radio]'))
        animate(e.target,[{transform:'scale(.8)'},{transform:'scale(1.22)',offset:.38},{transform:'scale(1)'}],270);
    });
    listen('click',e=>{
      if (!enabled()) return;
      const button=e.target.closest?.('button,[role=tab]');
      if (button?.getAttribute('role')==='switch') animate(button,[{transform:'scale(.9)'},{transform:'scale(1.04)'},{transform:'none'}],260);
      const nav=button?.closest('.choices,.panels,.segments,.tabs,.seg,[role=tablist]');
      if (!nav||nav.querySelector('.tab-line')) return;
      const old=nav.querySelector('button[aria-pressed=true],button[aria-selected=true],button.active,button.on');
      if (!old||old===button) return;
      const a=old.getBoundingClientRect();
      win.requestAnimationFrame(()=>{
        if (!button.isConnected) return;
        const b=button.getBoundingClientRect();
        if (!b.width) return;
        const frames=[{transform:'translate3d('+(a.left-b.left)+'px,'+(a.top-b.top)+'px,0) scaleX('+a.width/b.width+')'},{transform:'none'}];
        if (nav.matches('.choices,.panels')&&win.getComputedStyle(button,'::after').display!=='none') animate(button,frames,355,{pseudoElement:'::after'});
        else {
          const line=doc.createElement('span');
          Object.assign(line.style,{position:'fixed',pointerEvents:'none',zIndex:50,background:'#3289ed',borderRadius:'3px',
            top:b.bottom-3+'px',left:b.left+'px',height:'3px',width:b.width+'px',transformOrigin:'left'});
          doc.body.append(line);
          const slide=animate(line,[...frames,{transform:'none',opacity:0}],420);
          if (slide) slide.finished.then(()=>line.remove(),()=>line.remove());else line.remove();
        }
      });
    });
    function entrance(node) {
      if (!node?.getClientRects().length) return;
      animate(node,[{opacity:.3,transform:'translate3d(0,8px,0)'},{opacity:1,transform:'none'}],260);
    }
    const arrive=node=>node?.matches?.(rowSelector);
    const watch=new win.MutationObserver(events=>{
      if (!enabled()) {if (jobs.size) jobsOff();return;}
      const numbers=new Set(),rows=new Set();
      for (const {target,addedNodes,attributeName} of events) {
        if (attributeName==='hidden'&&!target.hidden&&target.matches('.manager-body>section,#apply-detail,#apply-form,#apply-overview,.collection,#home')) entrance(target);
        if (!addedNodes.length||target.nodeType!==1) continue;
        if (target.matches(digits)) numbers.add(target);
        for (const node of addedNodes) {
          if (node.nodeType!==1||node.matches('svg,style,script,.gc-glint')) continue;
          if (arrive(node)&&rows.size<12) rows.add(node);
          if (target.matches('#apply-stats,.growth-grid,.member-real-metrics')) numbers.add(node.querySelector('dd'));
        }
      }
      let index=0;
      for (const row of rows) {
        if (!row.isConnected||!row.getClientRects().length) continue;
        animate(row,[{opacity:.36,transform:'translate3d(0,7px,0)'},{opacity:1,transform:'none'}],245,
          {delay:Math.min(index++,8)*21,fill:'backwards'});
      }
      for (const node of numbers) if (node&&/\d/.test(node.textContent)&&node.getClientRects().length)
        animate(node,[{opacity:.25,transform:'translate3d(0,.45em,0)'},{opacity:1,transform:'none'}],320);
    });
    watch.observe(root,{attributes:true,attributeFilter:['hidden','data-gc-fx'],childList:true,subtree:true});
    const light=doc.querySelector('.showcase .lights,.manager-intro .lights,#hero .aurora');
    let scheduled=false;
    function depth() {
      scheduled=false;
      if (!light) return;
      if (!enabled()) {light.style.removeProperty('transform');return;}
      const dy=Math.min(28,Math.max(0,win.scrollY*.055));
      light.style.transform=(light.matches('.showcase .lights')?'translateX(-50%) ':'')+'translate3d(0,'+dy+'px,0)';
    }
    if (light) win.addEventListener('scroll',()=>{
      if (enabled()&&!scheduled){scheduled=true;win.requestAnimationFrame(depth);}
    },{passive:true});
    reduce.addEventListener('change',()=>{if (!enabled()) {release();jobsOff();} depth();});
    win.addEventListener('pagehide',()=>{release();jobsOff();});
    if (level<2) listen('load',e=>{
      if (e.target.matches?.('iframe#desk,iframe#tool')) {
        const inner=e.target.contentDocument;
        if (inner?.body?.childElementCount) attach(inner,level+1);
      }
    });
    if (level===2) {
      const backwards=win.parent.document.getElementById('workspace')?.dataset.direction==='back';
      animate(win.frameElement,[{opacity:.2,transform:'translate3d('+(backwards?-12:12)+'px,0,0)'},{opacity:1,transform:'none'}],290);
    }
  }
  attach(document,0);
})();
