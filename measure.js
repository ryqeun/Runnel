(function(){ if(!/measure/.test(location.search)) return;
var d=document.createElement('pre'); d.id='mz'; d.setAttribute('aria-label','measure');
d.style.cssText='position:fixed;left:0;top:0;z-index:99999;margin:0;font:11px/1.2 monospace;background:rgba(255,255,0,.7);color:#000;pointer-events:none;padding:2px;white-space:pre-wrap;max-width:100vw';
function r(s){var e=document.querySelector(s); if(!e||!e.offsetParent&&e.tagName!=='BODY') return s+':-'; var b=e.getBoundingClientRect(); return s+':'+Math.round(b.top+scrollY)+'-'+Math.round(b.bottom+scrollY)+'('+Math.round(b.width)+')';}
function tick(){ var c=document.querySelector('#board .cell'); var de=document.documentElement;
 d.textContent='VP '+innerWidth+'x'+innerHeight+' cw'+de.clientWidth+' docH '+de.scrollHeight+' cell '+(c?Math.round(c.getBoundingClientRect().width):0)+'\n'+['header','.ctl-top','#board','.ctl-bot','#lvRow','#hint','#nextBox','#pourDock','#trayBox','#chips','#legend','#howLink','#foot','.app'].map(r).join(' ');
 if(!d.parentNode) document.body.appendChild(d);}
setInterval(tick,700);})();
