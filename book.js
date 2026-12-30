(() => {
  const $ = id => document.getElementById(id);
  const fa = n => n.toLocaleString('fa-IR');
  const normalize = s => s.normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[آأإ]/g,'ا').replace(/[\s\u200c\u200d\u064b-\u065fـ()]/g,'');
  const records = names.map(([name,page,row,y],id) => ({name,page,row,y,id,key:normalize(name),group:id<3351?'main':'extra'}));
  const section = r => `${r.group==='main'?'فهرست اصلی':'فهرست دوم'} · ردیف ${fa(r.row)} · صفحهٔ ${fa(r.page)}`;
  const storageKey = 'ta-hamishe-lights-v1';
  let lit = new Set(), onlyLit = false, page = 1;
  const size = 24;
  function warn(){ $('warning').textContent='ذخیره‌سازی مرورگر در دسترس نیست؛ شمع‌ها فقط تا زمان بستن صفحه روشن می‌مانند.'; }
  function readLit() {
    const ids=JSON.parse(localStorage.getItem(storageKey)||'[]');
    return new Set(Array.isArray(ids) ? ids.filter(id=>Number.isInteger(id) && records[id]) : []);
  }
  try {lit=readLit();} catch {warn();}
  const modal = document.querySelector('dialog');
  $('close').onclick = () => modal.close();
  function emit(id,on){
    document.dispatchEvent(new CustomEvent('candle:change',{detail:{id,on,count:lit.size,ids:[...lit]}}));
  }
  function animateCandle(lamp, on){
    if(reduced || !lamp.animate) return Promise.resolve();
    const effects = [...lamp.querySelectorAll('.burst-ring,.spark,.smoke')];
    effects.forEach(effect=>effect.getAnimations().forEach(animation=>animation.cancel()));
    if(!on){
      const smoke=lamp.querySelector('.smoke').animate([
        {opacity:0,transform:'translateY(3px) scale(.5)'},
        {opacity:.65,transform:'translate(1px,-3px)',offset:.25},
        {opacity:0,transform:'translate(-3px,-16px) scale(1.25)'}
      ],{duration:670,easing:'ease-out'});
      return smoke.finished.catch(()=>{});
    }
    lamp.querySelector('.burst-ring').animate([
      {opacity:.8,transform:'scale(.3)'},{opacity:0,transform:'scale(2.1)'}
    ],{duration:520,easing:'ease-out'});
    lamp.querySelectorAll('.spark').forEach((spark,index)=>{
      spark.animate([
        {opacity:0,transform:'translateY(3px) scale(.7)'},
        {opacity:1,offset:.18},
        {opacity:0,transform:`translate(${(index-2)*5}px,${-10-(index%3)*6}px) scale(.25)`}
      ],{duration:440+index*45,delay:index*18,easing:'ease-out'});
    });
    return Promise.resolve();
  }
  function show(r){
    $('who').textContent = r.name;
    $('ref').textContent = section(r);
    $('paper').src = `pages/${r.page}.webp`;
    $('original').href = `source.pdf#page=${r.page}`;
    modal.querySelector('i').style.top = r.y+'%';
    modal.showModal();
    const scan = $('scan');
    scan.scrollTop = scan.scrollHeight*r.y/100 - scan.clientHeight/2;
    scan.scrollLeft = 0;
  }
  function label(button,r){
    button.setAttribute('aria-pressed',lit.has(r.id));
    button.title = (lit.has(r.id)?'خاموش کردن':'روشن کردن')+' شمع برای '+r.name;
    button.setAttribute('aria-label',button.title);
  }
  function entry(r){
    const el = document.createElement('div');
    el.className='entry';
    el.innerHTML=`<button class="name"><span></span><small></small></button><button class="lamp" aria-pressed="false"><svg class="candle" aria-hidden="true" viewBox="0 0 40 60" fill="none"><circle class="halo" cx="20" cy="15" r="18" fill="url(#candleHalo)"/><g class="burst"><circle class="burst-ring" cx="20" cy="16" r="8"/></g><g class="sparks"><circle class="spark" cx="20" cy="14" r="1.1"/><circle class="spark" cx="20" cy="14" r=".9"/><circle class="spark" cx="20" cy="14" r="1"/><circle class="spark" cx="20" cy="14" r=".8"/><circle class="spark" cx="20" cy="14" r=".9"/></g><path class="smoke" d="M20 21.5C17.5 17.5 22.5 14.5 20 9.5"/><path class="wick" d="M20 22.6V27"/><rect class="wax" x="12.5" y="27" width="15" height="23" rx="2.5"/><ellipse class="wax-top" cx="20" cy="27" rx="7.5" ry="2.2"/><path class="wax-shine" d="M15.4 30v16"/><ellipse class="holder" cx="20" cy="50.5" rx="13" ry="3"/><path class="holder-rim" d="M7 50.5h26"/><g class="flame-wrap"><g class="flame"><path class="flame-outer" d="M20 3C25 8.5 27.5 13.5 25.5 18.5 24.5 21.5 22.5 23 20 23 17.5 23 15.5 21.5 14.5 18.5 12.5 13.5 15 8.5 20 3Z" fill="url(#candleFlameOuter)"/><path class="flame-core" d="M20 11C22.8 14.2 23.4 17.8 21.8 20.6 21.1 21.9 20.6 22.5 20 22.5 19.4 22.5 18.9 21.9 18.2 20.6 16.6 17.8 17.2 14.2 20 11Z" fill="url(#candleFlameCore)"/></g></g></svg></button>`;
    el.querySelector('span').textContent=r.name;
    el.querySelector('small').textContent=section(r);
    el.firstElementChild.onclick=()=>show(r);
    const lamp=el.lastElementChild;
    label(lamp,r);
    if(lit.has(r.id)) el.classList.add('lit');
    let revision=0;
    lamp.onclick=()=>{
      const current=++revision;
      const on=!lit.has(r.id);
      if(on) lit.add(r.id); else lit.delete(r.id);
      try {localStorage.setItem(storageKey,JSON.stringify([...lit]));} catch {warn();}
      emit(r.id,on);
      label(lamp,r);
      el.classList.toggle('lit',on);
      count();
      const effect=animateCandle(lamp,on);
      if(onlyLit && !on){
        effect.then(()=>{
          if(current!==revision || !onlyLit || lit.has(r.id) || !lamp.isConnected) return;
          const restoreFocus=document.activeElement===lamp;
          const index=[...$('list').children].indexOf(el);
          render(page,false);
          if(restoreFocus) ($('list').children[index]?.querySelector('.lamp') ??
            $('list').lastElementChild?.querySelector('.lamp') ?? $('mine')).focus();
        });
      }
    };
    return el;
  }
  function count(){ $('mine').textContent=`شمع‌های من (${fa(lit.size)})`; }
  function empty(){
    const el=document.createElement('div'), text=document.createElement('p'), reset=document.createElement('button');
    el.className='empty';
    const none=onlyLit && !lit.size;
    text.textContent=none ? 'هنوز شمعی روشن نکرده‌ای. با لمس شمع کنار هر نام، نوری به یادش روشن کن.' : 'نامی با این مشخصات پیدا نشد. بخشی از نام یا فقط نام خانوادگی را امتحان کن.';
    reset.type='button';
    reset.textContent=none ? 'دیدن همهٔ نام‌ها' : 'پاک کردن جست‌وجو و فیلترها';
    reset.onclick=()=>{
      $('query').value=''; $('group').value='all'; onlyLit=false;
      $('mine').setAttribute('aria-pressed',false);
      render(1,true);
      $('query').focus({preventScroll:true});
    };
    el.append(text,reset);
    return el;
  }
  function render(requested=1,animate=true){
    const q=normalize($('query').value), group=$('group').value;
    const results=records.filter(r=>(!onlyLit||lit.has(r.id))&&(group==='all'||group===r.group)&&r.key.includes(q));
    const pages=Math.ceil(results.length/size);
    page=Math.max(1,Math.min(Math.trunc(requested)||1,pages));
    $('summary').textContent=results.length?`${fa(results.length)} ردیف · صفحهٔ ${fa(page)} از ${fa(pages)}`:'ردیفی برای نمایش نیست.';
    $('list').replaceChildren(...(results.length ? results.slice((page-1)*size,page*size).map(entry) : [empty()]));
    if(animate && !reduced && window.gsap){
      gsap.fromTo('#list .entry',{opacity:0,y:16,scale:.985},{opacity:1,y:0,scale:1,duration:.5,stagger:.028,ease:'power2.out',clearProps:'transform,opacity'});
    }
    $('num').max=pages||1;
    $('num').value=page;
    $('paging').hidden=pages<2;
    $('total').textContent='از '+fa(pages);
    $('prev').disabled=page===1;
    $('next').disabled=page>=pages;
    count();
  }
  function go(n){render(n,true);$('summary').scrollIntoView();}
  $('query').oninput=()=>render(1,false);
  $('group').onchange=()=>render(1,true);
  $('mine').onclick=()=>{onlyLit=!onlyLit;$('mine').setAttribute('aria-pressed',onlyLit);render(1,true);};
  $('prev').onclick=()=>go(page-1);
  $('next').onclick=()=>go(page+1);
  $('num').onchange=e=>go(e.target.value);
  addEventListener('storage',event=>{
    if(event.key!==storageKey && event.key!==null) return;
    try {lit=readLit(); render(page,false);} catch {warn();}
  });
  render(1,true);
})();
