/* Controls are outside the capture; postMessage also supports opaque file:// frames. */
(() => {
  'use strict';
  const frame = document.getElementById('film-frame');
  const viewport = document.getElementById('film-viewport');
  const play = document.getElementById('play-toggle');
  const replay = document.getElementById('replay');
  const scrub = document.getElementById('scrub');
  const clock = document.getElementById('clock');
  const status = document.getElementById('player-status');
  const chapters = [['The room',0],['Parallel work',12],['First handoff',30],['The correction',48],['Explicit update',70],['Human control',96],['Review & checks',120],['Shared result',140]];
  let observation = {time:0,paused:true,ended:false};
  const format = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2,'0')}`;
  const send = (command,extra={}) => frame.contentWindow?.postMessage({channel:'incident-lens-player',command,...extra},'*');
  const scale = () => { frame.style.transform = `scale(${viewport.clientWidth / 1920})`; };
  new ResizeObserver(scale).observe(viewport); scale();
  for (const [index,[name,time]] of chapters.entries()) {
    const button = document.createElement('button');
    button.innerHTML = `<span>${String(index+1).padStart(2,'0')} / ${format(time)}</span>${name}`;
    button.disabled=true;button.dataset.start=String(time);button.setAttribute('aria-label',`Chapter ${index+1}: ${name}, ${format(time)}`);
    button.addEventListener('click',()=>send('seek',{time}));document.getElementById('chapters').append(button);
  }
  play.addEventListener('click',()=>send(observation.ended?'replay':observation.paused?'play':'pause'));
  replay.addEventListener('click',()=>send('replay'));
  scrub.addEventListener('input',()=>send('seek',{time:Number(scrub.value)}));
  window.addEventListener('message',event=>{
    if(event.source!==frame.contentWindow || event.data?.channel!=='incident-lens-state' || event.data.id!=='incident-lens' || !Number.isFinite(event.data.time))return;
    observation=event.data;play.disabled=false;replay.disabled=false;scrub.disabled=false;
    const playing=!observation.paused&&!observation.ended;
    play.textContent=playing?'Ⅱ Pause':observation.ended?'↺ Play again':'▶ Play';
    play.setAttribute('aria-label',playing?'Pause film':observation.ended?'Replay film':'Play film');
    play.setAttribute('aria-pressed',String(playing));
    scrub.value=String(observation.time);clock.value=`${format(observation.time)} / 2:30`;
    const chapter=chapters.findLastIndex(([,t])=>observation.time>=t);
    document.querySelectorAll('#chapters button').forEach((b,i)=>{b.disabled=false;b.setAttribute('aria-current',String(i===chapter));});
    const currentStatus=`${playing?'Playing':observation.ended?'Finished':'Paused'} · ${chapters[Math.max(0,chapter)][0]} · scripted concept`;
    if(status.textContent!==currentStatus)status.textContent=currentStatus;
  });
  /* Read the actual timeline rather than keeping a second playback clock. */
  let pollFrame=0;
  const poll=()=>{if(pollFrame++%8===0)send('state');requestAnimationFrame(poll);};
  frame.addEventListener('load',()=>send('state'));requestAnimationFrame(poll);
})();
