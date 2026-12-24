/* test-only probe: never merge */
(function(){
  var d=document.createElement('div');d.id='probe';d.setAttribute('role','note');
  d.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
  function r(s){var e=document.querySelector(s);if(!e)return s+':none';var b=e.getBoundingClientRect();if(!b.width&&!b.height)return s+':0';return s+':'+Math.round(b.left)+','+Math.round(b.top)+','+Math.round(b.width)+'x'+Math.round(b.height);}
  function cs(s,props){var e=[].slice.call(document.querySelectorAll(s)).filter(function(x){return x.offsetParent||x.getClientRects().length})[0];if(!e)return s+':none';var c=getComputedStyle(e);return s+'{'+props.map(function(p){return p+'='+c.getPropertyValue(p)}).join('; ')+'}';}
  function up(){var se=document.scrollingElement;
    var t=['PROBE vw='+innerWidth+' vh='+innerHeight+' sh='+se.scrollHeight,r('#board'),r('.ctl-bot'),r('#lvRow'),r('#chips'),r('#hint'),r('#nextBox'),r('#pourDock'),r('#trayBox'),r('#keyRow'),r('#legend'),r('#howLink')];
    var q=new URLSearchParams(location.search).get('probe');if(q){q.split('|').forEach(function(x){var p=x.split('@');t.push(cs(p[0],(p[1]||'border,box-shadow,background-color,width,height').split(',')));});}
    d.textContent=t.join(' ; ');}
  document.addEventListener('DOMContentLoaded',function(){document.body.appendChild(d);setInterval(up,400);});
})();
