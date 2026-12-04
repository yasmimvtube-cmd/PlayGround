(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = 1000, H = 560;
  const $ = (id) => document.getElementById(id);
  const kinds = {
    shambler: {cost:15, speed:38, hp:36, damage:8, rate:1.05, color:'#a1aa7a', dark:'#5e694c', name:'SHAMBLER'},
    runner: {cost:25, speed:76, hp:24, damage:7, rate:.62, color:'#c18a6b', dark:'#79523e', name:'GRAVE RUNNER'},
    brute: {cost:40, speed:24, hp:105, damage:20, rate:1.35, color:'#858b69', dark:'#4f5941', name:'THE BRUTE'}
  };
  let hero, mobs, bullets, particles, decor, blood, elapsed, selected, running, ended, frenzy, frenzyLeft, frenzyCooldown, spawnClock, toastClock, lastTime, audioOn;
  let pointer = {x:W/2,y:H/2};
  let seed = 41;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  function init() {
    hero = {x:W*.52,y:H*.48,hp:100,max:100,level:1,attack:0,walk:0,angle:0,invuln:0};
    mobs = []; bullets = []; particles = []; decor = [];
    blood=45; elapsed=0; selected='shambler'; running=true; ended=false; frenzy=0; frenzyLeft=0; frenzyCooldown=0; spawnClock=0; toastClock=0; lastTime=performance.now();
    for (let i=0;i<36;i++) decor.push({x:rand()*W,y:rand()*H,type:rand(),scale:.5+rand()*.8,rot:rand()*6.28});
    spawn('shambler',hero.x-102,hero.y+50,true); spawn('shambler',hero.x+102,hero.y+55,true); spawn('runner',hero.x+60,hero.y-105,true);
    $('overlay').hidden=true; $('canvasHint').style.opacity='1'; updateUI(); requestAnimationFrame(loop);
  }
  function spawn(kind,x,y,free=false) {
    const spec=kinds[kind];
    if(!free && blood<spec.cost){notify('NOT ENOUGH BLOOD — THE DEAD ARE HUNGRY');return false;}
    if(mobs.length>=32){notify('YOUR HORDE IS AT ITS LIMIT');return false;}
    if(!free) blood-=spec.cost;
    const a=rand()*Math.PI*2, r=free?0:8;
    mobs.push({kind,x:clamp(x+r*Math.cos(a),25,W-25),y:clamp(y+r*Math.sin(a),35,H-25),hp:spec.hp,max:spec.hp,attack:rand()*.7,walk:rand()*6,angle:0,stun:0,flash:0});
    if(!free){burst(x,y,spec.color,8); updateUI();}
    return true;
  }
  function clamp(n,a,b){return Math.max(a,Math.min(b,n));}
  function notify(text){const el=$('toast');el.textContent=text;el.classList.add('show');toastClock=1.5;}
  function burst(x,y,color,n=6){for(let i=0;i<n;i++){let a=rand()*Math.PI*2,s=20+rand()*90;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.3+rand()*.55,max:.85,color,size:1.5+rand()*3});}}
  function nearest(x,y,arr=mobs){let best=null,dist=Infinity;for(const m of arr){const d=(m.x-x)**2+(m.y-y)**2;if(d<dist){dist=d;best=m;}}return best;}
  function loop(now){if(ended)return;const dt=Math.min(.04,(now-lastTime)/1000);lastTime=now;if(running)update(dt);draw();requestAnimationFrame(loop);}
  function update(dt){
    elapsed+=dt; blood=Math.min(100,blood+dt*1.12); frenzyCooldown=Math.max(0,frenzyCooldown-dt); frenzyLeft=Math.max(0,frenzyLeft-dt); frenzy=frenzyLeft>0?1:0; hero.invuln=Math.max(0,hero.invuln-dt);
    if(elapsed>=90){finish(false);return;}
    hero.level=1+Math.floor(elapsed/30);
    // The hunter keeps moving, breaking away from nearby threats while drifting through the graveyard.
    const danger=nearest(hero.x,hero.y); let dx=Math.sin(elapsed*.21)*.55,dy=Math.cos(elapsed*.17)*.45;
    if(danger){let vx=hero.x-danger.x,vy=hero.y-danger.y,d=Math.hypot(vx,vy)||1;dx+=vx/d*1.25;dy+=vy/d*1.25;}
    let dl=Math.hypot(dx,dy)||1;dx/=dl;dy/=dl;const hs=63+hero.level*5;hero.x=clamp(hero.x+dx*hs*dt,40,W-40);hero.y=clamp(hero.y+dy*hs*dt,45,H-40);hero.walk+=dt*7;hero.angle=Math.atan2(dy,dx);
    hero.attack-=dt;
    if(hero.attack<=0 && mobs.length){let target=nearest(hero.x,hero.y);if(target){hero.attack=Math.max(.56,1.08-(hero.level-1)*.12);let a=Math.atan2(target.y-hero.y,target.x-hero.x);bullets.push({x:hero.x+Math.cos(a)*13,y:hero.y+Math.sin(a)*13,vx:Math.cos(a)*285,vy:Math.sin(a)*285,life:1.25,damage:hero.level===1?13:hero.level===2?16:19});}}
    for(const m of mobs){const spec=kinds[m.kind];m.attack-=dt;m.walk+=dt*(m.kind==='runner'?10:6);m.flash=Math.max(0,m.flash-dt);m.stun=Math.max(0,m.stun-dt);let vx=hero.x-m.x,vy=hero.y-m.y,d=Math.hypot(vx,vy)||1;m.angle=Math.atan2(vy,vx);
      if(d>23 && !m.stun){const sp=spec.speed*(frenzy?1.65:1);m.x=clamp(m.x+vx/d*sp*dt,16,W-16);m.y=clamp(m.y+vy/d*sp*dt,26,H-16);}
      if(d<33 && m.attack<=0){m.attack=spec.rate*(frenzy?.67:1);hero.hp-=spec.damage*(frenzy?1.35:1);hero.invuln=.12;burst(hero.x,hero.y,'#dc7661',3);if(hero.hp<=0){hero.hp=0;finish(true);return;}}
    }
    for(const b of bullets){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;for(const m of mobs){if(m.hp>0 && Math.hypot(b.x-m.x,b.y-m.y)<13){m.hp-=b.damage;m.flash=.12;b.life=0;burst(b.x,b.y,'#e6d998',3);if(m.hp<=0){burst(m.x,m.y,kinds[m.kind].color,10);blood=Math.min(100,blood+5);m.dead=true;}break;}}}
    bullets=bullets.filter(b=>b.life>0);mobs=mobs.filter(m=>!m.dead&&m.hp>0);
    for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;p.life-=dt;}particles=particles.filter(p=>p.life>0);
    if(toastClock>0){toastClock-=dt;if(toastClock<=0)$('toast').classList.remove('show');}
    updateUI();
  }
  function finish(win){ended=true;running=false;$('overlay').hidden=false;$('overlaySymbol').textContent=win?'☠':'☀';$('overlayEyebrow').textContent=win?'THE HUNTER HAS FALLEN':'THE NIGHT ENDS';$('overlayTitle').textContent=win?'A feast.':'Sunrise.';$('overlayText').textContent=win?'The graveyard belongs to the dead. You survived '+formatTime(elapsed)+' of the hunt.':'The hunter made it through the night. Your horde held for '+formatTime(elapsed)+'.';$('restartBtn').textContent=win?'HUNT AGAIN ↗':'TRY AGAIN ↗';draw();}
  function formatTime(s){let m=Math.floor(s/60),ss=Math.floor(s%60);return String(m).padStart(2,'0')+':'+String(ss).padStart(2,'0');}
  function updateUI(){ $('hpText').textContent=Math.ceil(hero.hp);$('healthFill').style.width=(hero.hp/hero.max*100)+'%';$('heroLevel').textContent=String(hero.level).padStart(2,'0');$('timer').textContent=formatTime(Math.max(0,90-elapsed));$('bloodText').textContent=Math.floor(blood);$('bloodFill').style.width=blood+'%';$('aliveText').textContent=String(mobs.length).padStart(2,'0');$('waveText').textContent=elapsed<25?'THE DEAD ARE RISING':elapsed<55?'THE HUNTER GROWS STRONGER':elapsed<75?'THE NIGHT IS TURNING':'DAWN IS CLOSE';$('frenzyCooldown').textContent=frenzyLeft>0?'ACTIVE '+frenzyLeft.toFixed(1)+'s':frenzyCooldown>0?Math.ceil(frenzyCooldown)+'s':'READY';$('frenzyBtn').classList.toggle('ready',frenzyCooldown<=0&&blood>=30);}
  function draw(){
    ctx.clearRect(0,0,W,H);
    const grad=ctx.createRadialGradient(W*.5,H*.44,30,W*.5,H*.5,650);grad.addColorStop(0,'#34392a');grad.addColorStop(.52,'#272c22');grad.addColorStop(1,'#171b17');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
    // Mist bands and faint moonlit ground texture.
    for(let i=0;i<5;i++){ctx.fillStyle=`rgba(190,201,155,${.018+i*.002})`;ctx.beginPath();ctx.ellipse(80+i*215,120+(i%2)*210,180,28,Math.sin(elapsed*.12+i)*.08,0,Math.PI*2);ctx.fill();}
    ctx.save();ctx.strokeStyle='#89916a';ctx.globalAlpha=.12;ctx.lineWidth=1;for(let i=0;i<150;i++){const gx=(i*157+31)%W,gy=(i*83+17)%H;ctx.beginPath();ctx.moveTo(gx,gy);ctx.lineTo(gx+2+((i*7)%4),gy-2-((i*11)%4));ctx.stroke();}ctx.globalAlpha=.28;ctx.setLineDash([3,8]);ctx.strokeStyle='#adb58a';ctx.strokeRect(16,16,W-32,H-32);ctx.setLineDash([]);ctx.restore();
    for(const d of decor)drawDecor(d);
    // Old path through the burial ground
    ctx.save();ctx.strokeStyle='#625e45';ctx.globalAlpha=.16;ctx.lineWidth=36;ctx.beginPath();ctx.moveTo(-20,450);ctx.bezierCurveTo(240,370,370,490,535,350);ctx.bezierCurveTo(690,215,805,300,1020,110);ctx.stroke();ctx.restore();
    for(const m of mobs)drawMob(m);
    drawHero();
    for(const b of bullets){ctx.save();ctx.shadowBlur=14;ctx.shadowColor='#fff0a9';ctx.fillStyle='#fff0bb';ctx.beginPath();ctx.arc(b.x,b.y,3.8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(b.x,b.y,1.5,0,Math.PI*2);ctx.fill();ctx.restore();}
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    if(pointer.inside){ctx.save();ctx.strokeStyle='rgba(204,229,136,.5)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(pointer.x,pointer.y,12,0,Math.PI*2);ctx.moveTo(pointer.x-17,pointer.y);ctx.lineTo(pointer.x-7,pointer.y);ctx.moveTo(pointer.x+7,pointer.y);ctx.lineTo(pointer.x+17,pointer.y);ctx.moveTo(pointer.x,pointer.y-17);ctx.lineTo(pointer.x,pointer.y-7);ctx.moveTo(pointer.x,pointer.y+7);ctx.lineTo(pointer.x,pointer.y+17);ctx.stroke();ctx.restore();}
    // dark vignette
    const vg=ctx.createRadialGradient(W/2,H/2,170,W/2,H/2,630);vg.addColorStop(0,'transparent');vg.addColorStop(1,'rgba(4,7,5,.45)');ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
    if(!running&&!ended){ctx.fillStyle='#080b08aa';ctx.fillRect(0,0,W,H);ctx.fillStyle='#e7e8d8';ctx.textAlign='center';ctx.font='500 13px "DM Mono", monospace';ctx.fillText('PAUSED',W/2,H/2);}
  }
  function drawDecor(d){ctx.save();ctx.translate(d.x,d.y);ctx.rotate(d.rot);if(d.type<.32){ctx.fillStyle='#404936';ctx.globalAlpha=.75;ctx.beginPath();ctx.moveTo(0,-12*d.scale);ctx.lineTo(-8*d.scale,7*d.scale);ctx.lineTo(7*d.scale,7*d.scale);ctx.closePath();ctx.fill();ctx.fillStyle='#625a42';ctx.fillRect(-1.5,4*d.scale,3,7*d.scale);}else if(d.type<.64){ctx.fillStyle='#88836a';ctx.globalAlpha=.55;ctx.fillRect(-5*d.scale,-9*d.scale,10*d.scale,18*d.scale);ctx.fillStyle='#aaa286';ctx.fillRect(-6*d.scale,-8*d.scale,12*d.scale,4*d.scale);ctx.fillStyle='#262b21';ctx.fillRect(-3*d.scale,-2*d.scale,2*d.scale,3*d.scale);ctx.fillRect(1*d.scale,-2*d.scale,2*d.scale,3*d.scale);ctx.strokeStyle='#77745c';ctx.beginPath();ctx.moveTo(-9*d.scale,10*d.scale);ctx.lineTo(9*d.scale,10*d.scale);ctx.stroke();}else{ctx.fillStyle='#7c7860';ctx.globalAlpha=.32;ctx.beginPath();ctx.ellipse(0,0,4*d.scale,2*d.scale,0,0,7);ctx.fill();}ctx.restore();}
  function drawMob(m){const k=kinds[m.kind];ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.angle+Math.PI/2);ctx.globalAlpha=.42;ctx.fillStyle='#0c100c';ctx.beginPath();ctx.ellipse(0,9,m.kind==='brute'?13:9,5,0,0,7);ctx.fill();ctx.globalAlpha=1;
    // crooked legs
    ctx.strokeStyle=k.dark;ctx.lineWidth=m.kind==='brute'?4:3;ctx.lineCap='round';let bob=Math.sin(m.walk)*2;ctx.beginPath();ctx.moveTo(-4,3);ctx.lineTo(-5+bob,11);ctx.moveTo(4,3);ctx.lineTo(5-bob,11);ctx.stroke();
    ctx.fillStyle=m.flash>0?'#f4e3ba':k.color;ctx.beginPath();ctx.ellipse(0,-1,m.kind==='brute'?11:8,10,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=m.flash>0?'#fff1c8':k.dark;ctx.beginPath();ctx.arc(0,-10,m.kind==='brute'?7:6,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e9d889';ctx.fillRect(-3,-11,2,2);ctx.fillRect(2,-11,2,2);
    ctx.strokeStyle=k.dark;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-6,-1);ctx.lineTo(-10,5);ctx.moveTo(6,-1);ctx.lineTo(10,4);ctx.stroke();
    if(m.hp<m.max){ctx.rotate(-m.angle-Math.PI/2);ctx.fillStyle='#171a15';ctx.fillRect(-10,-20,20,2);ctx.fillStyle='#d27562';ctx.fillRect(-10,-20,20*(m.hp/m.max),2);}ctx.restore();}
  function drawHero(){ctx.save();ctx.translate(hero.x,hero.y);ctx.rotate(hero.angle+Math.PI/2);ctx.globalAlpha=.45;ctx.fillStyle='#070907';ctx.beginPath();ctx.ellipse(0,11,10,5,0,0,7);ctx.fill();ctx.globalAlpha=1;
    ctx.strokeStyle='#4b4d3e';ctx.lineWidth=4;ctx.lineCap='round';let bob=Math.sin(hero.walk)*2;ctx.beginPath();ctx.moveTo(-4,5);ctx.lineTo(-5+bob,13);ctx.moveTo(4,5);ctx.lineTo(5-bob,13);ctx.stroke();
    ctx.fillStyle='#333e36';ctx.beginPath();ctx.moveTo(-8,-8);ctx.lineTo(-9,6);ctx.quadraticCurveTo(0,10,9,6);ctx.lineTo(8,-8);ctx.closePath();ctx.fill();ctx.fillStyle='#c8bea0';ctx.beginPath();ctx.arc(0,-11,6,0,Math.PI*2);ctx.fill();ctx.fillStyle='#877c5e';ctx.beginPath();ctx.moveTo(-6,-14);ctx.lineTo(0,-22);ctx.lineTo(7,-14);ctx.closePath();ctx.fill();ctx.fillStyle='#f0da8d';ctx.fillRect(-2,-12,2,2);ctx.fillRect(2,-12,2,2);
    if(hero.invuln>0){ctx.strokeStyle='rgba(255,215,145,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.stroke();}
    // Level pip above the hunter
    ctx.rotate(-hero.angle-Math.PI/2);ctx.fillStyle='#d7cf9f';ctx.font='9px "DM Mono", monospace';ctx.textAlign='center';ctx.fillText('LV '+hero.level,0,-28);ctx.restore();}
  function canvasPoint(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
  canvas.addEventListener('pointermove',e=>{const p=canvasPoint(e);pointer={...p,inside:true};});canvas.addEventListener('pointerleave',()=>pointer.inside=false);
  canvas.addEventListener('pointerdown',e=>{if(ended||!running)return;const p=canvasPoint(e);pointer={...p,inside:true};if(spawn(selected,p.x,p.y)){ $('canvasHint').style.opacity='0';}});
  document.querySelectorAll('.unit-card').forEach((el,i)=>el.addEventListener('click',()=>{selected=el.dataset.unit;document.querySelectorAll('.unit-card').forEach(x=>x.classList.toggle('selected',x===el));notify(kinds[selected].name+' SELECTED — CLICK THE GROUND TO SEND');}));
  function useFrenzy(){if(ended||!running)return;if(frenzyCooldown>0){notify('FRENZY RETURNS IN '+Math.ceil(frenzyCooldown)+' SECONDS');return;}if(blood<30){notify('FRENZY NEEDS 30 BLOOD');return;}if(!mobs.length){notify('RAISE A HORDE FIRST');return;}blood-=30;frenzyLeft=6;frenzyCooldown=19;burst(hero.x,hero.y,'#efaa6b',20);notify('FRENZY — THE DEAD HUNGER');updateUI();}
  $('frenzyBtn').addEventListener('click',useFrenzy);
  $('pauseBtn').addEventListener('click',()=>{if(ended)return;running=!running;$('pauseBtn').textContent=running?'Ⅱ':'▶';if(running){lastTime=performance.now();}else draw();});
  $('restartBtn').addEventListener('click',init);
  $('soundBtn').addEventListener('click',()=>{audioOn=!audioOn;$('soundBtn').innerHTML=audioOn?'♫ <span>SOUND ON</span>':'♫ <span>SOUND OFF</span>';});audioOn=true;
  window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();if(e.repeat)return;if(e.key===' '){$('pauseBtn').click();return;}if(e.key.toLowerCase()==='f'){useFrenzy();return;}const index={'1':'shambler','2':'runner','3':'brute'}[e.key];if(index){selected=index;document.querySelectorAll('.unit-card').forEach(x=>x.classList.toggle('selected',x.dataset.unit===selected));}});
  init();
})();
