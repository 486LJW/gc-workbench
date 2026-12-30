'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const page = document.body.dataset.page;
  const auth = window.Account;
  const params = new URLSearchParams(location.search);
  const demo = auth.mode === 'demo';
  const workspace = 'app.html';
  const tool = (page==='workspace' ? location.hash.slice(1) : params.get('tool')) || '';
  const route = /^[a-z]{1,24}$/.test(tool) ? tool : '';
  const toAdmin = page==='admin' || params.get('next')==='admin';
  const go = url => location.replace(url);
  let clearAwards, center, cloud, applications;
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
    all('[data-admin]').forEach(el=>el.hidden=row?.role!=='admin');
    all('[data-guest]').forEach(el=>el.hidden=!!row);
    all('[data-exit]').forEach(el=>el.hidden=!row);
    all('[data-email]').forEach(el=>{el.textContent=row?.email||'';el.title=el.textContent;});
  }
  function displaySummary(summary) {
    for (const key of metrics) $(key).textContent=summary ? String(summary[key]) : '—';
  }
  document.body.classList.toggle('demo',demo);
  all('[data-demo]').forEach(el=>el.hidden=!demo || el.id==='demo-admin');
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
    clearAwards?.();
    for (const dialog of all('dialog')) if (dialog.open) dialog.close();
    if ($('mount')) $('mount').replaceChildren();
    try { await auth.logout(); go('login.html?note=out'); }
    catch { go('login.html?note=localout'); }
  });
  function home() {
    alertNote(params.get('note'));
    const update = async()=>{
      let actor;
      try { actor=await auth.me(); }
      catch (e) { say(auth.message(e),true); }
      paintIdentity(actor);
      $('teaching-count').textContent=actor?.role==='admin'?'4':'3';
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
      $('match-note').hidden=!q;
      $('match-note').textContent=hits?'找到 '+hits+' 个工具':'没有找到相关工具，请换个关键词。';
    }
    finder.oninput=filter;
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
      if ((toAdmin || route==='cert') && actor.role!=='admin') return go('index.html?note=denied');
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
      return say('请从已发布的站点或本机 localhost 打开此页。直接打开文件无法登录和读取工作台。',true);
    }
    const submit=$('submit'), password=$('password'), reveal=$('reveal');
    submit.disabled=false;
    reveal.onclick=()=>{
      const show=password.type==='password';
      password.type=show?'text':'password';
      reveal.textContent=show?'隐藏':'显示';
      reveal.setAttribute('aria-pressed',String(show));
    };
    if (demo && !reg) auth.me().then(row=>{
      $('demo-admin').hidden=!!row;
    }).catch(()=>{});
    if (demo && !reg) $('demo-admin').onclick=()=>{
      try { auth.demoAdmin(); go('admin.html'); } catch(e) {say(auth.message(e),true);}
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
        if (!actor.enabled || ((page==='admin' || route==='cert') && actor.role!=='admin')
            || (initialRole==='admin' && actor.role!=='admin')) {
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
            center=setupTaskCenter(verify);
            applications=window.ApplyCenter.admin(verify);
            cloud=setupCloudAdmin(verify,applications);
            const panels=['accounts','approvals','members','activities','tasks','stats','awards'];
            const selectPanel=id=>{
              for (const key of panels) {
                $(key).hidden=key!==id;
                $(key+'-tab').setAttribute('aria-pressed',String(key===id));
              }
              if (id!=='accounts') say();
              if (!$('protected').hidden) {
                history.replaceState(null,'',location.pathname+'#'+id);
                cloud.select(id);
                applications.refresh();
                document.title=$(id+'-tab').firstChild?.textContent+' · 管理后台 · 工创工作台';
                if (id==='tasks'||id==='stats') center.refresh();
                else if (id==='accounts') $('refresh').onclick?.();
              }
            };
            clearAwards=setupAwards(initialId,verify,selectPanel);
            for (const key of ['members','activities','approvals']) $(key+'-tab').onclick=()=>selectPanel(key);
            const tab=location.hash.slice(1);
            if (panels.slice(1).includes(tab)) $(tab+'-tab').click();
            await manager(verify);
            applications.refresh();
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
          if (page==='admin' && !$('accounts').hidden) await $('refresh').onclick();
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
    auth.observe(verify);
    return verify();
  }
  // 发布文件保持原样。成员视图在 iframe 启动前去掉证书目录项和对应的子页，
  // 搜索、工具切换、成长档案的关联入口和内部 hash 导航共用这份目录。
  function memberView(payload) {
    const block=/<script type="application\/json" id="bundle">([\s\S]*?)<\/script>/;
    const match=payload.match(block);
    if (!match) throw Error('工具目录无法读取');
    const data=JSON.parse(match[1]);
    data.catalog=data.catalog.filter(item=>item.id!=='cert');
    delete data.pages.cert;
    if (data.catalog.length!==18 || Object.keys(data.pages).length!==18) throw Error('工具目录有误');
    const safe=JSON.stringify(data).replaceAll('<','\\u003c');
    return payload.replace(block,()=>'<script type="application/json" id="bundle">'+safe+'</script>');
  }
  async function mountDesk(verify,actor) {
    const mount=$('mount');
    const frame=document.createElement('iframe');
    frame.id='desk';
    frame.title='工创工作台';
    const source=mount.dataset.source;
    // 只在身份检查完成后读取原件，并按当前角色选择 iframe 内容。
    const response=await fetch(source,{credentials:'same-origin',cache:'no-cache'});
    if (!response.ok) throw Error('工作台文件无法读取');
    const payload=await response.text();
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
      if (route) frame.contentDocument.querySelector('[data-tool="'+route+'"]')?.click();
      function syncRoute(){
        const hash=desk.location.hash;
        document.title=hash?desk.document.title:'我的工作台 · 工创工作台';
        if (!hash || /^#[a-z]{1,24}$/.test(hash)) history.replaceState(null,'',location.pathname+hash);
      }
      desk.addEventListener('hashchange',syncRoute);
      syncRoute();
      $('share').disabled=false;
      try { await auth.opened(); }
      catch (e) {
        if (['disabled','login'].includes(e.code)) return verify();
        say('未能记录打开次数。工作簿请另存到本机。',true);
      }
    },{once:true});
    frame.srcdoc=window.LiveDesk.prepare(actor.role==='admin' ? payload : memberView(payload));
    frame.hidden=true;
    mount.append(frame);
    let draft;
    $('share').onclick=()=>{
      try {
        const book=frame.contentWindow.GC;
        const lessons=book.lessons();
        const sum=field=>lessons.reduce((n,item)=>n+item[field],0);
        draft={registrations:sum('registered'),attendance:sum('present'),
          trainings:book.get('training',[]).length,equipment:book.get('equipment',[]).length};
        displaySummary(draft);
        say('',false,'share-error');
        $('share-box').showModal();
      } catch { say('请先核对工作簿内容。',true); }
    };
    $('share-cancel').onclick=()=>$('share-box').close();
    $('share-submit').onclick=async()=>{
      const btn=$('share-submit');
      btn.disabled=true;
      try {
        await auth.share(draft);
        $('share-box').close();
        say(demo?'已更新本地演示概要。':'已提交这四项合计数。');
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
      $('timestamp').textContent=row.summary?'用户提交于 '+format(row.shared_at):'用户还没有提交工作簿概要。';
      displaySummary(row.summary);
      $('detail').showModal();
    }
    function ask(row,kind) {
      editing={row,kind};
      const label={remove:'删除',enable:'启用',disable:'停用'}[kind];
      $('target').textContent=row.email;
      $('change-heading').textContent=label+'账号？';
      $('consequence').textContent={
        remove:'账号、角色、打开记录、概要、云端工作簿及该账号的任务分配和提交将永久删除，统计也会更新。此操作无法撤销。本机另存的工作簿不受影响。',
        enable:'此账号可以重新登录工作台。',
        disable:'此账号将不能登录、同步工作簿、提交任务或概要。已打开的页面会在下次权限检查时锁定，未另存的更改可能丢失。'
      }[kind];
      say('',false,'change-error');
      $('apply').textContent='确认'+label;
      $('apply').className='pill '+(kind==='enable'?'primary':'destructive');
      $('confirm').showModal();
    }
    function draw() {
      const q=$('query').value.toLowerCase().trim(),state=$('state').value;
      const filtered=rows.filter(row=>row.email.toLowerCase().includes(q) &&
        (state==='all' || row.enabled===(state==='active')));
      $('total').textContent=filtered.length===rows.length ? String(rows.length) : filtered.length+' / '+rows.length;
      $('empty').hidden=!!filtered.length;
      $('empty').textContent=rows.length?'没有符合条件的账号。':'暂无注册账号。';
      tbody.replaceChildren();
      for (const row of filtered) {
        const admin=row.role==='admin';
        const tr=document.createElement('tr');
        const cell=(title,value='',cls='')=>{
          const td=text('td',value,cls);
          td.dataset.label=title;
          tr.append(td);
          return td;
        };
        cell('账号','','who').append(text('b',row.email),text('small',format(row.created_at,false)+' 注册'));
        cell('角色',admin?'管理员':'普通用户');
        cell('状态').append(text('span',row.enabled?'已启用':'已停用',row.enabled?'enabled':'paused'));
        cell('打开次数',String(row.opens));
        cell('最近打开',format(row.last_opened));
        const control=cell('操作','','operations');
        control.append(action('概要',()=>show(row)));
        if (!admin) control.append(action(row.enabled?'停用':'启用',()=>ask(row,row.enabled?'disable':'enable')),
          action('删除',()=>ask(row,'remove'),'danger'));
        tbody.append(tr);
      }
    }
    $('close-detail').onclick=()=>$('detail').close();
    $('query').oninput=$('state').onchange=draw;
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
        else await auth.setEnabled(row.id,kind==='enable');
        $('confirm').close();
        await refresh.onclick();
        if ($('notice').hidden) say('已'+({remove:'删除',disable:'停用',enable:'启用'})[kind]+' '+row.email+'。');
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
