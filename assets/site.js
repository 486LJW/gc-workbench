'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const page = document.body.dataset.page;
  const auth = window.Account;
  const params = new URLSearchParams(location.search);
  const demo = auth.mode === 'demo';
  const workspace = 'app.html';
  const tool = (page==='workspace' ? location.hash.slice(1)||params.get('tool') : params.get('tool')) || '';
  const route = /^[a-z]{1,24}$/.test(tool) ? tool : '';
  const personal=[
    [['events','活动大厅','报名、候补与本人签到'],['scheduleme','我的日程','查看已报名场次与地点'],['news','通知公告','查看新公告、活动与审批消息'],['layout','场地平面布置','排布桌椅、电源和出口，导出平面图']],
    [['learn','培训带练','选课与报名'],['guide','入社指南','入社准备与注意事项'],['library','资料下载','保存入门和培训资料'],['growth','我的成长','查看个人参与记录']],
    [['reserve','预约设备','选择开放设备并预约时段'],['borrow','仪器借还','从开放清单登记借用与归还'],['records','预约与借用记录','查看使用时段和归还状态'],['requests','申请中心','设备、物资、场地等申请与进度']],
    [['estimate','经费估算','按询价试算项目费用'],['missions','我的任务','查看要求并提交'],['questions','常见问题','查看操作帮助'],['feedback','反馈建议','向负责人提交建议']]
  ];
  const memberRoutes=new Set(personal.flat().map(([id])=>id));
  const allowed=actor=>actor.role==='admin'||(actor.role==='school'&&(page==='admin'||page==='login'||page==='register'||page==='home'))||(actor.role==='member'&&!toAdmin&&(!tool||memberRoutes.has(tool)));
  const toAdmin = page==='admin' || params.get('next')==='admin';
  const go = url => location.replace(url);
  let clearAwards, center, cloud, applications, services;
  const metrics = ['registrations','attendance','trainings','equipment'];
  function address(file,note='') {
    const query = new URLSearchParams();
    if (toAdmin) query.set('next','admin');
    else if (route) query.set('tool',route);
    if (note) query.set('note',note);
    return file+(query.toString()?'?'+query:'');
  }
  function say(text='',bad=false,id='notice') {
    const el=$(id);
    if (!el) return;
    el.textContent=text;
    el.classList.toggle('bad',bad);
    el.hidden=!text;
  }
  const notes={
    registered:'注册完成。请用刚才的邮箱和密码登录。',
    confirm:'请检查邮箱并完成验证。已注册的邮箱可直接登录。',
    verified:'已返回登录页，请用邮箱和密码登录。',
    expired:'验证链接已失效，请检查邮箱或联系管理员。',
    required:'请先登录，或注册一个账号后继续。',
    disabled:'账号已停用，请联系管理员。',
    denied:'此功能仅向管理员开放。',
    out:'已退出登录。',
    localout:'已清除此标签页的会话，未能确认服务端退出。'
  };
  const alertNote = key => {
    if (Object.hasOwn(notes,key)) say(notes[key],['disabled','denied','expired','localout'].includes(key));
  };
  function paintIdentity(row) {
    all('[data-admin]').forEach(el=>el.hidden=row?.role!=='admin' && !(page==='home' && row?.role==='school'));
    all('[data-admin-only]').forEach(el=>el.hidden=row?.role!=='admin');
    all('[data-guest]').forEach(el=>el.hidden=!!row);
    all('[data-exit]').forEach(el=>el.hidden=!row);
    all('[data-email]').forEach(el=>{el.textContent=row?.email||'';el.title=el.textContent;});
  }
  function displaySummary(summary) {
    for (const key of metrics) $(key).textContent=summary ? String(summary[key]) : '—';
  }
  document.body.classList.toggle('demo',demo);
  all('[data-demo]').forEach(el=>el.hidden=!demo || el.id==='demo-admin' || el.id==='demo-school');
  all('[data-mode]').forEach(el=>{
    el.hidden=auth.mode==='live';
    el.textContent=demo?'本地演示 · 未接后端':auth.mode==='live'?'':'后端配置无效';
  });
  all('[data-exit]').forEach(el=>el.onclick=async()=>{
    if (page==='workspace' && !window.confirm('退出会关闭工作台。已提交的待同步更改会保存在本机，下次登录后继续同步。未提交的表单不会保留。确定退出？')) return;
    el.disabled=true;
    if ($('protected')) $('protected').hidden=true;
    center?.lock();
    cloud?.lock();
    applications?.lock();
    services?.lock();
    clearAwards?.();
    for (const dialog of all('dialog')) if (dialog.open) dialog.close();
    if ($('mount')) $('mount').replaceChildren();
    try { await auth.logout(); go('login.html?note=out'); }
    catch { go('login.html?note=localout'); }
  });
  function home() {
    alertNote(params.get('note'));
    let renderedRole='';
    const update = async()=>{
      let actor;
      try { actor=await auth.me(); }
      catch (e) { say(auth.message(e),true); }
      paintIdentity(actor);
      const role=actor?.role||'guest';
      if (renderedRole===role) return;
      renderedRole=role;
      const admin=role==='admin';
      groups.forEach(({links,story,original,copy},i)=>{
        const rows=personal[i];
        links.replaceChildren(...(admin?original:rows.map(([id,title,hint],j)=>{
          const link=document.createElement('a');
          link.setAttribute('href',workspace+'#'+id);
          link.innerHTML=appIcon([['calendar','signin','event','layout'],['training','member','schedule','dashboard'],['equipment','inventory','ledger','room'],['estimate','calendar','faq','bot']][i][j])+'<b>'+title+'</b><span>'+hint+'</span>';
          return link;
        })));
        story.innerHTML=admin?copy:[
          '<h3>选一场活动，<br>留好时间。</h3><p>报名后在自己的日程里查看地点和名额状态。活动当天可以签到。</p>',
          '<h3>第一次来？</h3><p>先了解入社步骤，再挑选带练。签到后，回到个人记录查看进度。</p>',
          '<h3>出发前，<br>查一次记录。</h3><p>核对资产编号、时段和待归还的仪器。需审批的事项从申请中心提交。</p>',
          '<h3>做好准备，<br>带上问题。</h3><p>先试算项目开支，查看任务要求。有疑问可以直接提交建议。</p>'
        ][i];
        choices[i].querySelector('sup').textContent=String(admin?original.length:rows.length);
      });
      catalog.querySelector('.catalog-note').textContent=admin?'共 19 个工具，按账号权限显示。':'成员与新生 · 16 项常用功能';
      catalog.hidden=false;
      document.querySelector('.showcase').hidden=actor?.role==='member';
      filter();
    };

    const nav=$('directory'), toggle=document.querySelector('.menu');
    function expand(isOpen) {
      toggle.setAttribute('aria-expanded',String(isOpen));
      nav.classList.toggle('expanded',isOpen);
    }
    toggle.onclick=()=>expand(toggle.getAttribute('aria-expanded')!=='true');
    nav.onclick=()=>expand(false);
    document.addEventListener('keydown',e=>{if(e.key==='Escape') expand(false);});
    document.addEventListener('click',e=>{if(!nav.contains(e.target)&&!toggle.contains(e.target)) expand(false);});
    let activeSection;
    const chosen=(id=location.hash||'#top')=>{
      if (id===activeSection) return;
      activeSection=id;
      for (const a of nav.querySelectorAll('a')) {
        if (a.getAttribute('href')===id) a.setAttribute('aria-current','location');
        else a.removeAttribute('aria-current');
      }
    };
    addEventListener('hashchange',()=>chosen());
    let pending=false;
    function trackSection(){
      if (pending) return;
      pending=true;
      requestAnimationFrame(()=>{
        const line=innerHeight*.36;
        const bottom=innerHeight+window.scrollY>=document.documentElement.scrollHeight-2;
        chosen(bottom || $('guide').getBoundingClientRect().top<=line ? '#guide' :
          $('tools').getBoundingClientRect().top<=line ? '#tools' : '#top');
        pending=false;
      });
    }
    addEventListener('scroll',trackSection,{passive:true});
    chosen();
    const choices=all('.choices')[0].querySelectorAll('button');
    const finder=$('finder'), catalog=$('tools');
    let selected=choices[0];
    function filter(){
      const q=finder.value.trim().toLowerCase();
      catalog.classList.toggle('searching',!!q);
      let hits=0;
      for (const option of choices) {
        const group=$(option.getAttribute('aria-controls'));
        const label=option.textContent.replace(/\d+$/,'');
        const before=hits;
        for (const a of group.querySelectorAll('a')) {
          const allowed=!a.closest('[data-admin]')?.hidden;
          const match=allowed && (label+a.textContent).toLowerCase().includes(q);
          a.hidden=!match;
          if (match) hits++;
        }
        option.setAttribute('aria-pressed',String(!q && option===selected));
        group.hidden=q ? hits===before : option!==selected;
      }
      if ($('match-bar')) $('match-bar').hidden=!q;
      $('match-note').hidden=!q;
      $('match-note').textContent=hits?'找到 '+hits+' 个工具':'没有找到相关工具，请换个关键词。';
      if ($('finder-clear')) $('finder-clear').hidden=!q;
    }
    finder.oninput=filter;
    finder.addEventListener('keydown',e=>{
      if (e.key==='Escape'&&finder.value) {e.preventDefault();finder.value='';filter();}
    });
    if ($('finder-clear')) $('finder-clear').onclick=()=>{finder.value='';filter();finder.focus();};
    for (const b of choices) b.onclick=()=>{
      selected=b;
      finder.value='';
      filter();
    };
    for (const list of all('.tool-list')) {
      for (const a of list.querySelectorAll('a')) {
        const id=a.getAttribute('href').split('#')[1];
        a.insertAdjacentHTML('afterbegin',appIcon(id));
      }
    }
    const groups=all('.collection').map(group=>{
      const links=group.querySelector('.tool-list'),story=group.querySelector('.story');
      return {links,story,original:[...links.querySelectorAll('a')],copy:story.innerHTML};
    });
    update();
    auth.observe(update);
    const themes=all('[data-theme-option]');
    for (const button of themes) button.onclick=()=>{
      for (const other of themes) other.setAttribute('aria-pressed',String(other===button));
      document.querySelector('.showcase').dataset.theme=button.dataset.themeOption;
      requestAnimationFrame(fit);
    };
    // 让浏览器缩放工作台自身渲染出的只读 DOM。
    const frame=$('preview'), screen=frame.parentElement;
    function fit() {
      const width=screen.clientWidth;
      if (!width) return;
      const virtual=width<430 ? 414 : 1240;
      frame.style.width=virtual+'px';
      frame.style.transform='scale('+width/virtual+')';
      const main=frame.contentDocument?.getElementById('home');
      const height=main ? Math.ceil(main.getBoundingClientRect().bottom) : (virtual===414 ? 765 : 821);
      frame.style.height=height+'px';
      screen.style.height=Math.ceil(height*width/virtual)+'px';
    }
    frame.addEventListener('load',fit);
    // 高度是 fit 的输出。只响应宽度变化，并在下一帧调整，避免在观察回调内反复改自身尺寸。
    if (window.ResizeObserver) {
      let observedWidth;
      new ResizeObserver(([entry])=>{
        if (observedWidth===entry.contentRect.width) return;
        observedWidth=entry.contentRect.width;
        requestAnimationFrame(fit);
      }).observe(screen);
    }
    addEventListener('resize',fit);
    fit();
  }
  function accountForm() {
    const reg=page==='register';
    const next = actor => {
      if (!allowed(actor)) return go('index.html?note=denied');
      if (actor.role==='school') return go('admin.html#approvals');
      if (actor.role==='admin') return go(route ? workspace+'#'+route : 'admin.html');
      go(toAdmin ? 'admin.html' : workspace+(route?'#'+route:''));
    };
    $('switch').href=address(reg?'login.html':'register.html');
    if (!reg && location.hash) {
      // 确认邮件可能带临时令牌。不保留回调片段，不以片段中的角色或身份登录。
      const hash=new URLSearchParams(location.hash.slice(1));
      history.replaceState(null,'',location.pathname+location.search);
      alertNote(hash.has('error')?'expired':'verified');
    } else alertNote(params.get('note'));
    if (auth.mode==='error') return say('请管理员检查 supabase-config.js 的项目地址和公开密钥。',true);
    if (location.protocol==='file:') {
      if ($('demo-admin')) $('demo-admin').hidden=true;
      if ($('demo-school')) $('demo-school').hidden=true;
      return say('请从已发布的站点或本机 localhost 打开此页。直接打开文件无法登录和读取工作台。',true);
    }
    const submit=$('submit'), password=$('password'), reveal=$('reveal'), repeat=$('repeat'), pwdHint=$('pwd-hint');
    submit.disabled=false;
    reveal.onclick=()=>{
      const show=password.type==='password';
      password.type=show?'text':'password';
      if (repeat) repeat.type=show?'text':'password';
      reveal.textContent=show?'隐藏':'显示';
      reveal.setAttribute('aria-pressed',String(show));
    };
    if (reg && repeat && pwdHint) {
      const updateHint=()=>{
        const p=password.value, r=repeat.value;
        pwdHint.classList.remove('good','bad');
        if (!p && !r) {pwdHint.hidden=true;pwdHint.textContent='';return;}
        pwdHint.hidden=false;
        if (p.length<8) {
          pwdHint.textContent='密码还需至少 '+(8-p.length)+' 个字符（共 8 至 128 位）。';
        } else if (!r) {
          pwdHint.textContent='密码长度符合要求，请再次输入确认。';
          pwdHint.classList.add('good');
        } else if (p!==r) {
          pwdHint.textContent='两次输入的密码不一致。';
          pwdHint.classList.add('bad');
        } else {
          pwdHint.textContent='两次密码一致，可以注册。';
          pwdHint.classList.add('good');
        }
      };
      password.addEventListener('input',updateHint);
      repeat.addEventListener('input',updateHint);
    }
    if (demo && !reg) auth.me().then(row=>{
      $('demo-admin').hidden=!!row;
      if ($('demo-school')) $('demo-school').hidden=!!row;
    }).catch(()=>{});
    if (demo && !reg) $('demo-admin').onclick=()=>{
      try { auth.demoAdmin(); go('admin.html'); } catch(e) {say(auth.message(e),true);}
    };
    if (demo && !reg && $('demo-school')) $('demo-school').onclick=()=>{
      try { auth.demoSchool(); go('admin.html#approvals'); } catch(e) {say(auth.message(e),true);}
    };
    $('auth-form').onsubmit=async e=>{
      e.preventDefault();
      if (submit.disabled) return;
      if (reg && $('repeat').value!==password.value) {
        $('repeat').focus();
        return say('两次密码不一致，请重新确认。',true);
      }
      const label=submit.textContent;
      submit.disabled=true;
      submit.textContent=reg?'正在注册…':'正在登录…';
      say();
      try {
        const email=$('email').value;
        if (reg) go(address('login.html',await auth.register(email,password.value)));
        else next(await auth.login(email,password.value));
      } catch(error) {
        say(auth.message(error),true);
        submit.disabled=false;
        submit.textContent=label;
      }
    };
  }
  function protectedPage() {
    let started=false, checking=false, initialId, initialRole, queued=false;
    const lock=()=>{
      $('protected').hidden=true;
      center?.lock();
      cloud?.lock();
      applications?.lock();
      services?.lock();
      clearAwards?.();
      for (const dialog of all('dialog')) if (dialog.open) dialog.close();
      $('checkpoint').hidden=false;
    };
    const verify=async()=>{
      if (checking) {queued=true;return;}
      checking=true;
      try {
        const actor=await auth.me();
        if (!actor || (initialId && actor.id!==initialId)) {
          lock();
          return go(address('login.html','required'));
        }
        if (!actor.enabled || !allowed(actor)
            || (initialRole && actor.role!==initialRole)) {
          lock();
          return go('index.html?note=denied');
        }
        paintIdentity(actor);
        $('checkpoint').hidden=true;
        $('protected').hidden=false;
        if (!started) {
          initialId=actor.id;
          initialRole=actor.role;
          if (page==='admin') {
            const allPanels=['overview','members','activities','catalog','approvals','tasks','notices','stats','awards','accounts'];
            if (actor.role==='school') {
              if ($('admin-heading')) $('admin-heading').textContent='学校审批中心';
              if ($('admin-role-label')) $('admin-role-label').textContent='学校审批人';
              for (const key of allPanels) {
                $(key).hidden=key!=='approvals';
                $(key+'-tab').setAttribute('aria-pressed',String(key==='approvals'));
              }
              applications=window.ApplyCenter.admin(verify,actor);
              $('approvals-tab').onclick=()=>applications.refresh();
              history.replaceState(null,'',location.pathname+'#approvals');
              document.title='申请审批 · 学校审批中心 · 工创工作台';
              await applications.refresh();
            } else {
              services=Participation.admin(verify);
              center=setupTaskCenter(verify);
              applications=window.ApplyCenter.admin(verify,actor);
              const selectPanel=(id,opts={})=>{
                if (!allPanels.includes(id)) id='overview';
                for (const key of allPanels) {
                  $(key).hidden=key!==id;
                  $(key+'-tab').setAttribute('aria-pressed',String(key===id));
                }
                const activeTab=$(id+'-tab');
                if (activeTab?.scrollIntoView) requestAnimationFrame(()=>{
                  const rect=activeTab.getBoundingClientRect();
                  if (rect.top<0 || rect.bottom>innerHeight || rect.left<0 || rect.right>innerWidth)
                    activeTab.scrollIntoView({block:'nearest',inline:'nearest'});
                });
                if (id!=='accounts') say();
                if (!$('protected').hidden) {
                  history.replaceState(null,'',location.pathname+'#'+id);
                  cloud?.select(id);
                  if (opts.serviceKind) services.focusKind(opts.serviceKind);
                  else services.refresh();
                  if (opts.reviewStatus || opts.reviewSchoolStatus) {
                    applications.focusFilter({status:opts.reviewStatus,schoolStatus:opts.reviewSchoolStatus});
                  } else applications.refresh();
                  document.title=$(id+'-tab').firstChild?.textContent+' · 管理中心 · 工创工作台';
                  if (id==='tasks'&&opts.taskStatus) center.focusStatus(opts.taskStatus);
                  else if (id==='tasks'||id==='stats') center.refresh();
                  else if (id==='accounts') $('refresh').onclick?.();
                }
              };
              cloud=setupCloudAdmin(verify,applications,selectPanel);
              clearAwards=setupAwards(initialId,verify,selectPanel);
              for (const key of ['overview','members','activities','catalog','approvals','notices']) {
                $(key+'-tab').onclick=()=>selectPanel(key);
              }
              const tab=location.hash.slice(1);
              if (allPanels.includes(tab)) {
                if (tab==='awards') $('awards-tab').click();
                else selectPanel(tab);
              } else {
                selectPanel('overview');
              }
              await manager(verify);
              applications.refresh();
            }
          } else {
            if (actor.role==='member') {
              center=setupMemberTasks(verify);
              center.refresh();
            }
            await mountDesk(verify,actor);
          }
          started=true;
        } else {
          cloud?.refresh();
          applications?.refresh();
          services?.refresh();
          if (page==='admin' && initialRole==='admin' && !$('accounts').hidden) await $('refresh').onclick();
          else if (center) await center.refresh();
        }
      } catch(e) {
        // 已验证的编辑页断网时仍允许记录，登录失效或角色变化仍立即锁定。
        if (started && page==='workspace' && e.code==='network' && !$('protected').hidden) {
          cloud?.offline();
          return;
        }
        lock();
        if (['login','disabled'].includes(e.code)) return go(address('login.html',e.code==='disabled'?'disabled':'required'));
        $('check-text').textContent=auth.message(e);
        $('retry').hidden=$('relogin').hidden=false;
      } finally {
        checking=false;
        if (queued) { queued=false; verify(); }
      }
    };
    $('retry').onclick=verify;
    $('relogin').href=address('login.html');
    addEventListener('pagehide',lock);
    // 归档页面中的对话框、订阅和旧身份都已锁定，恢复时从当前会话重建。
    addEventListener('pageshow',event=>{if (event.persisted) location.reload();});
    auth.observe(verify);
    return verify();
  }
  // 仅装入成员能独立使用的两份工具子页，业务操作由外层按账号办理。
  function memberView(payload) {
    const block=/<script type="application\/json" id="bundle">([\s\S]*?)<\/script>/;
    const match=payload.match(block);
    if (!match) throw Error('工具目录无法读取');
    const data=JSON.parse(match[1]);
    const keep=['layout','estimate'];
    data.catalog=data.catalog.filter(item=>keep.includes(item.id));
    data.pages=Object.fromEntries(keep.map(id=>[id,data.pages[id]]));
    if (data.catalog.length!==keep.length || !keep.every(id=>data.pages[id])) throw Error('工具目录有误');
    const safe=JSON.stringify(data).replaceAll('<','\\u003c');
    return window.LiveDesk.member(payload).replace(block,()=>'<script type="application/json" id="bundle">'+safe+'</script>');
  }
  async function mountDesk(verify,actor) {
    const mount=$('mount');
    const frame=document.createElement('iframe');
    frame.id='desk';
    frame.title='工创工作台';
    const source=mount.dataset.source;
    // 只在身份检查完成后加载载荷：成员仅取公开裁剪载荷，管理员在发布站点经数据库 RPC 取完整载荷。
    let payload;
    if (actor.role==='admin' && source!=='app.html') {
      payload=await auth.adminWorkbench();
    } else {
      const response=await fetch(source,{credentials:'same-origin',cache:'no-cache'});
      if (!response.ok) throw Error('工作台文件无法读取');
      payload=await response.text();
    }
    if (!payload.includes('id="bundle"')) throw Error('工作台文件不完整');
    frame.addEventListener('load',async()=>{
      const desk=frame.contentWindow;
      if (!desk?.GC) {
        say('未能打开工作台，请核对站点文件并刷新。',true);
        return;
      }
      cloud=setupDeskCloud(desk,actor,verify);
      await cloud.ready;
      if ($('protected').hidden || !frame.contentWindow) return;
      if (actor.role==='member') {
        applications=window.ApplyCenter.member(actor,desk,cloud,verify);
        applications.refresh();
      }
      frame.hidden=false;
      $('load')?.remove();
      if (actor.role==='member') {
        services=window.MemberDesk(actor,desk,cloud,applications,verify,center);
        const change=()=>{
          const next=location.hash.slice(1);
          if (next&&!memberRoutes.has(next)) {
            services.lock();$('protected').hidden=true;go('index.html?note=denied');
          } else services.route(next);
        };
        addEventListener('hashchange',change);
        services.route(route);
      } else if (route) frame.contentDocument.querySelector('[data-tool="'+route+'"]')?.click();
      function syncRoute(){
        const hash=desk.location.hash;
        if (actor.role==='member') {
          services.tool(hash.slice(1));
          return;
        }
        document.title=hash?desk.document.title:'我的工作台 · 工创工作台';
        if (!hash || /^#[a-z]{1,24}$/.test(hash)) history.replaceState(null,'',location.pathname+hash);
      }
      desk.addEventListener('hashchange',syncRoute);
      syncRoute();
      // 成员端不再显示无意义的「提交概要」，概要完全由服务端真实数据聚合。
      $('share').hidden=actor.role!=='admin';
      $('share').disabled=actor.role!=='admin';
      try { await auth.opened(); }
      catch (e) {
        if (['disabled','login'].includes(e.code)) return verify();
        say('未能记录打开次数。工作簿请另存到本机。',true);
      }
    },{once:true});
    const adapted=window.LiveDesk.prepare(payload);
    if (actor.role==='member') document.body.classList.add('personal');
    frame.srcdoc=actor.role==='admin'?adapted:memberView(adapted);
    frame.hidden=true;
    mount.append(frame);
    $('share').onclick=async()=>{
      if (actor.role!=='admin') return;
      try {
        const current=await auth.me();
        displaySummary(current?.summary||{registrations:0,attendance:0,trainings:0,equipment:0});
        say('',false,'share-error');
        $('share-box').showModal();
      } catch { say('无法读取服务端统计概要。',true); }
    };
    $('share-cancel').onclick=()=>$('share-box').close();
    $('share-box').addEventListener('click',e=>{
      if (e.target!==$('share-box')||$('share-submit').disabled) return;
      const r=$('share-box').getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('share-box').close();
    });
    $('share-submit').onclick=async()=>{
      if (actor.role!=='admin') return;
      const btn=$('share-submit');
      btn.disabled=true;
      try {
        await auth.share();
        $('share-box').close();
        say(demo?'已按服务端记录刷新概要。':'已按服务端真实记录刷新统计概要。');
      } catch(e) {
        if (['disabled','login'].includes(e.code)) return verify();
        say(auth.message(e),true,'share-error');
      } finally { btn.disabled=false; }
    };
  }
  async function manager(verify) {
    let rows=[], editing;
    const tbody=$('users'), refresh=$('refresh');
    const text=(tag,value,cls='')=>{
      const el=document.createElement(tag);
      el.textContent=value;
      el.className=cls;
      return el;
    };
    const format=(iso,time=true)=>iso ? new Date(iso).toLocaleString('zh-CN',{
      year:'numeric',month:'2-digit',day:'2-digit',...(time?{hour:'2-digit',minute:'2-digit',hour12:false}:{})
    }) : '尚未打开';
    const action=(title,fn,cls='')=>{
      const button=text('button',title,cls);
      button.type='button';button.onclick=fn;
      return button;
    };
    function show(row) {
      $('detail-email').textContent=row.email;
      $('activity').textContent='注册于 '+format(row.created_at)+'。工作台共打开 '+row.opens+' 次，最近一次为 '+format(row.last_opened)+'。';
      $('timestamp').textContent=row.summary?'服务端实时聚合（最近活跃 '+format(row.shared_at)+'）':'尚无参与记录。';
      displaySummary(row.summary);
      $('detail').showModal();
    }
    function ask(row,kind) {
      editing={row,kind};
      const label={remove:'删除',enable:'启用',disable:'停用',school:'设为学校审批',member:'取消学校审批'}[kind];
      $('target').textContent=row.email;
      $('change-heading').textContent=label+'？';
      $('consequence').textContent={
        remove:'账号、角色、打开记录、概要、云端工作簿、报名、预约、借还、申请及任务分配和提交将永久删除，统计也会更新。此操作无法撤销。本机另存的工作簿不受影响。',
        enable:'此账号可以重新登录系统。',
        disable:'此账号将不能登录、同步工作簿、提交任务或审批。已打开的页面会在下次权限检查时锁定，未另存的更改可能丢失。',
        school:'此账号将变更为「学校审批人」，登录后仅可查看已上报学校的申请并进行学校审批，不能修改其他管理数据。已打开会话需重新登录。',
        member:'此账号将恢复为普通成员角色，不再拥有学校审批权限。已打开会话需重新登录。'
      }[kind];
      say('',false,'change-error');
      $('apply').textContent='确认'+label;
      $('apply').className='pill '+(['enable','school'].includes(kind)?'primary':'destructive');
      $('confirm').showModal();
    }
    function draw() {
      const q=$('query').value.toLowerCase().trim(),state=$('state').value,roleVal=$('role-filter')?.value||'all';
      const filtered=rows.filter(row=>row.email.toLowerCase().includes(q) &&
        (state==='all' || row.enabled===(state==='active')) &&
        (roleVal==='all' || row.role===roleVal));
      $('total').textContent=filtered.length===rows.length ? String(rows.length) : filtered.length+' / '+rows.length;
      $('empty').hidden=!!filtered.length;
      $('empty').textContent=rows.length?'没有符合条件的账号。':'暂无注册账号。';
      tbody.replaceChildren();
      for (const row of filtered) {
        const admin=row.role==='admin', school=row.role==='school';
        const tr=document.createElement('tr');
        const cell=(title,value='',cls='')=>{
          const td=text('td',value,cls);
          td.dataset.label=title;
          tr.append(td);
          return td;
        };
        cell('账号','','who').append(text('b',row.email),text('small',format(row.created_at,false)+' 注册'));
        cell('角色',admin?'管理员':school?'学校审批人':'普通用户');
        cell('状态').append(text('span',row.enabled?'已启用':'已停用',row.enabled?'enabled':'paused'));
        cell('打开次数',String(row.opens));
        cell('最近打开',format(row.last_opened));
        const control=cell('操作','','operations');
        control.append(action('概要',()=>show(row)));
        if (!admin) control.append(
          action(school?'取消学校审批':'设为学校审批',()=>ask(row,school?'member':'school')),
          action(row.enabled?'停用':'启用',()=>ask(row,row.enabled?'disable':'enable')),
          action('删除',()=>ask(row,'remove'),'danger'));
        tbody.append(tr);
      }
    }
    $('close-detail').onclick=()=>$('detail').close();
    $('detail').addEventListener('click',e=>{
      if (e.target!==$('detail')) return;
      const r=$('detail').getBoundingClientRect();
      if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('detail').close();
    });
    $('query').oninput=$('state').onchange=draw;
    if ($('role-filter')) $('role-filter').onchange=draw;
    if ($('accounts-export')) $('accounts-export').onclick=()=>{
      const q=$('query').value.toLowerCase().trim(),state=$('state').value,roleVal=$('role-filter')?.value||'all';
      const filtered=rows.filter(row=>row.email.toLowerCase().includes(q) &&
        (state==='all' || row.enabled===(state==='active')) &&
        (roleVal==='all' || row.role===roleVal));
      if (!filtered.length) return say('当前筛选下没有可导出的账号记录。',true);
      const quote=v=>{
        const raw=String(v??'');
        return '"'+(/^[\s\uFEFF]*[=+\-@|]|^[\uFEFF]*[\t\r]/.test(raw)?"'":'')+raw.replaceAll('"','""')+'"';
      };
      const line=vals=>vals.map(quote).join(',');
      const header=['邮箱','角色','状态','注册日期','打开次数','最近打开工作台','报名','签到','培训','设备'];
      const csv=[line(header),...filtered.map(r=>line([
        r.email,r.role==='admin'?'管理员':r.role==='school'?'学校审批人':'普通用户',
        r.enabled?'已启用':'已停用',format(r.created_at,false),r.opens,format(r.last_opened),
        r.summary?r.summary.registrations:'—',r.summary?r.summary.attendance:'—',
        r.summary?r.summary.trainings:'—',r.summary?r.summary.equipment:'—'
      ]))].join('\r\n');
      const a=document.createElement('a');
      a.download='工创账号列表-'+new Date(Date.now()+28800000).toISOString().slice(0,10)+'.csv';
      a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      say('已导出当前筛选条件下的 '+filtered.length+' 条账号记录 CSV。');
    };
    refresh.onclick=async()=>{
      if (refresh.disabled) return;
      refresh.disabled=true;
      say();
      try { rows=await auth.list(); draw(); }
      catch(e) {
        rows=[];draw();
        if (['forbidden','disabled','login'].includes(e.code)) {
          $('protected').hidden=true;
          center?.lock();
          cloud?.lock();
          clearAwards?.();
          for (const dialog of all('dialog')) if (dialog.open) dialog.close();
          if (e.code==='forbidden') go('index.html?note=denied');
          else go(address('login.html',e.code==='disabled'?'disabled':'required'));
        } else say(auth.message(e),true);
      } finally {refresh.disabled=false;}
    };
    $('cancel').onclick=()=>$('confirm').close();
    $('apply').onclick=async()=>{
      const {row,kind}=editing;
      $('apply').disabled=$('cancel').disabled=true;
      try {
        if (kind==='remove') await auth.remove(row.id);
        else if (kind==='school'||kind==='member') await auth.setRole(row.id,kind);
        else await auth.setEnabled(row.id,kind==='enable');
        $('confirm').close();
        await refresh.onclick();
        if ($('notice').hidden) say('已'+({remove:'删除',disable:'停用',enable:'启用',school:'设为学校审批人',member:'恢复为普通成员'})[kind]+' '+row.email+'。');
      } catch(e) {
        if (['forbidden','disabled','login'].includes(e.code)) return verify();
        say(auth.message(e),true,'change-error');
      } finally { $('apply').disabled=$('cancel').disabled=false; }
    };
    await refresh.onclick();
  }
  if (page==='home') home();
  else if (page==='register'||page==='login') accountForm();
  else if (page==='workspace'||page==='admin') protectedPage();
})();
