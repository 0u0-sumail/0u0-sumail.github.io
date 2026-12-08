/* Original lighthearted tycoon-style soundtrack and game sounds.
   Everything is synthesized locally with Web Audio. No external requests.
   Autoplay is attempted on page load; restricted browsers resume on the first existing game gesture. */
(() => {
  'use strict';
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const state = {ctx:null, master:null, music:null, effects:null, musicTimer:null,
    startTime:0, step:0, tempo:106, muted:false, scene8MusicOff:false, scene8EffectsOff:false, duckEnds:0, talking:0,
    boilTimer:null, boilOn:false, fryBed:null, fryNodes:null};
  const stage = document.querySelector('#gameStage');
  const button = document.querySelector('#soundToggle');
  const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
  function ready(){
    if (!AudioContextClass) return false;
    if (!state.ctx){
      const c = state.ctx = new AudioContextClass();
      state.master = c.createGain(); state.master.gain.value = .72;
      state.music = c.createGain(); state.music.gain.value = .39;
      state.effects = c.createGain(); state.effects.gain.value = .60;
      state.music.connect(state.master); state.effects.connect(state.master);
      state.master.connect(c.destination);
      c.onstatechange = () => { if (c.state === 'running') syncMusic(); };
    }
    if (state.ctx.state === 'suspended') state.ctx.resume().catch(()=>{});
    if (!state.musicTimer) {
      state.startTime = state.ctx.currentTime + .09;
      state.step = 0;
      state.musicTimer = setInterval(scheduleMusic, 85);
      scheduleMusic();
    }
    return true;
  }
  function osc(freq, time, dur, amp, type='sine', bus=state.effects, opts={}){
    if (!state.ctx || state.muted) return;
    const c=state.ctx, o=c.createOscillator(), g=c.createGain();
    o.type=type;
    o.frequency.setValueAtTime(Math.max(20,freq),time);
    if (opts.end) o.frequency.exponentialRampToValueAtTime(Math.max(20,opts.end),time+dur);
    g.gain.setValueAtTime(.0001,time);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002,amp),time+Math.min(dur*.16,.028));
    g.gain.exponentialRampToValueAtTime(.0001,time+dur);
    o.connect(g);g.connect(bus);o.start(time);o.stop(time+dur+.015);
  }
  function noise(time,dur,amp,highpass=1200){
    if (!state.ctx || state.muted) return;
    const c=state.ctx, count=Math.max(32,Math.ceil(c.sampleRate*dur));
    const buf=c.createBuffer(1,count,c.sampleRate), arr=buf.getChannelData(0);
    for(let i=0;i<count;i++)arr[i]=(Math.random()*2-1)*Math.pow(1-i/count,.55);
    const src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    src.buffer=buf; f.type='highpass'; f.frequency.value=highpass;
    g.gain.setValueAtTime(Math.max(.0002,amp),time);
    g.gain.exponentialRampToValueAtTime(.0001,time+dur);
    src.connect(f);f.connect(g);g.connect(state.effects);
    src.start(time);src.stop(time+dur);
  }
  function bell(n,t,a=.32, dur=.3, bus=state.music){
    const f=NOTE(n); osc(f,t,dur,a,'sine',bus);
    osc(f*2.01,t,dur*.56,a*.16,'sine',bus);
    osc(f*3.02,t,dur*.25,a*.08,'sine',bus);
  }
  function pluck(n,t,a=.16,dur=.19){
    const f=NOTE(n);osc(f,t,dur,a,'triangle',state.music);
    osc(f*2,t,dur*.55,a*.18,'sine',state.music);
  }
  // Eight bars, 4/4, G major, 106 bpm. Entirely original melody.
  const chords=[[55,59,62,67],[52,55,59,64],[48,52,55,60],[50,54,57,62],
    [55,59,62,67],[52,55,59,64],[48,52,55,60],[50,54,57,62]];
  const melody=[
    74,null,76,null,79,76,74,null, 71,null,74,76,74,null,71,null,
    72,null,76,null,79,76,72,null, 69,null,72,74,72,null,69,null,
    74,null,76,79,81,null,79,76, 76,null,74,null,71,74,76,null,
    72,null,74,76,79,null,76,74, 71,null,69,71,74,null,67,null
  ];
  const beat=60/state.tempo, eighth=beat/2;
  function scheduleMusic(){
    if (!state.ctx || state.muted || state.scene8MusicOff || state.ctx.state!=='running') return;
    const c=state.ctx;
    const until=c.currentTime+.32;
    let count=0;
    while(state.startTime+state.step*eighth < until && count++<18){
      const s=state.step, time=state.startTime+s*eighth;
      const bar=Math.floor(s/8)%8, i=s%8, ch=chords[bar];
      if (i===0){
        pluck(ch[0]-12,time,.13,.40);
        osc(90,time,.13,.19,'sine',state.music,{end:46});
        noise(time,.04,.028,3000);
      }
      if (i===4){
        pluck(ch[0]-12,time,.095,.28);
        noise(time,.07,.032,2400);
      }
      if(i===2||i===6)noise(time,.035,.014,5500);
      // light eighth-note pizzicato arpeggio, with rhythmic gaps
      if([0,2,3,5,7].includes(i))pluck(ch[[1,2,3,1,2][[0,2,3,5,7].indexOf(i)]],time,.055,.16);
      if (melody[s%64]!==null) bell(melody[s%64],time+.015,.105,.23);
      state.step++;
    }
  }
  function syncMusic(){
    if(!state.ctx)return;
    // Background audio can be suspended while browser tab is hidden.
    if(state.startTime+state.step*eighth < state.ctx.currentTime-.8){
      state.startTime=state.ctx.currentTime+.08-state.step*eighth;
    }
  }
  function duck(duration=1.4){
    if (!state.ctx) return;
    state.duckEnds=Math.max(state.duckEnds,state.ctx.currentTime+duration);
    state.music.gain.cancelScheduledValues(state.ctx.currentTime);
    state.music.gain.setTargetAtTime(.12,state.ctx.currentTime,.10);
    setTimeout(()=>{
      if(!state.ctx)return;
      const remain=state.duckEnds-state.ctx.currentTime;
      if(remain>0){setTimeout(()=>duckRelease(), Math.ceil(remain*1000)+60);}else duckRelease();
    },Math.ceil(duration*1000)+80);
  }
  function duckRelease(){
    if(!state.ctx || state.scene8MusicOff || state.ctx.currentTime<state.duckEnds-.025)return;
    state.music.gain.cancelScheduledValues(state.ctx.currentTime);
    state.music.gain.setTargetAtTime(.39,state.ctx.currentTime,.30);
  }
  function sound(type){
    if(!state.ctx || state.ctx.state!=='running' || state.muted || state.scene8EffectsOff)return;
    const t=state.ctx.currentTime+.008;
    switch(type){
      case 'type':
        // 부드러운 두 박자의 귀여운 키보드 톡톡 소리. 텍스트 한 단어마다 한 번.
        noise(t,.023,.047,2100);
        osc(680+Math.random()*120,t,.041,.047,'triangle',state.effects,{end:465});
        noise(t+.067,.016,.031,2650);
        osc(910+Math.random()*85,t+.067,.034,.029,'sine',state.effects,{end:670});
        break;
      case 'pickup':
        osc(440,t,.095,.15,'triangle',state.effects,{end:620});
        bell(79,t+.065,.13,.19,state.effects);break;
      case 'place':
        osc(420,t,.13,.12,'sine',state.effects,{end:290});
        osc(780,t+.035,.075,.055,'sine');break;
      case 'eat':
        osc(360,t,.11,.10,'sine',state.effects,{end:670});
        osc(630,t+.075,.12,.12,'triangle',state.effects,{end:820});break;
      case 'gem':
        [79,83,86,91].forEach((n,i)=>bell(n,t+i*.088,.19-i*.018,.38,state.effects));break;
      case 'glassCrash':
        // Sharp layered glass/coin-shatter impact: dry onset, brittle shards,
        // and a short low resonance. Intentionally non-melodic and prominent.
        noise(t,.105,.5704,650);
        noise(t+.012,.15,.4784,1950);
        osc(1790,t,.23,.2484,'triangle',state.effects,{end:1080});
        osc(2690,t+.015,.20,.1656,'sine',state.effects,{end:1500});
        osc(520,t,.22,.2484,'triangle',state.effects,{end:210});
        for(let i=0;i<12;i++){
          const at=t+.038+i*.022+Math.random()*.014;
          noise(at,.032+Math.random()*.075,.1104+Math.random()*.138,1400+Math.random()*3300);
          if(i<7)osc(1750+Math.random()*1600,at,.06+Math.random()*.085,.046+Math.random()*.0598,'triangle',state.effects,{end:800+Math.random()*750});
        }
        break;
      case 'glassCrashBig':
        // Heavier chapter-opening impact: sharp crack then falling glass debris.
        noise(t,.075,.782,1150);
        noise(t+.025,.20,.6808,2700);
        osc(460,t,.28,.4048,'triangle',state.effects,{end:160});
        osc(1470,t+.015,.17,.3312,'triangle',state.effects,{end:890});
        osc(2190,t+.03,.24,.2576,'sine',state.effects,{end:1080});
        for(let i=0;i<17;i++){
          const at=t+.065+i*.031+Math.random()*.025;
          noise(at,.045+Math.random()*.055,.184+Math.random()*.1104,1900+Math.random()*3300);
          if(i%3===0)osc(1050+Math.random()*1900,at,.11,.092,'triangle',state.effects,{end:750});
        }
        break;
      case 'coin':
        // Restrained metallic coin/jingle for the serious news-gem scenes.
        osc(1260,t,.055,.0414,'sine',state.effects,{end:1010});
        osc(1760,t+.012,.11,.02576,'triangle',state.effects,{end:1220});
        osc(840,t+.04,.16,.02024,'sine',state.effects,{end:620});
        noise(t,.02,.01656,2600);
        break;
      case 'win':
        [74,78,81,86,90].forEach((n,i)=>bell(n,t+i*.135,.24,.48,state.effects));
        bell(98,t+.75,.13,.8,state.effects);break;
      case 'salt':
        for(let i=0;i<8;i++){
          noise(t+i*.075,.045,.032,2800);
          osc(660+i%3*70,t+i*.075,.045,.033,'sine');
        }break;
      case 'fry':
        noise(t,.19,.085,2100);
        osc(265,t,.19,.08,'sine',state.effects,{end:420});break;
      case 'boil':
        // Irregular small crackles over the continuous oil sizzle.
        noise(t,.035+Math.random()*.085,.024+Math.random()*.028,1100+Math.random()*2800);
        if(Math.random()<.48) osc(135+Math.random()*170,t,.045+Math.random()*.055,.010+Math.random()*.016,'sine',state.effects,{end:180+Math.random()*160});
        break;
      case 'button':
        // Rounded, clearly audible two-part "bbo-jjak" stage-start cue.
        osc(390,t,.125,.23,'triangle',state.effects,{end:690});
        osc(580,t+.045,.095,.13,'sine',state.effects,{end:820});
        noise(t+.118,.068,.095,1900);
        osc(800,t+.132,.15,.20,'triangle',state.effects,{end:1040});
        osc(1240,t+.175,.12,.085,'sine');
        break;
      case 'whoosh-in':
        // Airy descending page slide.
        noise(t,.43,.13,650);
        osc(700,t,.38,.075,'triangle',state.effects,{end:240});
        break;
      case 'whoosh-out':
        // Airy ascending page slide.
        noise(t,.35,.115,950);
        osc(270,t,.34,.082,'triangle',state.effects,{end:880});
        break;
      case 'pop':
        // Party popper: strong but soft-edged attack.
        noise(t,.18,.26,550);
        osc(170,t,.19,.18,'sine',state.effects,{end:75});
        osc(630,t+.035,.14,.075,'triangle',state.effects,{end:1020});
        break;
      case 'newsIntro':
        // Restrained broadcast-tone chime, not the tycoon success jingle.
        osc(420,t,.17,.055,'triangle',state.effects,{end:318});
        noise(t,.11,.032,1400);
        osc(220,t+.1,.22,.025,'sine',state.effects,{end:180});
        break;
      case 'newsVoiceCue':
        // Subtle bright accent at each synthesized speech phrase boundary.
        osc(1140,t,.052,.018,'sine',state.effects,{end:970});
        break;
      case 'newsGemRetreat':
        noise(t,.28,.064,800);
        osc(890,t,.48,.052,'sine',state.effects,{end:130});
        osc(440,t+.09,.34,.026,'triangle',state.effects,{end:110});
        break;
      case 'applause':
        // Short original synthesized group applause, with staggered claps.
        for(let i=0;i<32;i++){
          const at=t+i*.057+(Math.random()-.5)*.018;
          const strength=.040+Math.random()*.046;
          noise(at,.026+Math.random()*.025,strength,620+Math.random()*740);
          if(i%3!==0) noise(at+.019,.016,strength*.44,1550);
        }
        break;
      case 'crunch':
        // Fry batter: a punchy initial snap, followed by gritty, uneven crispy crumble.
        noise(t,.11,.676,1100);
        noise(t+.025,.09,.442,3000);
        noise(t+.078,.17,.429,1850);
        for(let i=0;i<11;i++){
          const at=t+.06+i*.023+Math.random()*.016;
          noise(at,.025+Math.random()*.045,.1222+Math.random()*.195,1800+Math.random()*3400);
        }
        osc(125,t,.14,.1742,'triangle',state.effects,{end:78});
        noise(t+.24,.18,.1443,1350);
        break;
      case 'signalCut':
        noise(t,.075,.17,120);
        osc(140,t,.19,.11,'sawtooth',state.effects,{end:36});
        break;
      case 'signalStatic':
        // Brief broad-band television static, broken into irregular RGB stutters.
        for(let i=0;i<8;i++){
          const at=t+i*.088+(Math.random()*.032);
          noise(at,.045+Math.random()*.06,.065+Math.random()*.06,250+Math.random()*1300);
        }
        osc(72,t,.48,.08,'sawtooth',state.effects,{end:45});
        break;
      case 'newsWhoosh':
        // Strong airy digital broadcast sweep with crisp front edge.
        noise(t,.48,.22,450);
        noise(t+.055,.32,.19,1900);
        noise(t+.19,.19,.085,3400);
        osc(290,t,.42,.09,'triangle',state.effects,{end:940});
        noise(t+.29,.095,.14,2100);
        break;
      case 'newsFlash':
        noise(t,.12,.10,300);
        osc(180,t,.35,.085,'triangle',state.effects,{end:95});
        osc(78,t+.08,.55,.06,'sine',state.effects,{end:54});
        break;
      case 'ominous':
        // Dark freezing wave and brittle ice fractures, not upbeat notes.
        noise(t,1.9,.13,240);
        osc(84,t,2.5,.14,'sine',state.effects,{end:49});
        osc(131,t+.15,2.0,.078,'triangle',state.effects,{end:88});
        osc(187,t+.30,1.5,.040,'sine',state.effects,{end:112});
        for(let i=0;i<8;i++)noise(t+.26+i*.20,.09+Math.random()*.1,.018+Math.random()*.025,1900+Math.random()*2200);
        break;
      case 'glint':
        // Cold isolated ice taps inside a lower, restrained frozen atmosphere.
        osc(530+Math.random()*210,t,.28,.035,'sine',state.effects,{end:370});
        osc(1060+Math.random()*220,t+.045,.21,.014,'triangle',state.effects,{end:690});
        noise(t+.02,.075,.024,2200);
        break;
    }
  }
  // Gentle, non-melodic gem-to-gem contact ambience from the start of the
  // emergency broadcast onward, INCLUDING the five-gem selection screen.
  // No music file, drone, scale, chord progression, or rhythmic tune.
  // All voices/effects remain unchanged and the master mute still applies.
  let gemAmbientTimer=null;
  let gemAmbientRunning=false;
  let gemAmbientBus=null;
  function gemAmbientClink(time, intensity=1){
    if(!state.ctx || state.ctx.state!=='running' || state.muted)return;
    const c=state.ctx;
    // Random inharmonic partials evoke a handful of small glass gems touching.
    // Very short attacks and softly decaying, non-pitched, bright-rattly tails.
    const f=520+Math.random()*620;
    const multipliers=[1,2.39+Math.random()*.12,3.71+Math.random()*.2];
    const levels=[.045,.022,.011];
    const decay=.095+Math.random()*.17;
    for(let i=0;i<multipliers.length;i++){
      const o=c.createOscillator(),g=c.createGain();
      o.type=i===0?'sine':'triangle';
      o.frequency.setValueAtTime(f*multipliers[i],time);
      // Stable pitch within each contact (no swooping or melodic glissando).
      g.gain.setValueAtTime(.00001,time);
      g.gain.linearRampToValueAtTime(levels[i]*intensity,time+.0035);
      g.gain.exponentialRampToValueAtTime(.00001,time+decay*(1-i*.17));
      o.connect(g);g.connect(gemAmbientBus);
      o.start(time);o.stop(time+decay+.025);
    }
    // A quiet scratch of faceted surfaces, not a snare drum or loud sparkle.
    const count=Math.max(256,Math.ceil(c.sampleRate*.055));
    const b=c.createBuffer(1,count,c.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<count;i++)d[i]=(Math.random()*2-1)*(1-i/count);
    const source=c.createBufferSource(),hp=c.createBiquadFilter(),g=c.createGain();
    source.buffer=b;hp.type='bandpass';hp.frequency.value=1750+Math.random()*1250;hp.Q.value=.65;
    g.gain.setValueAtTime(.010*intensity,time);
    g.gain.exponentialRampToValueAtTime(.00001,time+.052);
    source.connect(hp);hp.connect(g);g.connect(gemAmbientBus);
    source.start(time);source.stop(time+.055);
  }
  function gemAmbientTick(){
    if(!gemAmbientRunning)return;
    if(state.ctx && state.ctx.state==='running' && !state.muted){
      const now=state.ctx.currentTime+.016;
      const count=Math.random()<.64?2:(Math.random()<.23?3:1);
      const intensity=.48+Math.random()*.25;
      for(let i=0;i<count;i++)gemAmbientClink(now+i*(.045+Math.random()*.075),intensity*(i?.66:1));
    }
    // Irregular gentle contact, with little pockets of silence.
    gemAmbientTimer=setTimeout(gemAmbientTick,150+Math.random()*410);
  }
  function gemAmbienceStart(){
    if(!ready())return;
    const c=state.ctx;
    if(!gemAmbientBus){
      gemAmbientBus=c.createGain();
      gemAmbientBus.gain.value=0;
      gemAmbientBus.connect(state.master);
    }
    const now=c.currentTime;
    gemAmbientBus.gain.cancelScheduledValues(now);
    gemAmbientBus.gain.setValueAtTime(gemAmbientBus.gain.value,now);
    gemAmbientBus.gain.linearRampToValueAtTime(.17,now+.95);
    if(!gemAmbientRunning){ gemAmbientRunning=true; gemAmbientTick(); }
  }
  function gemAmbienceStop(){
    if(!state.ctx)return;
    // Stop scheduling taps now and gently dissolve already sounding ones.
    gemAmbientRunning=false;
    if(gemAmbientTimer!==null){clearTimeout(gemAmbientTimer);gemAmbientTimer=null;}
    if(gemAmbientBus){
      const now=state.ctx.currentTime;
      gemAmbientBus.gain.cancelScheduledValues(now);
      gemAmbientBus.gain.setValueAtTime(gemAmbientBus.gain.value,now);
      gemAmbientBus.gain.linearRampToValueAtTime(0,now+.85);
    }
  }
  // Scene 9 onward: keep the ORIGINAL random gem clinks and layer the new
  // quiet electronic news music underneath. Neither replaces the other.
  const newsBgmUrl='audio/shrimp_news_dark_underlay_no_bells.mp3';
  let newsBgmBufferPromise=null;
  let newsBgmSource=null;
  let newsBgmGain=null;
  let newsBgmWanted=false;
  function loadNewsBgm(){
    if(!newsBgmBufferPromise){
      newsBgmBufferPromise=fetch(newsBgmUrl)
        .then(r=>{if(!r.ok)throw new Error(`News BGM HTTP ${r.status}`);return r.arrayBuffer();})
        .then(ab=>state.ctx.decodeAudioData(ab))
        .catch(err=>{newsBgmBufferPromise=null;throw err;});
    }
    return newsBgmBufferPromise;
  }
  async function newsBgmStart(){
    newsBgmWanted=true;
    if(!ready() || newsBgmSource)return;
    try{
      const buffer=await loadNewsBgm();
      // Ignore delayed download/decode if the news has already ended.
      if(!newsBgmWanted || newsBgmSource)return;
      const c=state.ctx;
      const src=c.createBufferSource(), gain=c.createGain();
      src.buffer=buffer;
      src.loop=true;
      // Subtle boost from the earlier underlay; stays below the announcer.
      gain.gain.setValueAtTime(0,c.currentTime);
      gain.gain.linearRampToValueAtTime(.35,c.currentTime+.85);
      src.connect(gain);gain.connect(state.master);
      newsBgmSource=src;
      newsBgmGain=gain;
      src.start();
    }catch(err){console.warn('News BGM unavailable:',err);}
  }
  function newsBgmStop(){
    newsBgmWanted=false;
    if(!newsBgmSource || !state.ctx)return;
    const src=newsBgmSource,gain=newsBgmGain,c=state.ctx;
    newsBgmSource=null;newsBgmGain=null;
    gain.gain.cancelScheduledValues(c.currentTime);
    gain.gain.setValueAtTime(gain.gain.value,c.currentTime);
    gain.gain.linearRampToValueAtTime(0,c.currentTime+.65);
    try{src.stop(c.currentTime+.68);}catch(e){}
    src.onended=()=>{src.disconnect();gain.disconnect();};
  }
  function newsBedStart(){gemAmbienceStart();void newsBgmStart();}
  function newsBedStop(){gemAmbienceStop();newsBgmStop();}
  function scene8Silence(){
    if(!ready())return;
    state.scene8MusicOff=true;
    state.scene8EffectsOff=true;
    const now=state.ctx.currentTime;
    state.music.gain.cancelScheduledValues(now);
    state.music.gain.setTargetAtTime(.00001,now,.035);
    state.effects.gain.cancelScheduledValues(now);
    state.effects.gain.setTargetAtTime(.00001,now,.035);
  }
  function scene8EnableEffects(){
    if(!state.ctx)return;
    state.scene8EffectsOff=false;
    const now=state.ctx.currentTime;
    state.effects.gain.cancelScheduledValues(now);
    state.effects.gain.setTargetAtTime(.60,now,.015);
  }
  function musicFadeOut(duration=1.8){
    if(!state.ctx)return;
    const now=state.ctx.currentTime;
    state.music.gain.cancelScheduledValues(now);
    state.music.gain.setValueAtTime(Math.max(.0001, state.music.gain.value || .39), now);
    state.music.gain.exponentialRampToValueAtTime(.0001, now + Math.max(.25, duration));
  }
  // Subtle synthetic broadcast voice texture. Korean words remain spoken by
  // the browser voice; this Web Audio accompaniment makes the timbre cuter and
  // more robotic, without interfering with comprehensibility.
  let robotVoiceTimer=null;
  function robotVoiceStart(){
    robotVoiceStop();
    if(!ready() || state.muted)return;
    let step=0;
    robotVoiceTimer=setInterval(()=>{
      if(!state.ctx || state.ctx.state!=='running' || state.muted)return;
      const t=state.ctx.currentTime+.006;
      const f=[1240,1480,1110,1650,1330,1520][step++%6];
      osc(f,t,.048,.008,'sine',state.effects,{end:f*.88});
      osc(f*.5,t,.033,.005,'triangle',state.effects);
    },170);
  }
  function robotVoiceStop(){
    if(robotVoiceTimer){clearInterval(robotVoiceTimer);robotVoiceTimer=null;}
  }
  function babble(duration=1.35){
    if(!state.ctx || state.muted)return;
    duck(duration+.22);
    let ms=0;
    while(ms<duration*1000){
      const at=ms;
      setTimeout(()=>{
        if(!state.ctx||state.muted)return;
        const t=state.ctx.currentTime+.005;
        const f=600+Math.random()*390;
        const len=.048+Math.random()*.072;
        // Short, vowel-like high-pitched electronic syllables, not words.
        osc(f,t,len,.07,'sawtooth',state.effects,{end:f*(.82+Math.random()*.34)});
        osc(f*.50,t,len*.85,.035,'triangle');
      },at);
      ms+=70+Math.random()*85;
    }
  }
  function startFryBed(){
    if (!state.ctx || state.ctx.state!=='running' || state.muted || state.fryBed) return;
    const c=state.ctx;
    // Continuous, gently bubbling oil: band-limited noise with slow volume variation.
    const length=Math.floor(c.sampleRate*1.5), buffer=c.createBuffer(1,length,c.sampleRate);
    const data=buffer.getChannelData(0);
    let low=0;
    for(let i=0;i<length;i++){
      low=low*.68+(Math.random()*2-1)*.32;
      data[i]=low;
    }
    const src=c.createBufferSource();src.buffer=buffer;src.loop=true;
    const hi=c.createBiquadFilter();hi.type='highpass';hi.frequency.value=470;
    const lo=c.createBiquadFilter();lo.type='lowpass';lo.frequency.value=5200;
    const gain=c.createGain();gain.gain.value=.12;
    const lfo=c.createOscillator(),depth=c.createGain();
    lfo.type='sine';lfo.frequency.value=4.4;depth.gain.value=.025;
    lfo.connect(depth);depth.connect(gain.gain);
    src.connect(hi);hi.connect(lo);lo.connect(gain);gain.connect(state.effects);
    src.start();lfo.start();state.fryBed=src;state.fryNodes={gain,lfo};
  }
  function stopFryBed(){
    if(state.fryBed){try{state.fryBed.stop();}catch(e){}state.fryBed.disconnect();state.fryBed=null;}
    if(state.fryNodes){try{state.fryNodes.lfo.stop();}catch(e){}state.fryNodes.lfo.disconnect();state.fryNodes.gain.disconnect();state.fryNodes=null;}
  }
  function scheduleBoilCrackle(){
    if(!state.boilOn || state.muted || !state.ctx || state.ctx.state!=='running') return;
    sound('boil');
    state.boilTimer=setTimeout(scheduleBoilCrackle,75+Math.random()*135);
  }
  function boilStart(){
    if(state.boilOn)return;
    state.boilOn=true;
    if(!state.ctx || state.muted)return;
    startFryBed();
    scheduleBoilCrackle();
  }
  function boilStop(){
    state.boilOn=false;
    if(state.boilTimer){clearTimeout(state.boilTimer);state.boilTimer=null;}
    stopFryBed();
  }
  function updateButton(){
    if(!button)return;
    button.textContent=state.muted?'🔇 소리 켜기':'🔊 소리 끄기';
    button.setAttribute('aria-pressed',String(!state.muted));
  }
  function toggle(){
    if(!state.ctx)ready();
    state.muted=!state.muted;
    if(state.ctx){
      const t=state.ctx.currentTime;
      state.master.gain.setTargetAtTime(state.muted?0:.72,t,.04);
      if(!state.muted){
        syncMusic();
        if(state.boilOn){startFryBed();if(!state.boilTimer)scheduleBoilCrackle();}
      }else{
        if(state.boilTimer){clearTimeout(state.boilTimer);state.boilTimer=null;}
        stopFryBed();
      }
    }
    updateButton();
  }
  button?.addEventListener('click',e=>{e.stopPropagation();toggle();});
  // Try to start as soon as the title screen appears. Most browsers block
  // audible autoplay without prior site permission; then the existing game
  // click resumes audio, without requiring an extra music-start button.
  ready();
  window.addEventListener('pageshow',()=>ready());
  stage?.addEventListener('pointerdown',()=>ready(),{capture:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){ if(state.ctx)state.ctx.suspend().catch(()=>{}); }
    else if(state.ctx&& !state.muted){state.ctx.resume().then(()=>{syncMusic();if(state.boilOn){startFryBed();if(!state.boilTimer)scheduleBoilCrackle();}}).catch(()=>{});}
  });
  updateButton();
  // Pre-recorded news speech is played through the SAME Web Audio context as
  // game SFX. Safari can block HTMLAudioElement.play() after a long, timed
  // scene transition even when the game's AudioContext is already unlocked.
  const voiceBuffers = new Map();
  function loadNewsVoice(url) {
    if (!voiceBuffers.has(url)) {
      const promise = (async () => {
        if (!ready()) throw new Error('Web Audio is unsupported');
        const response = await fetch(url);
        if (!response.ok) throw new Error(`News audio HTTP ${response.status}: ${url}`);
        return state.ctx.decodeAudioData(await response.arrayBuffer());
      })();
      voiceBuffers.set(url, promise);
      // Allow a later retry if download failed, e.g. during intermittent Wi-Fi.
      promise.catch(() => { if (voiceBuffers.get(url) === promise) voiceBuffers.delete(url); });
    }
    return voiceBuffers.get(url);
  }
  function preloadNewsVoices() {
    ['audio/news_intro_robot.mp3', 'audio/news_report_robot.mp3', 'audio/news_microplastic_robot.mp3', 'audio/scene12_news_1.mp3', 'audio/scene12_news_2.mp3', 'audio/scene13_news_1.mp3', 'audio/scene14_news_1.mp3', 'audio/scene15_news_1.mp3', 'audio/scene16_news_1.mp3', 'audio/scene17_news_1.mp3'].forEach(url => {
      loadNewsVoice(url).catch(err => console.warn('News MP3 preload failed', err));
    });
  }
  async function playNewsVoice(url, volume = .55) {
    try {
      const buffer = await loadNewsVoice(url);
      ready();
      if (state.ctx.state !== 'running') await state.ctx.resume();
      if (state.ctx.state !== 'running') throw new Error('AudioContext not running');
      const source = state.ctx.createBufferSource();
      const gain = state.ctx.createGain();
      source.buffer = buffer;
      // Fixed 120% narration tempo; prepared MP3 voice timbre is unchanged.
      const newsVoiceRate = 1.2;
      source.playbackRate.value = newsVoiceRate;
      // Gentle global news-voice trim (all news clips, preserving their relative mix).
      gain.gain.value = Math.min(1, Math.max(0, volume * .94));
      source.connect(gain);
      // Master handles the existing sound mute toggle. Avoid effects bus,
      // which may have been muted during the Scene 8 transition.
      gain.connect(state.master);
      const finished = new Promise(resolve => {
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          resolve();
        };
      });
      source.start();
      return { ok: true, duration: buffer.duration / newsVoiceRate, finished };
    } catch (error) {
      console.warn('News voice playback error:', error);
      const fallbackDuration = url.includes('scene16_news_') ? 29.30 : (url.includes('scene15_news_') ? 25.63 : (url.includes('scene14_news_') ? 24.43 : (url.includes('scene13_news_') ? 21.12 : (url.includes('scene12_news_') ? 16.6 : (url.includes('intro') ? 1.5 : (url.includes('microplastic') ? 15.1 : 7.7))))));
      return { ok: false, duration: fallbackDuration / 1.2, finished: Promise.resolve() };
    }
  }
  // Loading is also attempted at page load. The first actual game interaction
  // unlocks this same context for music, effects, and the news dialogue.
  preloadNewsVoices();
  window.GameAudio={start:ready,play:sound,talk:babble,boilStart,boilStop,duck,musicFadeOut,scene8Silence,scene8EnableEffects,robotVoiceStart,robotVoiceStop,isMuted:()=>state.muted,newsBedStart,newsBedStop,gemAmbienceStart,preloadNewsVoices,playNewsVoice};
})();
