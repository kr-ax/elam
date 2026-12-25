#pragma once
// Die Webseite liegt in zwei Teilen im Flash, weil eine Antwort nur etwa 2500 Zeichen lang sein darf.
// Rechnen und Zeichnen (Kurve, Regler) erledigt der Browser, der Controller liefert nur Zahlen.

const char SEITE[] = R"(<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>)" NAME R"(</title><style>
body{margin:0;background:#eef1f6;color:#1c2230;font:17px system-ui,sans-serif}
main{max-width:400px;margin:auto;padding:18px}
h1{font-size:26px;margin:6px 0 16px}
#n{float:right;font-size:14px;font-weight:400;margin-top:9px;color:#177a3c}
.off #n{color:#b3261e}
section{background:#fff;border-radius:18px;padding:16px 18px;margin:12px 0;box-shadow:0 1px 3px #0002}
b{float:right}
#t{font-size:46px;font-weight:600;float:none}
svg{display:block;width:100%;height:70px}
input{width:100%;margin:16px 0 4px;accent-color:#1769e0;height:26px}
button{float:right;width:58px;height:34px;border:0;border-radius:17px;background:#c3c9d4;padding:3px;margin-top:-6px}
button:after{content:"";display:block;width:28px;height:28px;border-radius:14px;background:#fff;transition:.2s}
.on{background:#1f9d50}.on:after{margin-left:24px}
</style><main><h1>)" NAME R"(<span id="n"></span></h1>
<section>Temperatur<br><b id="t">–</b> °C<svg viewBox="0 0 300 70" preserveAspectRatio="none"><polyline id="k" fill="none" stroke="#1769e0" stroke-width="3" vector-effect="non-scaling-stroke"/></svg></section>
<section>Licht<b id="lw"></b><input id="l" type="range" aria-label="Licht"></section>
<section>Steckdose<button id="r" aria-label="Steckdose"></button></section>
<section>Klappe<b id="sw"></b><input id="s" type="range" max="180" aria-label="Klappe"></section>
</main><script src="/js"></script>)";

const char SKRIPT[] = R"(let $=i=>document.getElementById(i),neu={},verlauf=[],laeuft=0
async function hole(){                       // immer nur eine Anfrage gleichzeitig
  if(laeuft)return
  laeuft=1
  let k=Object.keys(neu)[0],pfad=k?'/'+k+'?'+neu[k]:'/werte'
  delete neu[k]
  try{
    let a=await fetch(pfad,{signal:AbortSignal.timeout(4000)})
    zeige((await a.text()).split(';'))
    document.body.className='';$('n').textContent='● verbunden'
  }catch(e){document.body.className='off';$('n').textContent='● getrennt'}
  laeuft=0
  if(Object.keys(neu).length)hole()
}
function zeige([t,l,r,s]){
  if(s==null)return
  $('t').textContent=t.replace('.',',')
  verlauf.push(+t);if(verlauf.length>61)verlauf.shift()
  let min=Math.min(...verlauf)-1,max=Math.max(...verlauf)+1
  $('k').setAttribute('points',verlauf.map((w,i)=>i*5+','+(70-(w-min)/(max-min)*70)).join(' '))
  if(!('l' in neu)&&!$('l').matches(':active'))$('l').value=l
  if(!('s' in neu)&&!$('s').matches(':active'))$('s').value=s
  if(!('r' in neu))$('r').className=r==1?'on':''
  text()
}
function text(){$('lw').textContent=$('l').value+' %';$('sw').textContent=$('s').value+'°'}
for(let i of ['l','s'])$(i).oninput=()=>{neu[i]=$(i).value;text();hole()}
$('r').onclick=()=>{let an=!$('r').className;$('r').className=an?'on':'';neu.r=+an;hole()}
hole();setInterval(hole,1000)
)";
