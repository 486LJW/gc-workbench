'use strict';
// 由已通过验证的管理页安装。绘图函数只在该页面的闭包内使用。
function setupAwards(adminId, verify) {
  const $=id=>document.getElementById(id);
  const form=$('award-form'), paperNode=$('paper'), panel=$('awards');
  const templates=Array.from(document.querySelectorAll('[data-template]'));
  const fields=['recipient','award','event','issuer','date','number'];
  const empty={recipient:'（待填写获奖者）',award:'（待填写奖项）',event:'待填写活动名称',
    issuer:'（待填写颁发单位）',date:'（待填写日期）',number:'—'};
  let renderer, template='gold', proof, revision=0;
  function makeRenderer() {
    // 原工具的版式、字体度量和三种背景。打包时和基线逐字核对。
const W = 1754, H = 1240, X = W / 2, TAU = Math.PI * 2;
const serif = '"Noto Serif SC","Songti SC","SimSun","STSong",serif';
const sans = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
const latin = '"Times New Roman",Georgia,serif';
const themes = {
  gold: {name:'典雅鎏金', ink:'#392d23', heading:'#94611e', trim:'#b3873c', accent:'#a52e23', face:serif},
  jade: {name:'青山叠翠', ink:'#1d3e39', heading:'#175449', trim:'#a07e40', accent:'#176253', face:serif},
  blue: {name:'深蓝几何', ink:'#142f50', heading:'#102f59', trim:'#b48d48', accent:'#164d88', face:sans}
};
const keys = Object.keys(themes);

// All coordinates are in the same landscape design space, including the thumbnails.
function gradient(c, x, y, x2, y2, colors) {
  const g = c.createLinearGradient(x,y,x2,y2);
  colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color));
  return g;
}
function line(c, points, color, weight=1, fill=false) {
  c.beginPath();
  points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
  if (fill) {c.closePath(); c.fillStyle=color; c.fill();}
  else {c.strokeStyle=color; c.lineWidth=weight; c.stroke();}
}
function polygon(c,points,color) {line(c,points,color,0,true);}
function circle(c,x,y,r,color,weight=0) {
  c.beginPath(); c.arc(x,y,r,0,TAU);
  if (weight) {c.lineWidth=weight; c.strokeStyle=color; c.stroke();}
  else {c.fillStyle=color; c.fill();}
}
function diamond(c,x,y,w,h,color) {polygon(c,[[x-w,y],[x,y-h],[x+w,y],[x,y+h]],color);}
function star(c,x,y,r,color) {
  const pts=[];
  for (let i=0;i<10;i++) {
    const a=i*TAU/10, size=i%2 ? r*.43 : r;
    pts.push([x+Math.sin(a)*size,y-Math.cos(a)*size]);
  }
  polygon(c,pts,color);
}
function frame(c,inset,color,weight) {
  c.strokeStyle=color; c.lineWidth=weight;
  c.strokeRect(inset,inset,W-2*inset,H-2*inset);
}
function mirrorCorners(c,draw) {
  for (const x of [0,W]) for (const y of [0,H]) {
    c.save(); c.translate(x,y); c.scale(x?-1:1,y?-1:1); draw(); c.restore();
  }
}
function leaf(c,x,y,a,length,width,color) {
  c.save(); c.translate(x,y); c.rotate(a); c.beginPath(); c.moveTo(0,0);
  c.bezierCurveTo(length*.32,-width,length*.74,-width,length,0);
  c.bezierCurveTo(length*.65,width*.67,length*.29,width,0,0);
  c.fillStyle=color; c.fill(); c.restore();
}
function laurel(c,x,y,size,color) {
  c.save(); c.translate(x,y); c.scale(size,size);
  for (const side of [-1,1]) {
    c.save(); c.scale(side,1); c.strokeStyle=color; c.lineWidth=3;
    c.beginPath(); c.moveTo(-17,70); c.bezierCurveTo(69,51,80,6,67,-40); c.stroke();
    for (let j=0;j<8;j++) {
      const a=.14+j*.222, u=70*Math.sin(a), v=60*Math.cos(a)-2;
      leaf(c,u,v,-a+.48,27-j*.4,8.3-j*.34,color);
      leaf(c,u,v,-a-1.01,26-j*.7,7.7-j*.31,color);
    }
    leaf(c,69,-18,-1.99,32,7,color); c.restore();
  }
  c.restore();
}
function crest(c,theme) {
  const y=169;
  const gold=gradient(c,X-86,y-30,X+76,y+55,['#a37326','#d4a54a','#a57227']);
  laurel(c,X,y,1.02,theme===themes.jade?theme.heading:gold);
  star(c,X,y,48,gold);
  for (const side of [-1,1]) {
    c.save(); c.translate(X,y+12); c.scale(side,1);
    line(c,[[118,0],[298,0]],theme.trim,2);
    diamond(c,115,0,7,5,theme.trim); diamond(c,311,0,5,4,theme.trim);
    c.restore();
  }
}
function scrollwork(c,metal) {
  // A mirrored curling vine forms each corner of the double gilt border.
  c.strokeStyle=metal; c.lineWidth=3.5;
  c.beginPath(); c.moveTo(56,239); c.lineTo(56,167);
  c.bezierCurveTo(116,166,166,116,167,56); c.lineTo(239,56); c.stroke();
  c.lineWidth=2;
  c.beginPath(); c.arc(56,56,90,0,Math.PI/2); c.stroke();
  for(let i=0;i<13;i++) {
    const a=(i+1)*Math.PI/28;
    circle(c,56+100*Math.cos(a),56+100*Math.sin(a),2.5,metal);
  }
  c.save(); c.translate(60,60); c.rotate(Math.PI/4);
  leaf(c,0,0,0,88,15,metal);
  leaf(c,9,0,.47,65,12,metal); leaf(c,9,0,-.47,65,12,metal);
  c.restore();
  for (let i=0;i<2;i++) {
    c.save(); if (i) c.transform(0,1,1,0,0,0);
    c.lineWidth=3;
    c.beginPath(); c.moveTo(62,194);
    c.bezierCurveTo(148,184,147,88,223,88);
    c.bezierCurveTo(289,88,309,69,353,70);
    c.moveTo(129,151); c.bezierCurveTo(175,94,217,160,174,169);
    c.bezierCurveTo(143,173,151,139,169,148); c.stroke();
    circle(c,169,148,5,metal);
    leaf(c,120,158,-1.35,40,8,metal);
    leaf(c,145,126,-.29,58,10,metal);
    leaf(c,188,94,.13,65,12,metal); leaf(c,203,89,-.5,53,9,metal);
    leaf(c,252,86,.09,42,7,metal);
    diamond(c,359,70,10,4,metal); circle(c,378,70,3,metal);
    c.restore();
  }
}
function drawGold(c) {
  c.fillStyle=gradient(c,0,0,0,H,['#fff8e6','#fffdf5','#fffdf6','#fff8e7']);
  c.fillRect(0,0,W,H);
  // Fine interlacing lines at the edges, with a quiet writing area.
  mirrorCorners(c,() => {
    for (let i=0;i<23;i++) {
      c.strokeStyle='rgba(181,132,48,0.085)'; c.lineWidth=1;
      c.beginPath(); c.moveTo(0,560+i*23);
      c.bezierCurveTo(202-i*7,480,55+i*2,38+i*8,830-i*23,0); c.stroke();
    }
  });
  const metal=gradient(c,0,0,W,0,['#9a6926','#d8ae61','#ae7a2b','#d8ae61','#9a6926']);
  frame(c,26,metal,2); frame(c,38,metal,8); frame(c,48,metal,1.8);
  frame(c,70,'#cfa963',1.5);
  mirrorCorners(c,() => scrollwork(c,metal));
  for(const y of [70,H-70]) {
    c.fillStyle='#fffaeb'; c.fillRect(X-134,y-6,268,12);
    for (const s of [-1,1]) {
      c.save(); c.translate(X,y); c.scale(s,1);
      polygon(c,[[28,0],[85,-2],[158,0],[85,2]],metal);
      diamond(c,23,0,7,4,metal); c.restore();
    }
    diamond(c,X,y,13,9,metal); diamond(c,X,y,6,4,'#fff7e8');
  }
}
function drawJade(c) {
  c.fillStyle=gradient(c,0,0,0,H,['#e6f2ee','#fbfcf6','#fdfcf5','#f2f7ec','#d5e6de']);
  c.fillRect(0,0,W,H);
  circle(c,1422,262,90,gradient(c,0,172,0,352,['#e0a166','#f6dbac']));
  for(let i=0;i<13;i++) {
    const y=243+i*7;
    line(c,[[1280,y],[1540,y]],'#f3f7ef',i*.36);
  }
  for(let i=0;i<5;i++) {
    const x=231+i*50, y=290-Math.sin(i*.9)*47-i*11;
    c.beginPath(); c.moveTo(x-20,y-10); c.quadraticCurveTo(x-7,y-10,x,y);
    c.quadraticCurveTo(x+4,y-12,x+18,y-15); c.strokeStyle='#54796e'; c.lineWidth=3; c.stroke();
  }
  // Successive ridges fade into one another like washes of ink.
  for (let j=0;j<7;j++) {
    const pts=[];
    for (let x=0;x<=W+4;x+=4) {
      const edge=Math.pow(Math.abs(x-X)/X,4.8);
      const rough=Math.sin(x*.011+j*2)*70+Math.sin(x*.043+j)*24+Math.cos(x*.117+j*4)*7;
      const y=1080+j*30-edge*(728-j*68)+(edge+.04)*rough+Math.sin(x*.006+j*1.7)*22;
      pts.push([x,y]);
    }
    const color=gradient(c,0,435+j*98,0,1110+j*36,
      [['#b8d9ca','#f5f8ef'],['#a4cbbf','#f9fbf4'],['#7eafa3','#f6f9ee'],['#478d82','#e6f1e7'],
       ['#24776e','#cedfd4'],['#17574e','#98c3b3'],['#10473e','#397d72']][j]);
    polygon(c,[...pts,[W,H],[0,H]],color);
    if (j===3 || j===6) line(c,pts,'#bc984e',2);
  }
  frame(c,34,'#276559',5); frame(c,46,'#c5a45a',2.5);
  mirrorCorners(c,() => {
    line(c,[[46,153],[66,153],[66,66],[153,66],[153,46]],'#bf9957',3);
    line(c,[[46,105],[105,105],[105,46]],'#bf9957',3);
    diamond(c,85,85,11,11,'#bf9957');
  });
}
function drawBlue(c) {
  c.fillStyle=gradient(c,0,0,W,H,['#e4edfa','#fff','#fff','#eaf1fa']); c.fillRect(0,0,W,H);
  const navy=gradient(c,0,0,W,H,['#0a234b','#2364ab','#0a234b']);
  for (let side=0;side<2;side++) {
    c.save();
    if (side) {c.translate(W,H); c.rotate(Math.PI);}
    c.save();
    if (side) c.scale(.74,.74);
    polygon(c,[[0,0],[713,0],[0,386]],'#dbe9f8');
    polygon(c,[[0,0],[635,0],[0,291]],navy);
    polygon(c,[[0,488],[0,0],[274,0]],'#0b2a56');
    polygon(c,[[0,0],[405,0],[0,181]],'#174379');
    polygon(c,[[0,189],[420,0],[462,0],[0,207]],'#dbac53');
    line(c,[[0,360],[719,0]],'#bd9139',3);
    for (let i=0;i<23;i++) {
      line(c,[[0,580+i*16],[229-i*4,248+i*19],[475-i*9,165+i*23]],'rgba(48,107,169,.12)',1.5);
    }
    c.restore();
    polygon(c,[[0,H],[0,H-145],[198,H]],'#0e3766');
    polygon(c,[[0,H-177],[0,H-158],[220,H],[243,H]],'#c79a4b');
    c.restore();
  }
  frame(c,43,'#cea24f',3);
}
function medal(c,key) {
  c.save(); c.translate(391,907);
  const ribbon=key==='gold'?['#751e1c','#c63c2d','#831917']:key==='jade'?['#184e44','#328b78','#104238']:['#0c2950','#205aa0','#0d284e'];
  for (const s of [-1,1]) {
    c.save(); c.scale(s,1); c.rotate(-.29);
    polygon(c,[[0,16],[78,16],[78,143],[39,120],[0,151]],gradient(c,0,0,78,0,ribbon));
    for (const x of [7,70]) line(c,[[x,18],[x,141]],'#f1bc63',2);
    c.restore();
  }
  const foil=gradient(c,-65,-70,66,72,['#925819','#f7da89','#c4892a','#fae199','#96540c']);
  const outer=[];
  for(let j=0;j<288;j++){
    const a=j*TAU/288, r=91+4*Math.cos(24*a);
    outer.push([r*Math.sin(a),r*Math.cos(a)]);
  }
  polygon(c,outer,foil);
  circle(c,0,0,82,'#965e17',2); circle(c,0,0,76,'#fff1b6',2);
  circle(c,0,0,72,gradient(c,42,-70,-45,68,['#b27419','#ffecaa','#daa344']));
  circle(c,0,0,68,'#af7727',2);
  laurel(c,0,2,.69,'#a36a17');
  star(c,0,2,40,'#9e6516'); star(c,0,-1,37,foil);
  c.restore();
}
function background(c,key) {
  ({gold:drawGold,jade:drawJade,blue:drawBlue})[key](c);
  crest(c,themes[key]); medal(c,key);
}
function stamp(c) {
  // A decorative commendation mark. It contains no institution name.
  c.save(); c.translate(1372,998); c.rotate(-.18);
  c.globalAlpha=.62;
  const red='#c24835';
  circle(c,0,0,109,red,6); circle(c,0,0,98,red,2);
  star(c,0,2,46,red);
  c.fillStyle=red; c.textAlign='center'; c.font='700 26px '+serif;
  [...'工创表彰'].forEach((ch,i) => {
    c.save(); c.rotate((i-1.5)*.59); c.fillText(ch,0,-65); c.restore();
  });
  c.font='700 15px '+latin;
  [...'H O N O R'].forEach((ch,i) => {
    c.save(); c.rotate((4-i)*.16); c.fillText(ch,0,82); c.restore();
  });
  for (const s of [-1,1]) {circle(c,s*77,3,4,red); circle(c,s*69,28,2.5,red);}
  c.restore();
}
// Keep text in its own box. For unusually long strings, use two balanced lines.
function typeset(c,text,x,y,width,size,color,face,weight=400,tracking=0,allowWrap=false,halo=false) {
  c.save(); c.translate(x,y); c.fillStyle=color; c.textBaseline='middle'; c.textAlign='left';
  c.font=weight+' '+size+'px '+face;
  const chars=Array.from(text);
  const measure=s => c.measureText(s).width;
  const spacedWidth=arr => tracking ? arr.reduce((n,t)=>n+measure(t),0)+tracking*(arr.length-1) : measure(arr.join(''));
  let lines=[chars];
  if (allowWrap && spacedWidth(chars)>width*1.65 && chars.length>1) {
    const half=Math.ceil(chars.length/2);
    lines=[chars.slice(0,half),chars.slice(half)];
  }
  const scale=Math.min(lines.length===2 ? .58 : 1,width/Math.max(1,...lines.map(spacedWidth)));
  c.scale(scale,scale);
  lines.forEach((arr,i) => {
    let start=-spacedWidth(arr)/2;
    const dy=(i-(lines.length-1)/2)*size*1.22;
    if (halo) {
      c.lineJoin='round'; c.lineWidth=6; c.strokeStyle='rgba(250,252,243,.86)';
      c.strokeText(arr.join(''),start,dy);
    }
    if (!tracking) c.fillText(arr.join(''),start,dy);
    else for(const ch of arr) {c.fillText(ch,start,dy); start+=measure(ch)+tracking;}
  });
  c.restore();
}
function lettering(c,key,data) {
  const t=themes[key];
  const titleColor=key==='gold' ? gradient(c,0,247,0,385,['#875019','#b88634','#80501a']) : t.heading;
  typeset(c,'荣誉证书',X,321,950,130,titleColor,t.face,700,30);
  typeset(c,'CERTIFICATE OF HONOR',X,433,970,28,t.trim,latin,600,7);
  typeset(c,data.recipient,X,548,1150,76,t.ink,t.face,700,0,true);
  line(c,[[X-322,613],[X+322,613]],t.trim,1.8);
  for(const s of [-1,1]) diamond(c,X+s*335,613,7,5,t.trim);
  typeset(c,'在“'+data.event+'”中表现优异，荣获',X,693,1260,44,t.ink,t.face,500,0,true);
  typeset(c,data.award,X,825,714,100,t.accent,t.face,700,data.award.length<=6?13:0,true);
  const span=Math.max(235,Math.min(382,Array.from(data.award).length*57+56));
  for(const s of [-1,1]) {
    c.save(); c.translate(X,825); c.scale(s,1);
    diamond(c,span,0,10,7,t.trim); diamond(c,span+19,0,4,4,t.trim);
    line(c,[[span+30,0],[Math.min(span+139,401),0]],t.trim,2); c.restore();
  }
  typeset(c,'特发此证，以资鼓励。',X,948,632,36,t.ink,t.face,400,2);
  typeset(c,'证书编号  '+data.number,391,1100,466,28,t.ink,t.face,500,0,false,key==='jade');
  stamp(c);
  typeset(c,data.issuer,1348,1001,514,35,t.ink,t.face,600,0,true,key==='jade');
  typeset(c,data.date,1348,1070,445,31,t.ink,t.face,500,0,false,key==='jade');
}
const paper=$('paper'), backdrop=document.createElement('canvas');
backdrop.width=paper.width; backdrop.height=paper.height;
let cachedKey='';
function draw(canvas,key,data,cache=false) {
  const c=canvas.getContext('2d');
  c.save();
  if (cache) {
    if (cachedKey!==key) {
      const base=backdrop.getContext('2d');
      base.save(); base.scale(backdrop.width/W,backdrop.height/H);
      background(base,key); base.restore(); cachedKey=key;
    }
    c.drawImage(backdrop,0,0);
  }
  c.scale(canvas.width/W,canvas.height/H);
  if (!cache) background(c,key);
  lettering(c,key,data);
  c.restore();
}

    return data=>{
      draw(paper,template,data,true);
      paper.setAttribute('aria-label',[themes[template].name,data.recipient,data.event,
        data.award,data.issuer,data.date,data.number].join('，'));
    };
  }
  function report(error='') {
    $('award-error').hidden=!error;
    $('award-error').textContent=error;
  }
  function today(){
    const now=new Date();
    $('date').value=[now.getFullYear(),now.getMonth()+1,now.getDate()].map(v=>String(v).padStart(2,'0')).join('-');
  }
  function status(message) {
    $('award-status').textContent=message;
    $('export').disabled=$('print').disabled=!proof;
    document.querySelector('.proof').classList.toggle('ready',!!proof);
  }
  function draft() {
    revision++;
    document.body.classList.remove('printing');
    const hadProof=!!proof;
    proof=null;
    report();
    status('填写后点击「生成奖状」，核对预览再打印或导出。');
    if (hadProof) renderer(empty);
  }
  function choose(button) {
    if (button.dataset.template===template) return;
    template=button.dataset.template;
    for (const b of templates) b.setAttribute('aria-pressed',String(b===button));
    const shouldDraw=!proof;
    draft();
    if (shouldDraw) renderer(empty);
  }
  function clear() {
    revision++;
    proof=renderer=null;
    document.body.classList.remove('printing');
    for (const key of fields) {
      $(key).value='';
      $(key).removeAttribute('aria-invalid');
    }
    paperNode.width=3508;
    paperNode.setAttribute('aria-label','荣誉证书空白样式');
    report();
    status('填写后点击「生成奖状」，核对预览再打印或导出。');
    switchTo(false);
  }
  async function authorize(version) {
    if ($('protected').hidden || version!==revision) return false;
    try {
      const actor=await window.Account.me();
      if (version!==revision || $('protected').hidden) return false;
      if (actor?.enabled && actor.id===adminId && actor.role==='admin') return true;
    } catch {
      // 权限暂时不能确认时同样停止操作，交还页面级检查处理。
    }
    clear();
    $('protected').hidden=true;
    await verify();
    return false;
  }
  function switchTo(open) {
    panel.hidden=!open;
    $('accounts').hidden=open;
    $('accounts-tab').setAttribute('aria-pressed',String(!open));
    $('awards-tab').setAttribute('aria-pressed',String(open));
  }
  $('accounts-tab').onclick=()=>{ revision++; switchTo(false); };
  $('awards-tab').onclick=async()=>{
    if (!await authorize(++revision)) return;
    if (!renderer) {
      renderer=makeRenderer();
      renderer(empty);
      today();
    }
    switchTo(true);
  };
  for (const button of templates) button.onclick=()=>{ if (renderer && !panel.hidden) choose(button); };
  form.oninput=e=>{
    e.target.removeAttribute('aria-invalid');
    draft();
  };
  form.onreset=e=>{
    e.preventDefault();
    for (const id of fields) { $(id).value=''; $(id).removeAttribute('aria-invalid'); }
    today();
    draft();
    $('recipient').focus();
  };
  function readForm() {
    const data={};
    for (const key of fields) {
      const field=$(key);
      const value=field.value.trim();
      if (!value || !field.checkValidity()) {
        field.setAttribute('aria-invalid','true');
        field.focus();
        report('请核对'+field.parentElement.firstChild.textContent+'，此项不能为空。');
        return null;
      }
      data[key]=value;
    }
    const [year,month,day]=data.date.split('-');
    data.date=year+'年'+Number(month)+'月'+Number(day)+'日';
    return data;
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if (panel.hidden || !renderer) return;
    const data=readForm();
    if (!data || !await authorize(++revision) || panel.hidden) return;
    report();
    renderer(data);
    proof=data;
    status('奖状已生成。请核对姓名、奖项与编号，打印时可选择另存为 PDF。');
    if (matchMedia('(max-width:900px)').matches) paperNode.scrollIntoView({block:'center'});
  };
  function current() {
    if (!proof || panel.hidden || $('protected').hidden) return false;
    if (JSON.stringify(readForm())===JSON.stringify(proof)) return true;
    draft();
    report('内容已变化，请重新生成奖状。');
    return false;
  }
  $('export').onclick=async()=>{
    if (!current()) return;
    const version=revision;
    const blob=await new Promise(resolve=>paperNode.toBlob(resolve,'image/png'));
    if (!blob) return report('PNG 生成失败，请重试。');
    if (!await authorize(version) || !current()) return;
    const link=document.createElement('a');
    link.download=('荣誉证书_'+proof.number+'_'+proof.recipient).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')+'.png';
    const url=URL.createObjectURL(blob);
    link.href=url;
    document.body.appendChild(link);
    try { link.click(); status('已请求下载 PNG，请在本机核对保存结果。'); }
    finally { link.remove(); setTimeout(()=>URL.revokeObjectURL(url),30000); }
  };
  $('print').onclick=async()=>{
    if (!current() || !await authorize(revision) || !current()) return;
    document.body.classList.add('printing');
    try { window.print(); }
    finally { document.body.classList.remove('printing'); }
  };
  if (location.hash==='#awards') $('awards-tab').click();
  return clear;
}
