'use strict';
window.MemberDesk=(()=>{
  const {el,button,card,chip,watch,stamp,now,addMinutes,loan,period,resourceStatus,states,training}=Participation;
  const $=id=>document.getElementById(id),api=window.Account;
  const modes=[
    ['活动','活动与日程',[
      ['events','活动大厅','浏览活动，报名或候补','#ff573e','#da2542'],
      ['scheduleme','我的日程','查看场次，到场签到','#1895fa','#3756de'],
      ['learn','培训带练','选一门课，准备练习','#0cc3aa','#008c8d'],
      ['news','通知公告','公告、活动更新与审批结果','#ffbc30','#ff832b']]],
    ['设备','设备与借用',[
      ['reserve','预约设备','从开放设备清单选择时段','#1877ee','#374ed7'],
      ['borrow','仪器借还','从开放仪器清单借用与归还','#9d77fb','#6942ca'],
      ['records','我的记录','预约与借用历史','#00b9cb','#0576ab'],
      ['requests','申请中心','设备、物资、场地、经费等','#ff7254','#e93957']]],
    ['新生','新生入门',[
      ['guide','入社指南','第一次来，从这里开始','#06c4ae','#027e80'],
      ['library','学习资料','入门、带练与借还教程下载','#ffb335','#f0662a'],
      ['questions','常见问题','快速找到操作方法','#649aff','#3050cb'],
      ['feedback','反馈建议','把你的建议送给负责人','#f26c92','#c63466']]],
    ['我的','我的工创',[
      ['missions','我的任务','查看要求，提交完成说明','#836cf4','#4937c7'],
      ['growth','我的成长','查看签到、培训与借用次数','#16cba7','#057f6e'],
      ['layout','场地布置','画一张自己的布置图','#338eee','#174fc7'],
      ['estimate','经费估算','试算人数、用量与单价','#ff8737','#de3d33']]]
  ];
  // 每张卡的图纸使用同一 120 × 100 坐标系。配色和图形只取本地常量。
  const art=[
    '<path d="M12 43 107 9 76 91 54 65 35 80 36 55Z"/><path fill="var(--tone)" d="m36 55 60-38-42 48-18 15Z"/><path fill="#ffbfa5" d="m54 65 42-48-48 43-6 11Z"/><path d="M14 65 5 70m25 10L16 90" stroke="#fff" fill="none" stroke-width="5" stroke-linecap="round"/>',
    '<g transform="rotate(-8 60 50)"><rect x="20" y="18" width="80" height="72" rx="14"/><path d="M20 39h80v6H20z" fill="var(--tone)"/><path d="M40 10v16m40-16v16" fill="none" stroke="#ffe698" stroke-width="9" stroke-linecap="round"/><path d="m43 64 12 11 22-21" stroke="var(--tone)" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>',
    '<path d="M57 16h6v15h-6z"/><circle cx="60" cy="12" r="7" fill="#ffe488"/><rect x="11" y="46" width="98" height="25" rx="8" fill="#abffec"/><rect x="19" y="26" width="82" height="61" rx="21"/><rect x="29" y="37" width="62" height="38" rx="14" fill="var(--tone)"/><path d="M46 52v8m28-8v8" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="7"/>',
    '<g transform="rotate(-15 60 50)"><path d="M27 57h16l6 30H33Z" fill="#fff3aa"/><path d="M11 39h30l44-21v65L41 63H11z"/><path d="M37 39h6v25h-6z" fill="var(--tone)"/><path d="M96 35 105 28M98 52h13M96 68l9 8" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>',
    '<rect x="14" y="15" width="92" height="66" rx="13"/><rect x="22" y="23" width="76" height="41" rx="7" fill="var(--tone)"/><path d="M30 44h12l7-12 10 23 8-16 6 5h16" stroke="#bbfff6" stroke-width="5" fill="none"/><path d="M31 78v9m58-9v9" stroke="#fff" stroke-width="9"/>',
    '<path d="M18 13h37v8H18zM24 21h25v57a12.5 12.5 0 0 1-25 0z"/><path d="M29 50h15v28a7.5 7.5 0 0 1-15 0z" fill="var(--tone)"/><path d="M63 12h33v9H63zm6 9h21v25l19 34q3 10-9 10H59q-12 0-8-10l18-34z"/><path fill="#a991f9" d="M60 81 70 61h19l10 20Z"/>',
    '<path d="M29 16h66v72H29z"/><path fill="var(--tone)" d="M45 36h36v6H45zm0 16h36v6H45zm0 16h22v6H45z"/><rect x="43" y="9" width="38" height="15" rx="6" fill="#bdeeff"/>',
    '<path d="M23 12h50l18 18v59H23z"/><path fill="var(--tone)" d="M67 12v24h24zM36 38h22v5H36zm0 14h40v5H36zm0 14h22v5H36z"/><circle cx="87" cy="71" r="20" fill="#ffdea3"/><path d="M77 71h20m-10-10v20" stroke="var(--tone)" stroke-width="5"/>',
    '<circle cx="60" cy="50" r="42"/><circle cx="60" cy="50" r="34" fill="var(--tone)"/><path d="M40 72 51 42 81 27 69 59Z"/><path fill="#ffca69" d="M40 72 51 42 69 59Z"/>',
    '<path d="M11 20q23-8 46 6v62q-22-12-46-6zm98 0q-23-8-46 6v62q22-12 46-6z"/><path fill="var(--tone)" d="M80 18h16v31l-8-8-8 8z"/>',
    '<path d="M60 9c-28 0-46 14-46 38q0 22 20 32l-5 15 24-10q53 3 53-37c0-24-18-38-46-38Z"/><path d="M47 36q0-10 13-10c16 0 18 14 8 20l-8 6v3m0 12v1" stroke="var(--tone)" stroke-width="8" fill="none" stroke-linecap="round"/>',
    '<rect x="13" y="20" width="94" height="64" rx="12"/><path d="M16 28 60 59 104 28" fill="none" stroke="var(--tone)" stroke-width="6"/>',
    '<path d="M25 12h73v79H25z"/><path fill="var(--tone)" d="M39 31h45v6H39zm0 15h25v6H39z"/><path d="m48 67 10 10 23-22" stroke="var(--tone)" stroke-width="7" fill="none"/>',
    '<path d="M55 81V55Q8 56 12 18q40-3 48 26Q65 8 106 9q5 42-41 46v26z"/><rect x="29" y="76" width="62" height="10" rx="5" fill="#ffe78e"/>',
    '<path d="M15 15h90v70H15z"/><path fill="var(--tone)" d="M22 22h30v31H22zm37 0h39v56H59zM22 59h30v19H22z"/><path d="M72 39h14v22H72z"/>',
    '<rect x="25" y="8" width="70" height="84" rx="12"/><path fill="var(--tone)" d="M34 19h52v20H34zm0 29h13v12H34zm19 0h13v12H53zm19 0h14v32H72zM34 68h13v12H34zm19 0h13v12H53z"/>'
  ];
  function icon(i) {
    return '<svg viewBox="0 0 120 100" aria-hidden="true" fill="white">'+art[i]+'</svg>';
  }
  const syllabus=[
    ['入社前的准备','登录自己的账号，打开「我的任务」核对入社要求。若还没有任务，先查看通知公告。','在活动大厅选择场次，确认日期、地点和活动说明。候补转正后再安排行程。','到场后，在「我的日程」选择本人场次签到。具体入社条件与现场要求以负责人通知为准。'],
    ['带练学习单','课前记录一个想解决的问题，到「培训带练」报名。若需要单独指导，提交培训申请。','练习时写下目标、材料、步骤、观察和疑问。涉及设备操作，先向现场老师确认培训与授权。','课后整理作品说明和下一次计划。在「我的任务」找到对应任务，提交完成说明。'],
    ['设备与仪器借还','确认设备标牌上的唯一编号。预约填使用时段，借用填取用与预计归还时间。全部时间均为北京时间。','需要审批的设备先到申请中心提交用途和数量。预约、借用登记不会替代审批，按现场要求办理交接。','交还仪器后打开「我的记录」，核对编号再点「确认归还」。记录有误用「反馈建议」联系负责人。']
  ];
  const faqs=[
    ['候补会自动转正吗？','会。正式席位空出时按报名顺序递补。在「我的日程」核对状态，活动当天正式席位可以签到。'],
    ['为什么找不到一场带练？','培训区收录名称含“带练”或“培训”的活动。也可以到活动大厅查看全部场次，或从申请中心提出培训需求。'],
    ['预约和借用有什么区别？','预约保留设备使用时段，借用登记取走的仪器并跟踪归还。两种记录都按资产编号检查时间冲突。'],
    ['审批结果在哪里？','在「设备 → 申请中心」按状态筛选。被驳回时请查看意见，补充信息后重新申请。'],
    ['我的记录会共享吗？','管理员可查已提交的申请、任务、参与记录及已同步的整本工作簿。申请草稿仅本人可见。请勿填写无关的个人信息。']
  ];
  function setup(actor,desk,cloud,applications,verify,tasks) {
    const lobby=$('lobby'),stage=$('stage'),track=$('mode-track'),tabs=$('mode-tabs'),dots=$('mode-dots');
    const box=$('member-box'),content=$('member-content'),book=desk.GC;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const buttons=new Map(),captions=new Map(),badges=new Map(),positions=[0,0,0,0],labels=new Map();
    let mode=0,active='',tool='',start=null,blockClick=false,locked=false,busy=false,version=0;
    let events=[],data={events:[],resources:[],notices:[]},catalog=[],signature='',catalogSig='',loaded=false;
    let trail=[],eventFilter='all',eventQuery='',recordFilter='all',newsFilter='all',faqQuery='',formDirty=false;
    const msg=(text='',bad=false,id='member-notice')=>{
      const area=$(id);
      area.hidden=!text;area.textContent=text;area.classList.toggle('bad',bad);
    };
    const tabLine=el('i','','tab-line');
    tabs.append(tabLine);
    const pages=[],modesNav=[];
    for (const [i,[name,title,items]] of modes.entries()) {
      const tab=button(name,()=>selectMode(i,positions[i],false),'mode-button');
      tab.id='switch-mode-'+i;tab.dataset.mode=String(i);tab.setAttribute('role','tab');
      tab.setAttribute('aria-controls','shelf-'+i);
      const dot=el('i');
      dot.dataset.dot=String(i);
      dot.onclick=()=>selectMode(i,positions[i],false);
      modesNav.push(tab);tabs.append(tab);dots.append(dot);
      const page=el('section','','shelf');
      page.id='shelf-'+i;page.setAttribute('role','tabpanel');page.setAttribute('aria-labelledby',tab.id);
      for (const [j,[key,label,desc,light,tone]] of items.entries()) {
        const node=button('',()=>open(key),'launch-card');
        node.dataset.tile=key;node.title=desc;
        const face=el('span','','face'),caption=el('span','','caption'),hint=el('small',desc);
        const badgeNode=el('span','','card-badge');
        badgeNode.hidden=true;badgeNode.setAttribute('aria-hidden','true');
        face.innerHTML=icon(i*4+j);
        face.append(badgeNode);
        node.style.setProperty('--light',light);node.style.setProperty('--tone',tone);
        caption.append(el('b',label),hint);node.append(face,caption);
        node.onfocus=()=>{if (mode===i) highlight(j);};
        node.onpointerenter=e=>{if (mode===i&&e.pointerType==='mouse'&&!start) highlight(j);};
        node.onkeydown=e=>{
          if (e.key==='Enter') {e.preventDefault();node.click();}
        };
        page.append(node);buttons.set(key,node);captions.set(key,hint);badges.set(key,badgeNode);labels.set(key,label);
      }
      track.append(page);pages.push(page);
    }
    function highlight(j,focus=false) {
      positions[mode]=j;
      for (const [k,node] of Array.from(pages[mode].children).entries()) {
        node.tabIndex=k===j?0:-1;
        node.classList.toggle('picked',k===j);
      }
      const b=pages[mode].children[j];
      $('selection').textContent=b.title;
      if (focus&&document.activeElement!==b) b.focus({preventScroll:true});
    }
    function selectMode(index,j,focus) {
      mode=(index+4)%4;
      pages.forEach((page,i)=>{
        const chosen=i===mode;
        page.inert=!chosen;page.setAttribute('aria-hidden',String(!chosen));
        modesNav[i].setAttribute('aria-selected',String(chosen));
        modesNav[i].tabIndex=chosen?0:-1;
        dots.children[i].classList.toggle('on',chosen);
      });
      track.style.transform='translate3d('+(-100*mode)+'%,0,0)';
      tabLine.style.transform='translateX('+(100*mode)+'%)';
      $('mode-title').textContent=modes[mode][1];
      highlight(j??positions[mode],focus);
    }
    $('mode-prev').onclick=()=>selectMode(mode-1);
    $('mode-next').onclick=()=>selectMode(mode+1);
    document.addEventListener('keydown',e=>{
      if (locked||lobby.hidden||document.querySelector('dialog[open]')||e.ctrlKey||e.altKey||e.metaKey) return;
      const key=e.key, pos=positions[mode],cols=innerWidth<=700?2:4;
      if (e.target.matches?.('input,textarea,select')) return;
      if (/^[1-4]$/.test(key)&&!e.target.closest?.('.desk-bar')) {
        e.preventDefault();selectMode(Number(key)-1,undefined,true);return;
      }
      if (key==='Enter'&&e.target===document.body) {
        e.preventDefault();pages[mode].children[pos].click();return;
      }
      const inConsole=e.target===document.body||stage.contains(e.target)||tabs.contains(e.target)||e.target===$('mode-prev')||e.target===$('mode-next');
      if (!inConsole) return;
      if (key==='Home'||key==='End') {
        e.preventDefault();
        if (modesNav.includes(e.target)) {selectMode(key==='Home'?0:3);modesNav[mode].focus();}
        else highlight(key==='Home'?0:3,true);
        return;
      }
      if (!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','PageUp','PageDown'].includes(key)) return;
      e.preventDefault();
      const dir=['ArrowRight','ArrowDown','PageDown'].includes(key)?1:-1;
      if (key.startsWith('Page')) return selectMode(mode+dir,undefined,true);
      if (modesNav.includes(e.target)) {
        if (key==='ArrowDown') highlight(pos,true);
        else {selectMode(mode+dir);modesNav[mode].focus();}
        return;
      }
      const next=pos+dir*(['ArrowUp','ArrowDown'].includes(key)?cols:1);
      if (next<0&&key==='ArrowUp') modesNav[mode].focus();
      else if (next<0||next>3) selectMode(mode+dir,dir>0?0:3,true);
      else highlight(next,true);
    });
    // touch-action 将纵向滚动交给浏览器，横向跟手。松手后只吸附到相邻一页。
    stage.addEventListener('pointerdown',e=>{
      if (!e.isPrimary||e.button!==0) return;
      start={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0};blockClick=false;
    });
    function move(e) {
      if (start?.id!==e.pointerId) return;
      const dx=e.clientX-start.x,dy=e.clientY-start.y;
      if (!start.dx&&Math.abs(dx)<7) return;
      if (!start.dx&&Math.abs(dx)<Math.abs(dy)) {start=null;return;}
      if (e.isTrusted&&!start.dx) stage.setPointerCapture(e.pointerId);
      start.dx=dx;blockClick=true;
      const offset=((mode===0&&dx>0)||(mode===3&&dx<0))?dx*.18:dx;
      track.classList.add('dragging');
      tabLine.classList.add('dragging');
      if (!reduced.matches) {
        track.style.transform='translate3d(calc('+(-100*mode)+'% + '+offset+'px),0,0)';
        const progress=stage.clientWidth?Math.max(-0.85,Math.min(0.85,-offset/stage.clientWidth)):0;
        tabLine.style.transform='translateX('+(100*(mode+progress))+'%)';
      }
    }
    function finish(e) {
      if (start?.id!==e.pointerId) return;
      const dx=start.dx;
      start=null;track.classList.remove('dragging');tabLine.classList.remove('dragging');
      if (dx) {
        const shift=e.type==='pointerup'&&Math.abs(dx)>Math.min(66,stage.clientWidth*.13)?-Math.sign(dx):0;
        selectMode(Math.max(0,Math.min(3,mode+shift)));
      }
      setTimeout(()=>{blockClick=false;},80);
    }
    stage.addEventListener('pointermove',move);
    for (const kind of ['pointerup','pointercancel','lostpointercapture']) stage.addEventListener(kind,finish);
    stage.addEventListener('click',e=>{
      if (blockClick&&e.detail) {e.preventDefault();e.stopPropagation();}
    },true);
    function expand(origin,target) {
      if (!target?.animate||reduced.matches) return;
      const a=origin.getBoundingClientRect(),b=target.getBoundingClientRect();
      if (!b.width||!a.width) return;
      const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2;
      target.animate([
        {opacity:.28,transform:'translate('+dx+'px,'+dy+'px) scale('+Math.min(.8,a.width/b.width)+')',borderRadius:'48px'},
        {opacity:1,transform:'translate(0,0) scale(1.015)',offset:.8},
        {opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.17,.78,.24,1)'});
    }
    const today=()=>now().slice(0,10);
    const upcoming=()=>data.events.filter(r=>['joined','waiting','checked'].includes(r.status)&&r.activity.day>=today())
      .sort((a,b)=>(a.activity.day+a.activity.starts).localeCompare(b.activity.day+b.activity.starts));
    const enrolled=id=>data.events.find(r=>r.activity_id===id);
    function approvedLoans(){
      const ledger=book.get('ledger',{}),moves=ledger.moves||[];
      return moves.flatMap((m,i)=>{
        if (m.type!=='lend'||!m.applicationId) return [];
        const left=m.qty-moves.filter(r=>r.type==='back'&&r.loan===i+1).reduce((s,r)=>s+r.qty,0);
        return [{...m,left,index:i+1,name:ledger.items?.[m.item-1]?.name||'审批设备'}];
      });
    }
    function update() {
      const schedule=upcoming(), next=schedule[0]?.activity;
      const available=events.filter(a=>a.day>=today());
      const taskRows=tasks.rows(),pending=taskRows.filter(r=>!r.submitted_at);
      const approved=approvedLoans(),loans=data.resources.filter(r=>loan(r)&&!r.closed_at).length+approved.filter(r=>r.left).length;
      const overdue=data.resources.filter(r=>resourceStatus(r)==='逾期未还').length;
      const app=applications.rows(),requests=app.filter(r=>r.status==='pending').length;
      const notice=data.notices[0]?.body;
      $('bulletin-line').textContent=notice||'通知公告';
      $('bulletin').title=notice||'查看通知公告';
      $('bulletin').classList.toggle('has-notice',!!notice);
      $('console-date').textContent='工创中心　/　'+today().slice(5).replace('-',' 月 ')+' 日　星期'+'日一二三四五六'[new Date(today()).getUTCDay()];
      const bookableCount=catalog.filter(c=>c.kind==='booking').length;
      const loanableCount=catalog.filter(c=>c.kind==='loan').length;
      const activeBookings=data.resources.filter(r=>resourceStatus(r)==='已预约').length;
      const values={events:available.length?available.length+' 场活动可查看':'等待新活动',scheduleme:schedule.length?schedule.length+' 场日程':'报名后在这里签到',
        learn:available.filter(training).length+' 场培训 · 学习资料',news:data.notices.length?data.notices.length+' 条公告':'查看最新动态',
        reserve:bookableCount?('可预约 '+bookableCount+' 台设备'+(activeBookings?' · '+activeBookings+' 项预约':'')):'暂未开放可预约设备',
        borrow:overdue?loans+' 笔待还 · 含 '+overdue+' 笔逾期':loans?loans+' 笔待归还':loanableCount?'可借 '+loanableCount+' 项仪器':'暂未开放可借仪器',
        records:(data.resources.length+approved.length)+' 条使用记录',requests:requests?requests+' 项待审批':'提交申请与查进度',
        missions:pending.length?pending.length+' 项待完成':'查看任务与提交',
        growth:data.events.filter(r=>r.checked_at).length+' 场已签到',library:'3 份离线学习单',
        guide:'入社步骤与注意事项',questions:faqs.length+' 个操作提示',feedback:'提出问题，查看回复',
        layout:book.get('layout')?'继续布置':'绘制场地平面图',estimate:book.get('estimate')?'继续试算':'按人数与单价试算'};
      for (const [id,text] of Object.entries(values)) {
        captions.get(id).textContent=text;
        captions.get(id).classList.toggle('overdue-note',id==='borrow'&&overdue>0);
      }
      const badgeMap={
        missions:pending.length?[pending.length>99?'99+':String(pending.length),false]:null,
        requests:requests?[String(requests),false]:null,
        news:data.notices.length?[String(data.notices.length),false]:null,
        borrow:overdue?['逾期 '+overdue,true]:null
      };
      for (const [id,bNode] of badges) {
        const spec=badgeMap[id];
        bNode.hidden=!spec;
        if (spec) {
          bNode.textContent=spec[0];
          bNode.classList.toggle('warn',spec[1]);
        }
      }
      const rows=[['下一场',next?next.day.slice(5)+' '+next.starts+' · '+next.name:'暂无日程',false],
        ['待归还',overdue?loans+' 笔借用（含 '+overdue+' 逾期）':loans?loans+' 笔仪器借用':'暂无借用',overdue>0],
        ['待完成',pending.length?pending.length+' 项任务':'暂无任务',false]];
      Array.from(lobby.querySelectorAll('[data-open]')).forEach((b,i)=>{
        const [name,line,warn]=rows[i];
        const value=el('b',line,warn?'overdue-note':'');
        b.replaceChildren(el('small',name),value,el('i','›'));
        b.onclick=()=>open(b.dataset.open,b);
      });
    }
    function eventList(list,empty) {
      if (!list.length) content.append(el('p',loaded?empty:'正在读取活动…','empty-line'));
      const currentNow=now();
      for (const a of list) {
        const row=enrolled(a.id),status=row?.status;
        const startAt=a.day+'T'+a.starts, endAt=a.day+'T'+a.ends, checkOpens=addMinutes(startAt,-30);
        const ended=currentNow>=endAt, started=currentNow>=startAt&&!ended;
        const inCheckWindow=currentNow>=checkOpens&&currentNow<=endAt;
        const full=a.day+'　'+a.starts+'–'+a.ends+'\n'+a.place+' · 名额 '+a.capacity+' 人';
        const badge=status?states[status]:(ended?'已结束':'');
        const item=card(a.name,full,a.description,badge);
        if (status==='kicked') {
          item.append(el('p','已被管理员移出该场活动'+(row.remove_reason?'（'+row.remove_reason+'）':'')+'，无法自行重新报名。','member-hint'));
        } else if (ended) {
          item.append(el('p','活动已结束，不再接受报名、签到或取消。','member-hint'));
        } else if (status==='joined') {
          if (inCheckWindow) {
            item.append(el('p',started?'活动进行中，当前开放签到；已开始的活动不可取消报名。':'已进入签到时段（开始前 30 分钟至结束），现在可以签到。','member-hint'));
          } else {
            item.append(el('p','已获得正式席位，将于 '+checkOpens.replace('T',' ')+'（开始前 30 分钟）开放签到。','member-hint'));
          }
        } else if (status==='waiting') {
          item.append(el('p',started?'活动已开始，候补排位已锁定，不可取消报名。':'当前正在候补排队，有空位将按报名顺序自动递补。','member-hint'));
        }
        const controls=el('div','','member-actions');
        const act=(text,code)=> {
          const b=button(text,()=>change(()=>api.enroll(a.id,code),()=>code==='join'?
            (enrolled(a.id)?.status==='waiting'?'名额已满，已加入候补。':'报名成功，已加入日程。'):code==='check'?'已签到。':'已取消报名。'),
            code==='cancel'?'text-action':'pill primary');
          b.dataset.enroll=code;b.dataset.id=a.id;controls.append(b);
        };
        if (!ended&&(!row||status==='cancelled')) act('报名 / 候补','join');
        if (status==='joined'&&inCheckWindow) act('签到','check');
        if ((status==='joined'||status==='waiting')&&!started&&!ended) act('取消报名','cancel');
        item.append(controls);content.append(item);
      }
    }
    function action(text,target) {
      return button(text,e=>open(target,e.currentTarget),'pill secondary');
    }
    function pillBar(options,current,onSelect,label) {
      const bar=el('div','','member-pills');
      bar.setAttribute('role','group');bar.setAttribute('aria-label',label);
      for (const [value,text] of options) {
        const b=button(text,()=>onSelect(value),'');
        b.dataset.filter=value;
        b.setAttribute('aria-pressed',String(value===current));
        bar.append(b);
      }
      return bar;
    }
    function resourceForm(kind) {
      const take=kind==='loan',form=el('form','','service-form');
      form.id='use-form';form.autocomplete='off';formDirty=false;
      const list=catalog.filter(c=>c.kind===kind);
      const startDefault=now();
      form.append(el('p',take
        ?'请从管理员已发布的仪器清单中选择（北京时间）。借用限 24 小时内取用、同时最多 2 项，存在逾期未还仪器时不可新增借用。'
        :'请从管理员已发布的设备清单中选择（北京时间）。预约限提前 30 天内、同时最多 3 项，须遵守管理员设定的可预约时段与时长规则。','fine'));
      if (!list.length) {
        form.append(el('p',loaded
          ?(take?'管理员暂未发布可借仪器。如需临时借用，可前往申请中心提交设备申请。':'管理员暂未发布可预约设备。如需临时使用，可前往申请中心提交设备申请。')
          :'正在读取管理员发布的清单…','empty-line'));
        const emptySel=el('select');
        emptySel.id='use-asset';emptySel.disabled=true;
        emptySel.append(el('option',take?'暂无可借仪器':'暂无可预约设备'));
        const emptyLabel=el('label',take?'选择可借仪器':'选择可预约设备');
        emptyLabel.append(emptySel);form.append(emptyLabel);
        const submit=el('button',take?'登记借用':'确认预约','pill primary');
        submit.type='submit';submit.id='use-submit';submit.disabled=true;
        form.append(submit);
      } else {
        const selectLabel=el('label',take?'选择可借仪器':'选择可预约设备');
        const sel=el('select');sel.id='use-asset';sel.required=true;
        for (const c of list) {
          const text=take
            ?c.asset+' · '+c.name+'（可借 '+Math.max(0,c.quantity-(c.active_count||0))+' / '+c.quantity+' 件 · 最长 '+c.max_days+' 天）'
            :c.asset+' · '+c.name+'（'+(c.available_start==='00:00'&&c.available_end==='23:59'?'全天':c.available_start+'–'+c.available_end)+' · 最长 '+c.max_hours+' 小时）';
          const opt=el('option',text);opt.value=c.asset;sel.append(opt);
        }
        selectLabel.append(sel);form.append(selectLabel);
        const ruleBox=el('div','','catalog-rule');ruleBox.id='use-catalog-rule';
        form.append(ruleBox);
        const nameInput=el('input');nameInput.id='use-name';nameInput.type='hidden';
        form.append(nameInput);
        const selectedItem=()=>list.find(c=>c.asset===sel.value)||list[0];
        const first=selectedItem();
        const endDefault=addMinutes(startDefault,take?Math.min(1440,(first?.max_days||7)*1440):Math.min(60,(first?.max_hours||8)*60));
        const presets=el('div','','duration-chips');
        presets.append(el('span','快捷时长：','fine'));
        const chipNodes=[];
        for (const [mins,text] of (take?[[120,'+2 小时'],[1440,'+1 天'],[4320,'+3 天']]:[[60,'+1 小时'],[120,'+2 小时'],[240,'+4 小时']])) {
          const p=button(text,()=>{
            const s=$('use-starts').value||now();
            $('use-starts').value=s;
            $('use-ends').value=addMinutes(s,mins);
            formDirty=true;msg();
          },'duration-chip');
          p.dataset.minutes=String(mins);
          chipNodes.push([mins,p]);
          presets.append(p);
        }
        const paintRule=()=>{
          const c=selectedItem();
          if (!c) return;
          nameInput.value=c.name;
          const remaining=take?Math.max(0,c.quantity-(c.active_count||0)):1;
          const lines=take
            ?['编号：'+c.asset+' · 名称：'+c.name,
              '可借数量：共 '+c.quantity+' 件（当前在借 '+(c.active_count||0)+' 件，余量 '+remaining+' 件） · 单次最长 '+c.max_days+' 天']
            :['编号：'+c.asset+' · 名称：'+c.name,
              '可预约时段：'+(c.available_start==='00:00'&&c.available_end==='23:59'?'全天（00:00–23:59）':c.available_start+'–'+c.available_end)+'（北京） · 单次最长 '+c.max_hours+' 小时'];
          if (take && remaining===0) lines.push('提示：当前可借余量为 0，请等待他人归还后再借用或联系负责人。');
          if (c.rules) lines.push('使用规则：'+c.rules);
          ruleBox.textContent=lines.join('\n');
          const limitMins=take?Math.min(7,c.max_days||7)*1440:Math.min(8,c.max_hours||8)*60;
          for (const [mins,btn] of chipNodes) {
            const over=mins>limitMins;
            btn.disabled=over;
            btn.title=over?'超过该条目单次时长上限':'';
          }
        };
        sel.onchange=()=>{paintRule();formDirty=true;msg();};
        for (const [k,name,type] of [['starts',take?'借用时间':'开始时间','datetime-local'],['ends',take?'预计归还':'结束时间','datetime-local']]) {
          const label=el('label',name),input=el('input');
          input.id='use-'+k;input.type=type;input.required=true;
          if (k==='starts') input.value=startDefault;
          if (k==='ends') input.value=endDefault;
          label.append(input);form.append(label);
        }
        paintRule();
        form.append(presets);
        form.oninput=()=>{formDirty=true;};
        const submit=el('button',take?'登记借用':'确认预约','pill primary');
        submit.type='submit';submit.id='use-submit';
        form.append(submit);
        form.onsubmit=e=>{
          e.preventDefault();
          const chosen=selectedItem();
          if (!chosen) return msg('请从管理员已发布的清单中选择'+(take?'仪器':'设备')+'。',true);
          const asset=chosen.asset, name=chosen.name;
          const starts=$('use-starts').value, ends=$('use-ends').value;
          if (ends<=starts) {$('use-ends').focus();return msg((take?'预计归还':'结束')+'时间须晚于'+(take?'借用':'开始')+'时间。',true);}
          if (ends<=now()) {$('use-ends').focus();return msg((take?'预计归还':'结束')+'时间须晚于当前北京时间。',true);}
          const sMs=Date.parse(starts+':00+08:00'), eMs=Date.parse(ends+':00+08:00'), nMs=Date.now();
          if (sMs<nMs-15*60000 || (!take&&sMs>nMs+30*86400000) || (take&&sMs>nMs+86400000)) {
            $('use-starts').focus();
            return msg(take?'借用开始时间须在当前前 15 分钟至未来 24 小时内。':'预约开始时间须在当前前 15 分钟至未来 30 天内。',true);
          }
          if (!take) {
            const maxH=Math.min(8,chosen.max_hours||8);
            if (eMs-sMs>maxH*3600000) {
              $('use-ends').focus();
              return msg('该设备单次预约最长不超过 '+maxH+' 小时。',true);
            }
            if ((chosen.available_start!=='00:00'||chosen.available_end!=='23:59')&&(
              starts.slice(0,10)!==ends.slice(0,10)||starts.slice(11)<chosen.available_start||ends.slice(11)>chosen.available_end)) {
              $('use-starts').focus();
              return msg('该设备仅限当日 '+chosen.available_start+'–'+chosen.available_end+'（北京时间）内预约。',true);
            }
          } else {
            const maxD=Math.min(7,chosen.max_days||7);
            if (eMs-sMs>maxD*86400000) {
              $('use-ends').focus();
              return msg('该仪器单次借用最长不超过 '+maxD+' 天。',true);
            }
          }
          formDirty=false;
          change(()=>api.useResource({kind,asset,name,starts,ends}),()=>take?'借用已登记。交还后请确认归还。':'已预约，可在「我的记录」核对。','records');
        };
      }
      content.append(form,action('我的记录','records'),button('需审批？发起设备申请',()=>apply('equipment')));
      if (take) {
        const openCount=data.resources.filter(r=>loan(r)&&!r.closed_at).length+approvedLoans().filter(r=>r.left).length;
        if (openCount) {
          content.append(el('h3','当前待归还仪器（'+openCount+'）','section-sub'));
          records(true);
        }
      }
    }
    function records(onlyOpen=false) {
      const approved=approvedLoans();
      const filterState=onlyOpen?'open':recordFilter;
      const visibleResources=data.resources.filter(r=>{
        const isOpen=!r.closed_at&&(loan(r)||r.ends>now());
        if (onlyOpen) return !r.closed_at&&loan(r);
        if (filterState==='open') return isOpen;
        if (filterState==='done') return !isOpen;
        return true;
      });
      const visibleApproved=approved.filter(r=>{
        if (onlyOpen||filterState==='open') return !!r.left;
        if (filterState==='done') return !r.left;
        return true;
      });
      if (!onlyOpen) {
        const total=data.resources.length+approved.length;
        if (total) {
          const openTotal=data.resources.filter(r=>!r.closed_at&&(loan(r)||r.ends>now())).length+approved.filter(r=>r.left).length;
          content.append(pillBar([['all','全部（'+total+'）'],['open','进行中（'+openTotal+'）'],['done','已办结（'+(total-openTotal)+'）']],
            recordFilter,v=>{recordFilter=v;draw();},'按记录状态筛选'));
        }
      }
      if (!onlyOpen&&!visibleResources.length&&!visibleApproved.length)
        content.append(el('p',(data.resources.length||approved.length)?'当前筛选下没有记录。':'还没有预约与借用记录。','empty-line'));
      for (const r of visibleResources) {
        const st=resourceStatus(r);
        const item=card(r.name,(loan(r)?'仪器借用':'设备预约')+' / '+r.asset,
          period(r)+(r.closed_at?' · '+stamp(r.closed_at)+' 办结':''),st);
        if (!r.closed_at&&(loan(r)||r.ends>now())) {
          const text=loan(r)?'确认归还':'取消预约';
          const end=button(text,()=>{
            if (confirm('核对 '+r.asset+' · '+r.name+'，确定'+text+'？'))
              change(()=>api.closeResource(r.id),()=>loan(r)?'已归还。':'预约已取消。','records');
          });
          end.dataset.closeResource=r.id;item.append(end);
        }
        content.append(item);
      }
      for (const r of visibleApproved) {
        const item=card(r.name,'工作簿 · 审批借用 '+r.on+' 至 '+r.due,'',r.left?'待归还 '+r.left+' 件':'已归还');
        if (r.left&&r.on<=today()) item.append(button('归还剩余 '+r.left+' 件',()=>{
          if (!confirm('确定已归还 '+r.name+' 剩余的全部设备？')) return;
          const current=approvedLoans().find(x=>x.applicationId===r.applicationId);
          if (!cloud.canMerge()||current?.left!==r.left||current?.index!==r.index) return msg('请等待同步并刷新后再试。',true);
          try {
            const ledger=book.get('ledger');
            ledger.moves.push({type:'back',loan:r.index,qty:r.left,on:today(),note:'成员确认归还'});
            book.patch({ledger});update();draw();msg('已记入工作簿，云端以同步状态为准。');
          } catch {msg('请核对原借单和归还日期。',true);}
        }));
        content.append(item);
      }
    }
    function download(i) {
      const lines=syllabus[i],link=el('a');
      link.download='工创中心-'+lines[0]+'.txt';
      link.href=URL.createObjectURL(new Blob(['\uFEFF工创中心 · '+lines.join('\r\n\r\n')],{type:'text/plain;charset=utf-8'}));
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }
    function draw() {
      content.replaceChildren();$('member-title').textContent=labels.get(active);
      $('member-back').hidden=!trail.length;
      const tip=text=>content.append(el('p',text,'fine'));
      if (['events','scheduleme','learn'].includes(active)) {
        tip('北京时间 · 活动结束前可报名，满员自动候补；正式席位在开始前 30 分钟至结束前开放签到；活动开始后不可取消报名。');
        if (active==='scheduleme') {
          eventList(upcoming().map(r=>r.activity),'还没有近期日程。报名后，候补和正式场次都会列在这里。');
          content.append(action('去活动大厅','events'),action('往期记录','growth'));
        } else {
          const lessons=active==='learn';
          if (lessons) content.append(action('学习资料','library'),button('提交培训申请',()=>apply('training')));
          const base=events.filter(a=>a.day>=today()&&(!lessons||training(a)));
          let shownEvents=base;
          if (!lessons&&base.length) {
            const mine=a=>{const st=enrolled(a.id)?.status;return st==='joined'||st==='waiting'||st==='checked';};
            const tools=el('div','','member-filter-bar');
            tools.append(pillBar([['all','全部（'+base.length+'）'],['open','可报名'],['mine','已报名']],eventFilter,v=>{eventFilter=v;draw();},'按报名状态筛选'));
            const qInput=el('input');
            qInput.type='search';qInput.id='member-event-query';qInput.placeholder='搜索活动名称或地点';
            qInput.setAttribute('aria-label','搜索活动名称或地点');qInput.value=eventQuery;
            qInput.oninput=()=>{eventQuery=qInput.value;draw();const next=$('member-event-query');if (next) {next.focus();next.setSelectionRange(eventQuery.length,eventQuery.length);}};
            tools.append(qInput);content.append(tools);
            const kw=eventQuery.trim().toLowerCase();
            shownEvents=base.filter(a=>(eventFilter==='all'||(eventFilter==='mine'?mine(a):!mine(a)))&&
              (!kw||(a.name+' '+a.place+' '+a.description).toLowerCase().includes(kw)));
          }
          eventList(shownEvents,base.length?'当前筛选下没有匹配的活动。':lessons?'暂时没有新培训，可以先下载学习单。':'暂时没有新活动。');
          if (!lessons && base.length && !shownEvents.length) {
            content.append(button('清空筛选',()=>{eventFilter='all';eventQuery='';draw();},'text-action'));
          }
        }
      } else if (active==='reserve'||active==='borrow') resourceForm(active==='reserve'?'booking':'loan');
      else if (active==='records') {
        records();content.append(action('预约设备','reserve'),action('借用仪器','borrow'));
      } else if (active==='news') {
        const upcomingEvents=events.filter(a=>a.day>=today());
        const reviewed=applications.rows().filter(r=>r.reviewed_at);
        const totalNews=data.notices.length+upcomingEvents.length+reviewed.length;
        if (totalNews) {
          content.append(pillBar([
            ['all','全部（'+totalNews+'）'],
            ['notice','中心公告（'+data.notices.length+'）'],
            ['approval','审批进度（'+reviewed.length+'）'],
            ['activity','近期活动（'+upcomingEvents.length+'）']
          ],newsFilter,v=>{newsFilter=v;draw();},'按消息类型筛选'));
        }
        const showNotices=newsFilter==='all'||newsFilter==='notice';
        const showApprovals=newsFilter==='all'||newsFilter==='approval';
        const showActivities=newsFilter==='all'||newsFilter==='activity';
        let shownAny=false;
        if (!totalNews) {
          content.append(el('p','暂时没有新公告、近期活动或审批动态。','empty-line'));
        } else if (newsFilter==='all' && !data.notices.length) {
          tip('暂无中心公告，以下为近期活动与审批动态。');
        }
        if (showNotices) {
          for (const n of data.notices) { shownAny=true; content.append(card('中心公告',stamp(n.posted_at),n.body,'中心公告')); }
        }
        if (showApprovals) {
          for (const r of reviewed) {
            shownAny=true;
            const schoolBadge=r.school_status==='approved'?'学校已通过':r.school_status==='rejected'?'学校已驳回':r.school_status==='pending'?'待学校审批':(r.status==='approved'?'已通过':'已驳回');
            const detailLines=[
              r.opinion?'社团意见：'+r.opinion:'',
              r.school_status==='pending'?'已上报学校审批'+(r.school_submit_note?'：'+r.school_submit_note:''):'',
              r.school_reviewed_at?'学校审批（'+r.school_reviewer_email+'）：'+(r.school_opinion||'未填写意见'):''
            ].filter(Boolean).join('\n');
            const node=card(r.fields.name||r.fields.place,stamp(r.school_reviewed_at||r.school_submitted_at||r.reviewed_at),detailLines,schoolBadge);
            node.append(button('查看审批与报批单 ›',()=>open('requests',node)));
            content.append(node);
          }
        }
        if (showActivities) {
          for (const a of upcomingEvents) { shownAny=true; content.append(card(a.name,CloudView.brief(a),a.description,training(a)?'培训':'活动')); }
        }
        if (totalNews && !shownAny) {
          content.append(el('p','该分类下暂时没有消息。','empty-line'));
        }
        content.append(action('查看日程','scheduleme'),action('查看申请','requests'));
      } else if (active==='growth') {
        const done=data.events.filter(r=>r.checked_at),learned=done.filter(r=>training(r.activity));
        const count=data.resources.filter(loan).length+approvedLoans().length;
        const approvalsCount=book.get('ledger')?.approvals?.length||0;
        const grid=el('dl','','growth-grid');
        for (const [k,v] of [['已签到活动',done.length+' 场'],['培训带练',learned.length+' 场'],['仪器借用',count+' 次'],['获批记录',approvalsCount+' 项']]) {
          const cell=el('div');cell.append(el('dt',k),el('dd',v));grid.append(cell);
        }
        content.append(grid,el('p','已参加 '+done.length+' 场 · 其中培训 '+learned.length+' 场 · 借用 '+count+' 次','fine'));
        tip('活动按本人签到计，包含已撤下场次。借用含工作簿中的审批借单，不计设备预约。');
        if (!data.events.length) {
          content.append(el('p','还没有参与记录。去活动大厅报名并签到，点亮你的第一条成长记录。','empty-line'),action('去活动大厅','events'));
        }
        for (const r of data.events) content.append(card(r.activity.name,r.activity.day,
          r.checked_at?'签到 '+stamp(r.checked_at):'报名 '+stamp(r.joined_at),states[r.status]));
        content.append(action('借用明细','records'),action('查看任务','missions'));
      } else if (active==='guide') {
        for (const [i,line] of syllabus[0].slice(1).entries()) content.append(card(['01　核对要求','02　选择活动','03　现场报到'][i],line));
        tip('注意事项 · 使用本人账号，不代签。未经许可请勿操作设备。离开公用电脑前确认已同步并退出。');
        content.append(action('去看任务','missions'),action('下载入门资料','library'));
      } else if (active==='library') {
        syllabus.forEach(([name,...lines],i)=>{
          const node=card(name,lines.join('\n'));
          node.append(button('下载学习单 · TXT',()=>download(i)));content.append(node);
        });
      } else if (active==='questions') {
        const qInput=el('input');
        qInput.type='search';qInput.id='faq-search';qInput.placeholder='输入关键词筛选问题（如：候补、预约、隐私）';
        qInput.setAttribute('aria-label','筛选常见问题');qInput.value=faqQuery;
        qInput.className='member-search';
        qInput.oninput=()=>{faqQuery=qInput.value;draw();const next=$('faq-search');if (next) {next.focus();next.setSelectionRange(faqQuery.length,faqQuery.length);}};
        content.append(qInput);
        const kw=faqQuery.trim().toLowerCase();
        const hits=faqs.filter(([t,a])=>!kw||(t+' '+a).toLowerCase().includes(kw));
        if (!hits.length) content.append(el('p','没有匹配的常见问题，可以直接提交反馈给负责人。','empty-line'));
        for (const [title,answer] of hits) {
          const node=el('details','','service-card');
          if (kw) node.open=true;
          node.append(el('summary',title),el('p',answer));content.append(node);
        }
        content.append(action('入社指南','guide'),action('学习资料','library'),action('还有问题？提交反馈','feedback'));
      } else if (active==='feedback') {
        content.append(card('把问题交给负责人','以「其他」申请提交，不会公开展示。在申请中心查看进度和回复。'),
          button('撰写反馈',()=>apply('other',{name:'反馈建议'}),'pill primary'),action('查看回复','requests'));
      }
    }
    function apply(kind,fields={}) {
      box.close();applications.begin(kind,fields);
    }
    async function refresh(force=false) {
      if (locked||$('protected').hidden) return;
      const ticket=++version;
      try {
        const [rows,services,catRows]=await Promise.all([api.activities(),api.myParticipation(),api.resourceCatalog()]);
        if (locked||ticket!==version) return;
        if (![...services.resources,...services.events].every(r=>r.user_id===actor.id)) throw Error();
        data=services;events=rows;
        catalog=Array.isArray(catRows)?catRows.filter(c=>c.enabled):[];
        loaded=true;
        const nextCatSig=JSON.stringify(catalog);
        const next=JSON.stringify([events,data,catalog,applications.rows().map(r=>[r.id,r.revision]),approvedLoans(),now()]);
        update();msg('',false,'member-state');
        if (box.open) {
          if (['reserve','borrow'].includes(active)) {
            if (force || nextCatSig!==catalogSig) {
              const prevAsset=$('use-asset')?.value||'', prevStarts=$('use-starts')?.value||'', prevEnds=$('use-ends')?.value||'', wasDirty=formDirty;
              draw();
              const sel=$('use-asset');
              if (sel && prevAsset) {
                if (!sel.disabled && [...sel.options].some(o=>o.value===prevAsset)) {
                  sel.value=prevAsset;
                  sel.dispatchEvent(new Event('change'));
                  if (wasDirty && prevStarts && prevEnds && $('use-starts') && $('use-ends')) {
                    $('use-starts').value=prevStarts;
                    $('use-ends').value=prevEnds;
                  }
                } else {
                  msg('管理员已更新发布清单，原选项已停用或移除，请重新选择。');
                }
              }
              formDirty=wasDirty;
            }
          } else if ((next!==signature||force)&&!['library','questions','guide','feedback'].includes(active)) {
            draw();
          }
        }
        catalogSig=nextCatSig;
        signature=next;
      } catch(e) {
        if (ticket!==version||locked) return;
        if (['login','disabled','forbidden'].includes(e.code)) return verify();
        const reason='暂未更新，稍后自动重试。'+api.message(e);
        msg(reason,true,'member-state');if (box.open) msg(reason,true);
      }
    }
    async function change(call,success,next) {
      if (busy||locked) return;
      busy=true;msg('正在提交…');
      try {
        await call();
        if (locked) return;
        if (next&&box.open) {active=next;draw();}
        await refresh(true);
        if (box.open&&!locked&&$('member-state').hidden) {msg(success());box.scrollTop=0;}
      } catch(e) {
        if (['login','disabled','forbidden'].includes(e.code)) return verify();
        await refresh();msg(api.message(e),true);box.scrollTop=0;
      } finally {busy=false;}
    }
    function toolChanged(id) {
      if (id&&!['estimate','layout'].includes(id)) return setup.denied();
      if (tool===id) return;
      tool=id;
      lobby.hidden=!!tool;
      $('mount').classList.toggle('using',!!tool);
      if (!tool) highlight(positions[mode],true);
      document.title=tool?labels.get(id)+' · 工创中心':'我的工作台 · 工创中心';
      history.replaceState(null,'',location.pathname+(id?'#'+id:''));
    }
    function open(id,origin=buttons.get(id),fromBack=false) {
      if (locked||busy||!buttons.has(id)) return;
      const inPlace=box.open&&!['estimate','layout','requests','missions'].includes(id);
      if (inPlace) {
        if (!fromBack&&active&&active!==id) trail.push(active);
      } else {
        trail=[];
        closeDetail();
      }
      active=id;msg();formDirty=false;
      const index=modes.findIndex(m=>m[2].some(r=>r[0]===id));
      selectMode(index,modes[index][2].findIndex(r=>r[0]===id));
      let target=box;
      if (['estimate','layout'].includes(id)) {
        const rect=origin.getBoundingClientRect();
        desk.requestSwitch(id);
        if (desk.location.hash==='#'+id) {
          toolChanged(id);expand({getBoundingClientRect:()=>rect},$('mount'));
        }
        return;
      } else if (id==='requests'||id==='missions') {
        $(id==='requests'?'apply-open':'my-tasks').click();
        target=$(id==='requests'?'apply-box':'my-box');
      } else if (inPlace) {
        draw();box.scrollTop=0;$('member-title').focus();refresh();
        if (!reduced.matches&&content.animate)
          content.animate([{opacity:.4,transform:'translate3d('+(fromBack?-10:10)+'px,0,0)'},{opacity:1,transform:'none'}],
            {duration:220,easing:'cubic-bezier(.18,.78,.2,1)'});
        return;
      } else {
        draw();box.showModal();box.scrollTop=0;refresh();
      }
      expand(origin,target);
    }
    function closeDetail() {if (box.open) box.close();}
    function route(id) {
      if (tool&&id!==tool&&!['estimate','layout'].includes(id)) {
        desk.requestSwitch('');
        if (desk.location.hash) return;
        toolChanged('');
      }
      if (!id) {closeDetail();return;}
      open(id);
    }
    $('member-back').onclick=()=>{const prev=trail.pop();if (prev) open(prev,buttons.get(prev),true);};
    $('member-refresh').onclick=()=>{msg();applications.refresh();refresh(true);};
    $('member-close').onclick=()=>box.close();
    box.addEventListener('click',e=>{
      if (e.target!==box||busy||formDirty) return;
      const r=box.getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) box.close();
    });
    $('bulletin-icon').innerHTML=icon(3);
    $('bulletin').onclick=()=>open('news',$('bulletin'));
    for (const id of ['my-box','apply-box','member-box']) $(id).addEventListener('close',()=>{
      if (id==='member-box') {trail=[];formDirty=false;}
      if (locked||tool||document.querySelector('dialog[open]')) return;
      history.replaceState(null,'',location.pathname);
      update();highlight(positions[mode],true);
    });
    if (window.MutationObserver) {
      const changes=new MutationObserver(()=>{if (!locked) update();});
      for (const id of ['pending-count','my-apply-count','sync-badge']) changes.observe($(id),{childList:true});
    }
    selectMode(0,0);update();watch(()=>refresh());refresh();lobby.hidden=false;
    return {refresh,tool:toolChanged,route,lock(){locked=true;version++;lobby.hidden=true;}};
  }
  setup.denied=()=>{ $('protected').hidden=true;location.replace('index.html?note=denied'); };
  return setup;
})();
