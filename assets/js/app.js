/* COMPOSITE — application locale, modulaire et sans dépendance. */
(() => {
  'use strict';

  const DATA = window.COMPOSITE_DATA || {sources:[], indicators:[], rights:[], graph:{nodes:[],edges:[]}};
  const KEY = 'composite-state-v1';
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const safe = (name, fn) => { try { fn(); } catch (error) { console.error(`[COMPOSITE:${name}]`, error); } };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const euro = (n, decimals=2) => `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('fr-BE',{minimumFractionDigits:decimals,maximumFractionDigits:decimals})} €`;
  const todayISO = () => new Date().toISOString().slice(0,10);
  const fmtDate = value => value ? new Intl.DateTimeFormat('fr-BE',{dateStyle:'long'}).format(new Date(`${value}T12:00:00`)) : '—';

  const defaults = {version:1,events:[],decisionDate:'',lastRadar:null,lastSim:null,theme:'dark',contrast:false};
  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!parsed || parsed.version !== 1) return {...defaults};
      return {...defaults,...parsed,events:Array.isArray(parsed.events) ? parsed.events.slice(0,300) : []};
    } catch (_) { return {...defaults}; }
  }
  let state = loadState();
  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (_) { toast('Stockage local indisponible. Exportez vos données manuellement.'); return false; }
  }
  function toast(message) {
    const el = $('#toast'); if (!el) return;
    el.textContent = message; el.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(()=>el.classList.remove('show'),2600);
  }
  function download(name, content, type='text/plain') {
    const blob = new Blob([content],{type:`${type};charset=utf-8`});
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href=url; a.download=name; document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Texte copié.'); }
    catch (_) { const ta=document.createElement('textarea'); ta.value=text; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Texte copié.'); }
  }

  safe('preferences', () => {
    const root=document.documentElement;
    root.dataset.theme=state.theme;
    if(state.contrast) root.dataset.contrast='high';
    $('#themeToggle').addEventListener('click',()=>{state.theme=root.dataset.theme==='dark'?'light':'dark';root.dataset.theme=state.theme;saveState();window.dispatchEvent(new Event('resize'));});
    $('#contrastToggle').addEventListener('click',()=>{state.contrast=!state.contrast;root.toggleAttribute('data-contrast',state.contrast);if(state.contrast)root.dataset.contrast='high';else delete root.dataset.contrast;saveState();window.dispatchEvent(new Event('resize'));});
    const menu=$('#mainNav'),toggle=$('#menuToggle');
    toggle.addEventListener('click',()=>{const open=menu.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));});
    $$('#mainNav a').forEach(a=>a.addEventListener('click',()=>{menu.classList.remove('open');toggle.setAttribute('aria-expanded','false');}));
    if('IntersectionObserver' in window){
      const links=new Map($$('#mainNav a').map(a=>[a.getAttribute('href').slice(1),a]));
      const io=new IntersectionObserver(entries=>entries.filter(e=>e.isIntersecting).forEach(e=>{links.forEach(a=>a.removeAttribute('aria-current'));links.get(e.target.id)?.setAttribute('aria-current','true');}),{rootMargin:'-25% 0px -65%'});
      links.forEach((_,id)=>{const el=document.getElementById(id);if(el)io.observe(el);});
    }
  });

  const RADAR_LABELS = ['Non-connaissance','Non-demande','Non-réception','Non-proposition','Exclusion du droit'];
  const radarQuestions = [
    {text:'Je ne savais pas quel droit ou quelle aide pouvait correspondre à ma situation.',cats:[0]},
    {text:'J’ai renoncé ou retardé une demande par honte, fatigue, peur du contrôle ou découragement.',cats:[1]},
    {text:'Une demande introduite n’a pas reçu d’accusé, de décision claire ou de réponse dans un délai compréhensible.',cats:[2]},
    {text:'Un professionnel connaissait ma situation mais ne m’a pas signalé un droit potentiellement pertinent.',cats:[3]},
    {text:'Un critère de statut, d’adresse, de séjour, de composition de ménage ou de donnée manquante m’a exclu.',cats:[4]},
    {text:'Le formulaire, le numérique, la langue ou l’accessibilité ont rendu la démarche impraticable.',cats:[2,4]},
    {text:'J’ai été renvoyé d’un service à l’autre sans transmission claire de ma demande.',cats:[2,3]},
    {text:'On m’a demandé plusieurs fois les mêmes pièces ou des preuves que je ne pouvais raisonnablement pas fournir.',cats:[2]},
    {text:'Je ne connais pas les délais ni la manière de contester une décision ou une absence de réponse.',cats:[0,4]},
    {text:'Les conséquences financières d’un changement de statut ne m’ont pas été expliquées avant la décision.',cats:[0,3]}
  ];
  let radarResult = null;
  function radarCompute() {
    const raw=RADAR_LABELS.map(()=>0),max=RADAR_LABELS.map(()=>0); let answered=0;
    radarQuestions.forEach((q,i)=>{const checked=$(`input[name="rq${i}"]:checked`);q.cats.forEach(c=>max[c]+=2);if(checked){answered++;q.cats.forEach(c=>raw[c]+=Number(checked.value));}});
    const pct=raw.map((v,i)=>max[i]?Math.round(v/max[i]*100):0); const top=Math.max(...pct); const dominant=pct.indexOf(top);
    radarResult={answered,raw,pct,dominant,top,date:todayISO()};
    radarRender();
  }
  function radarRender() {
    const r=radarResult||{answered:0,pct:[0,0,0,0,0],dominant:0,top:0};
    const scores=$('#radarScores');scores.replaceChildren();
    RADAR_LABELS.forEach((label,i)=>{const row=document.createElement('div');row.className='score';const a=document.createElement('span');a.textContent=label;const b=document.createElement('b');b.textContent=`${r.pct[i]} %`;const bar=document.createElement('span');bar.className='score__bar';const fill=document.createElement('i');fill.style.width=`${r.pct[i]}%`;bar.append(fill);row.append(a,b,bar);scores.append(row);});
    const title=$('#radarDominant'),advice=$('#radarAdvice');
    if(!r.answered){title.textContent='Répondez aux questions';advice.textContent='Le profil apparaîtra ici sans quitter votre appareil.';}
    else {
      title.textContent=r.top ? `Signal dominant : ${RADAR_LABELS[r.dominant].toLowerCase()}` : 'Aucun signal fort dans ces réponses';
      const tips=[
        'Première preuve utile : noter ce que vous ignoriez, quand vous l’avez découvert et quel organisme détenait déjà l’information.',
        'Première preuve utile : décrire le motif du renoncement sans vous culpabiliser ; la complexité et la stigmatisation font partie du problème.',
        'Première preuve utile : rassembler dates, accusés, décisions, relances et pièces déjà transmises.',
        'Première preuve utile : demander par écrit quel devoir d’information, de conseil ou de réorientation a été appliqué.',
        'Première preuve utile : demander la base légale exacte du critère qui ferme le droit et les voies de recours.'
      ]; advice.textContent=tips[r.dominant];
    }
    drawRadar($('#radarCanvas'),r.pct);
  }
  function drawRadar(canvas,values) {
    if(!canvas) return; const rect=canvas.getBoundingClientRect();const size=Math.max(280,Math.min(rect.width||420,420));const dpr=Math.min(devicePixelRatio||1,2);canvas.width=size*dpr;canvas.height=size*dpr;const c=canvas.getContext('2d');c.scale(dpr,dpr);c.clearRect(0,0,size,size);
    const cs=getComputedStyle(document.documentElement),line=cs.getPropertyValue('--line').trim()||'#444',mint=cs.getPropertyValue('--mint').trim()||'#9ff5c8',lilac=cs.getPropertyValue('--lilac').trim()||'#cbb7ff',muted=cs.getPropertyValue('--muted').trim()||'#aaa'; const cx=size/2,cy=size/2,r=size*.31;
    const point=(i,ratio=1)=>{const a=-Math.PI/2+i*Math.PI*2/5;return[cx+Math.cos(a)*r*ratio,cy+Math.sin(a)*r*ratio];};
    c.lineWidth=1;c.strokeStyle=line;for(let ring=1;ring<=4;ring++){c.beginPath();for(let i=0;i<5;i++){const p=point(i,ring/4);i?c.lineTo(...p):c.moveTo(...p);}c.closePath();c.stroke();}
    for(let i=0;i<5;i++){c.beginPath();c.moveTo(cx,cy);c.lineTo(...point(i));c.stroke();}
    const grad=c.createLinearGradient(0,0,size,size);grad.addColorStop(0,mint);grad.addColorStop(1,lilac);c.beginPath();values.forEach((v,i)=>{const p=point(i,v/100);i?c.lineTo(...p):c.moveTo(...p);});c.closePath();c.fillStyle=`${lilac}33`;c.fill();c.strokeStyle=mint;c.lineWidth=2;c.stroke();
    c.fillStyle=muted;c.font=`600 ${Math.max(10,size*.028)}px system-ui`;c.textAlign='center';c.textBaseline='middle';RADAR_LABELS.forEach((label,i)=>{const p=point(i,1.24);const parts=label.replace('Non-','Non-\n').split('\n');parts.forEach((t,j)=>c.fillText(t,p[0],p[1]+(j-(parts.length-1)/2)*13));});
  }
  safe('radar',()=>{
    const host=$('#radarQuestions');radarQuestions.forEach((q,i)=>{const box=document.createElement('div');box.className='question';const p=document.createElement('p');p.textContent=`${String(i+1).padStart(2,'0')} · ${q.text}`;const choices=document.createElement('div');choices.className='choices';[['Non',0],['Un peu / incertain',1],['Oui',2]].forEach(([label,value])=>{const lab=document.createElement('label');lab.className='choice';const input=document.createElement('input');input.type='radio';input.name=`rq${i}`;input.value=value;const span=document.createElement('span');span.textContent=label;lab.append(input,span);choices.append(lab);});box.append(p,choices);host.append(box);});
    $('#radarForm').addEventListener('change',radarCompute);$('#radarReset').addEventListener('click',()=>{$('#radarForm').reset();radarResult=null;radarRender();});
    $('#radarSave').addEventListener('click',()=>{if(!radarResult?.answered){toast('Répondez au moins à une question.');return;}state.lastRadar=radarResult;state.events.push({id:uid(),date:todayISO(),org:'COMPOSITE',type:'Diagnostic de non-recours',note:`Signal dominant : ${RADAR_LABELS[radarResult.dominant]}. Scores : ${RADAR_LABELS.map((l,i)=>`${l} ${radarResult.pct[i]} %`).join(' · ')}`});saveState();renderEvents();toast('Diagnostic ajouté au dossier.');});
    window.addEventListener('resize',()=>drawRadar($('#radarCanvas'),radarResult?.pct||[0,0,0,0,0]));radarRender();
  });

  const P={RIS:{cohabitant:893.65,isole:1340.47,famille:1811.57},RMMMG_BRUT:2189.81,RMMMG_NET:2070,MARGINAL_NET:.17,ART35:315.67,PLAFOND_BIM:28054.93,PLUS_BIM:5193.74,MOIS:13.92,MAF_SOCIAL:548.55,MAF_T4:1219,ENERGIE:500/12,EAU:649/12,TAXE:152.65/12,ACTIVITE:1250/12,VOITURE:273,LOYER:190.46,TRANSPORT:{bruxelles:41,wallonie:30,flandre:25},CRECHE:150,JOBBONUS:700/12,JOBBONUS_MAX:2115,SOINS:{faible:1.75,moyenne:3.75,elevee:7.5}};
  let simResult=null;
  const simVal=id=>Number($(`#${id}`)?.value||0);const simChecked=id=>Boolean($(`#${id}`)?.checked);
  function netFromGross(brut){if(brut<=0)return 0;if(brut<=P.RMMMG_BRUT)return brut*(P.RMMMG_NET/P.RMMMG_BRUT);return P.RMMMG_NET+(brut-P.RMMMG_BRUT)*P.MARGINAL_NET;}
  function simCategory(m){return m==='isole'?'isole':m==='cohabitant'?'cohabitant':'famille';}
  function simCompute(){
    const household=$('#simHousehold').value,region=$('#simRegion').value,children=['isole','cohabitant'].includes(household)?0:Math.max(0,simVal('simChildren')),rate=simVal('simRate')||1,gross=simVal('simGross')*rate,net=simVal('simNet'),allocation=simVal('simAllowance'),grossAnnual=gross*P.MOIS,netSmooth=net*P.MOIS/12;
    const ris=Math.max(0,P.RIS[simCategory(household)]-Math.max(0,netSmooth-P.ART35)),anchored=ris>.5,threshold=P.PLAFOND_BIM+P.PLUS_BIM*children,over=grossAnnual>threshold,people=1+children+(household==='couple'||household==='cohabitant'?1:0),lines=[];let losses=0;
    const loss=(label,value,cond=true)=>{if(cond&&value>0){losses+=value;lines.push({label,value:-value});}};
    const losesBim=simChecked('lossBim')&&over&&!anchored,losesDerived=!anchored;
    loss('Soins au tarif ordinaire',P.SOINS[$('#simCare').value]*people,losesBim);loss('Tarif social énergie',P.ENERGIE,simChecked('lossEnergy')&&losesDerived);loss('Fonds social de l’eau',P.EAU,simChecked('lossWater')&&losesDerived&&region==='wallonie');loss('Transport au tarif plein',P.TRANSPORT[region],simChecked('lossTransport')&&losesDerived);loss('Exonération communale',P.TAXE,simChecked('lossTax')&&losesDerived);loss('Allocation loyer',P.LOYER,simChecked('lossRent')&&losesDerived&&region==='bruxelles');loss('Surcoût de garde',P.CRECHE*children,simChecked('lossCare')&&losesDerived&&children>0);loss('Frais d’activité',P.ACTIVITE*rate);loss('Voiture nécessaire',P.VOITURE,simChecked('lossCar'));
    const bonus=region==='flandre'&&simVal('simGross')<=P.JOBBONUS_MAX?P.JOBBONUS:0,revenueAfter=net+ris+bonus,direct=revenueAfter-allocation,balance=direct-losses,absorption=direct>0?losses/direct*100:null;
    return {household,region,children,rate,gross,net,allocation,grossAnnual,threshold,over,ris,anchored,losesBim,losses,lines,bonus,revenueAfter,direct,balance,absorption,mafRisk:losesBim?P.MAF_T4-P.MAF_SOCIAL:0,date:todayISO()};
  }
  function simRender(){
    simResult=simCompute();const r=simResult,v=$('#simVerdict');v.className=`verdict ${r.balance>=0?'verdict--gain':'verdict--loss'}`;$('#simValue').textContent=`${r.balance>=0?'+':''}${euro(r.balance)}`;$('#simSub').textContent=r.balance>=0?`Gain annuel estimé : ${euro(r.balance*12,0)}.`:`Perte annuelle estimée : ${euro(Math.abs(r.balance)*12,0)}.`;
    const gain=Math.max(0,r.direct),absorbed=Math.min(r.losses,gain),left=Math.max(0,gain-r.losses),meter=$('#simMeter');meter.replaceChildren();const a=document.createElement('span'),b=document.createElement('span');a.style.width=`${gain?absorbed/gain*100:0}%`;a.style.background='var(--danger)';b.style.width=`${gain?left/gain*100:0}%`;b.style.background='var(--good)';meter.append(a,b);$('#simLegend').textContent=gain?`${euro(absorbed)} absorbés · ${euro(left)} conservés${r.absorption?` · taux d’absorption ${Math.round(r.absorption)} %`:''}`:'Aucun gain salarial direct à répartir.';
    const body=$('#simLedger');body.replaceChildren();const rows=[['Revenu actuel',r.allocation],['Revenu après reprise',r.revenueAfter],['Écart direct',r.direct],...r.lines.map(x=>[x.label,x.value]),['Solde mensuel réel',r.balance]];rows.forEach(([label,value])=>{const tr=document.createElement('tr'),td1=document.createElement('td'),td2=document.createElement('td');td1.textContent=label;td2.textContent=`${value>0&&label!=='Revenu actuel'&&label!=='Revenu après reprise'?'+':''}${euro(value)}`;tr.append(td1,td2);body.append(tr);});
    const notes=$('#simNotes');notes.replaceChildren();const addNote=(text,kind='')=>{const p=document.createElement('p');p.className=`notice ${kind}`.trim();p.textContent=text;notes.append(p);};
    if(r.anchored)addNote(`Un RIS résiduel estimé à ${euro(r.ris)} maintient un ancrage CPAS dans ce modèle. Faites confirmer l’application de l’article 35.`,'notice--mint');else if(r.over)addNote(`Plafond BIM présumé franchi : revenu brut annuel ${euro(r.grossAnnual,0)} pour un plafond modélisé de ${euro(r.threshold,0)}.`,'notice--danger');else addNote(`Plafond BIM non franchi dans ce modèle, mais l’automaticité peut cesser : marge annuelle ${euro(r.threshold-r.grossAnnual,0)}.`);
    if(r.mafRisk)addNote(`Risque MAF supplémentaire non intégré au budget mensuel : jusqu’à ${euro(r.mafRisk)} par an selon ce scénario.`);
  }
  safe('simulator',()=>{
    const form=$('#simForm'),net=$('#simNet');
    function autoNet(){if(net.dataset.manual!=='true'){net.value=netFromGross(simVal('simGross')*simVal('simRate')).toFixed(2);}}
    $('#simGross').addEventListener('input',()=>{autoNet();simRender();});$('#simRate').addEventListener('change',()=>{autoNet();simRender();});net.addEventListener('input',()=>{net.dataset.manual='true';simRender();});
    $('#simHousehold').addEventListener('change',()=>{const m=$('#simHousehold').value;$('#simChildren').disabled=['isole','cohabitant'].includes(m);$('#simAllowance').value=P.RIS[simCategory(m)].toFixed(2);simRender();});
    form.addEventListener('input',e=>{if(!['simGross','simRate','simNet','simHousehold'].includes(e.target.id))simRender();});form.addEventListener('change',simRender);
    $('#simSave').addEventListener('click',()=>{state.lastSim=simResult;state.events.push({id:uid(),date:todayISO(),org:'COMPOSITE',type:'Simulation de reste à vivre',note:`Solde mensuel estimé : ${simResult.balance>=0?'+':''}${euro(simResult.balance)}. Revenu direct après reprise : ${euro(simResult.revenueAfter)} ; pertes et frais modélisés : ${euro(simResult.losses)}. Résultat indicatif, paramètres 2026.`});saveState();renderEvents();toast('Simulation ajoutée au dossier.');});
    simRender();
  });

  function addMonthsClamped(value,months){const d=new Date(`${value}T12:00:00`),day=d.getDate(),targetMonth=d.getMonth()+months,year=d.getFullYear()+Math.floor(targetMonth/12),month=((targetMonth%12)+12)%12,last=new Date(year,month+1,0).getDate();return new Date(year,month,Math.min(day,last),12);}
  function renderDeadline(){const box=$('#deadlineBox'),text=$('#deadlineText');if(!state.decisionDate){text.textContent='Aucune date renseignée';box.classList.remove('danger');return;}const deadline=addMonthsClamped(state.decisionDate,3),now=new Date();now.setHours(12,0,0,0);const days=Math.ceil((deadline-now)/86400000);text.textContent=`Repère de 3 mois : ${new Intl.DateTimeFormat('fr-BE',{dateStyle:'long'}).format(deadline)} · ${days>=0?`${days} jour${days>1?'s':''} restant${days>1?'s':''}`:`dépassé d’environ ${Math.abs(days)} jours`}`;box.classList.toggle('danger',days<=14);}
  function renderEvents(){
    const host=$('#eventList'),count=$('#caseCount');count.textContent=`${state.events.length} étape${state.events.length>1?'s':''}`;host.replaceChildren();
    if(!state.events.length){const p=document.createElement('p');p.className='empty';p.textContent='Le journal est vide. Les résultats du radar et du simulateur peuvent aussi y être ajoutés.';host.append(p);return;}
    [...state.events].sort((a,b)=>String(b.date).localeCompare(String(a.date))).forEach(event=>{const article=document.createElement('article');article.className='event';const time=document.createElement('time');time.dateTime=event.date;time.textContent=fmtDate(event.date);const h=document.createElement('h4');h.textContent=`${event.type} · ${event.org}`;const p=document.createElement('p');p.textContent=event.note||'Aucune note.';const del=document.createElement('button');del.type='button';del.textContent='×';del.setAttribute('aria-label',`Supprimer l’étape du ${fmtDate(event.date)}`);del.addEventListener('click',()=>{if(confirm('Supprimer cette étape du journal local ?')){state.events=state.events.filter(e=>e.id!==event.id);saveState();renderEvents();}});article.append(time,h,p,del);host.append(article);});
  }
  function caseMarkdown(){return `# Dossier COMPOSITE — chronologie locale\n\nExport : ${fmtDate(todayISO())}\n\n> Document de travail personnel. Vérifier les délais et conserver les pièces originales.\n\n${state.events.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(e=>`## ${fmtDate(e.date)} — ${e.type}\n\n**Organisme :** ${e.org}\n\n${e.note||'Aucune note.'}`).join('\n\n')}\n`;}
  safe('case-file',()=>{
    $('#eventDate').value=todayISO();$('#decisionDate').value=state.decisionDate;
    $('#caseForm').addEventListener('submit',e=>{e.preventDefault();state.events.push({id:uid(),date:$('#eventDate').value||todayISO(),org:$('#eventOrg').value.trim(),type:$('#eventType').value,note:$('#eventNote').value.trim()});saveState();e.target.reset();$('#eventDate').value=todayISO();renderEvents();toast('Étape enregistrée localement.');});
    $('#decisionDate').addEventListener('change',e=>{state.decisionDate=e.target.value;saveState();renderDeadline();});
    $('#caseMarkdown').addEventListener('click',()=>download(`dossier-composite-${todayISO()}.md`,caseMarkdown(),'text/markdown'));$('#casePrint').addEventListener('click',()=>window.print());
    $('#caseClear').addEventListener('click',()=>{if(confirm('Effacer définitivement toutes les étapes du journal sur cet appareil ?')){state.events=[];saveState();renderEvents();toast('Journal effacé.');}});
    renderEvents();renderDeadline();
  });

  function renderRights(){const q=$('#rightsSearch').value.trim().toLowerCase(),level=$('#rightsLevel').value,host=$('#rightsGrid');host.replaceChildren();const list=DATA.rights.filter(r=>(level==='all'||String(r.level)===level)&&`${r.name} ${r.short} ${r.summary} ${r.action} ${r.frictions.join(' ')}`.toLowerCase().includes(q));list.forEach(r=>{const art=document.createElement('article');art.className='right-card';const lev=document.createElement('div');lev.className='right-card__level';lev.textContent=`N${r.level}`;const body=document.createElement('div'),h=document.createElement('h3');h.textContent=r.name;const p=document.createElement('p');p.textContent=r.summary;const act=document.createElement('p');act.className='right-card__action';act.textContent=`Prochaine étape : ${r.action}`;const tags=document.createElement('div');tags.className='tags';r.frictions.forEach(t=>{const s=document.createElement('span');s.className='tag';s.textContent=t;tags.append(s);});const a=document.createElement('a');a.href=r.gateway;a.target='_blank';a.rel='noopener';a.textContent='Vérifier sur la porte officielle →';body.append(h,p,act,tags,a);art.append(lev,body);host.append(art);});if(!list.length){const p=document.createElement('p');p.className='empty';p.textContent='Aucun droit ne correspond à ce filtre.';host.append(p);}}
  safe('rights',()=>{$('#rightsSearch').addEventListener('input',renderRights);$('#rightsLevel').addEventListener('change',renderRights);renderRights();});

  const graphColors={public:'#ffc76a',friction:'#ff7f91',droit:'#9ff5c8',institution:'#cbb7ff','mécanisme':'#72b7ff',action:'#ffffff'};
  let graphSelected=0;
  function graphDescription(node){const connected=DATA.graph.edges.filter(e=>e.from===node.id||e.to===node.id).map(e=>DATA.graph.nodes.find(n=>n.id===(e.from===node.id?e.to:e.from))?.label).filter(Boolean);return {connected};}
  function inspectGraph(index){graphSelected=(index+DATA.graph.nodes.length)%DATA.graph.nodes.length;const n=DATA.graph.nodes[graphSelected],info=graphDescription(n),host=$('#graphInspector');host.replaceChildren();const stats=document.createElement('div');stats.className='graph-stats';stats.innerHTML=`<div><b>${DATA.graph.nodes.length}</b><span>nœuds</span></div><div><b>${DATA.graph.edges.length}</b><span>relations</span></div>`;const h=document.createElement('h3');h.textContent=n.label;const p=document.createElement('p');p.textContent=`Type : ${n.group}. ${info.connected.length} connexion${info.connected.length>1?'s':''} dans ce modèle.`;const ul=document.createElement('ul');info.connected.forEach(label=>{const li=document.createElement('li');li.textContent=label;ul.append(li);});host.append(stats,h,p,ul);drawGraph();}
  function graphPositions(w,h){const groups=['public','friction','droit','institution','mécanisme','action'],cols={};groups.forEach((g,gi)=>{const arr=DATA.graph.nodes.filter(n=>n.group===g);arr.forEach((n,i)=>{cols[n.id]={x:w*(.08+gi*.168),y:h*((i+1)/(arr.length+1))};});});return cols;}
  function drawGraph(){const canvas=$('#graphCanvas');if(!canvas)return;const rect=canvas.getBoundingClientRect(),w=Math.max(320,rect.width),h=Math.max(460,rect.height),dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;const c=canvas.getContext('2d');c.scale(dpr,dpr);c.clearRect(0,0,w,h);const pos=graphPositions(w,h);canvas._positions=pos;const line=getComputedStyle(document.documentElement).getPropertyValue('--line').trim()||'rgba(255,255,255,.15)',ink=getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()||'#fff';c.strokeStyle=line;c.lineWidth=1;DATA.graph.edges.forEach(e=>{const a=pos[e.from],b=pos[e.to];c.beginPath();c.moveTo(a.x,a.y);const mid=(a.x+b.x)/2;c.bezierCurveTo(mid,a.y,mid,b.y,b.x,b.y);c.stroke();});DATA.graph.nodes.forEach((n,i)=>{const p=pos[n.id],sel=i===graphSelected;c.beginPath();c.arc(p.x,p.y,sel?9:6,0,Math.PI*2);c.fillStyle=graphColors[n.group]||'#fff';c.fill();if(sel){c.strokeStyle=ink;c.lineWidth=2;c.stroke();}c.fillStyle=ink;c.font=`${sel?'700':'600'} ${w<620?9:11}px system-ui`;c.textAlign=i<21?'left':'right';c.textBaseline='middle';c.fillText(n.label,p.x+(i<21?12:-12),p.y);});}
  safe('graph',()=>{const canvas=$('#graphCanvas');canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,pos=canvas._positions||{};let best={i:0,d:Infinity};DATA.graph.nodes.forEach((n,i)=>{const p=pos[n.id];if(!p)return;const d=Math.hypot(p.x-x,p.y-y);if(d<best.d)best={i,d};});if(best.d<32)inspectGraph(best.i);});canvas.addEventListener('keydown',e=>{if(['ArrowRight','ArrowDown'].includes(e.key)){e.preventDefault();inspectGraph(graphSelected+1);}if(['ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();inspectGraph(graphSelected-1);}});window.addEventListener('resize',drawGraph);inspectGraph(0);});

  function renderIndicators(){const host=$('#indicatorGrid');DATA.indicators.forEach(x=>{const art=document.createElement('article');art.className='indicator';const head=document.createElement('div');head.className='indicator__head';const h=document.createElement('h3');h.textContent=x.label;const value=document.createElement('span');value.className='indicator__value';value.textContent=x.value;head.append(h,value);const scope=document.createElement('p');scope.className='indicator__scope';scope.textContent=`${x.scope} · ${x.period} · confiance : ${x.confidence}`;const bar=document.createElement('div');bar.className='rangebar';const span=document.createElement('span');span.style.left=`${Math.max(0,x.min/x.scale*100)}%`;span.style.width=`${Math.max(.8,(x.max-x.min||1)/x.scale*100)}%`;bar.append(span);const details=document.createElement('details'),sum=document.createElement('summary');sum.textContent=`Périmètre et limite · ${x.source}`;const p=document.createElement('p');p.textContent=x.limit;details.append(sum,p);art.append(head,scope,bar,details);host.append(art);});}
  safe('indicators',renderIndicators);

  const letterAngles={
    information:{subject:'Demande d’information, de conseil et de réorientation concernant mes droits sociaux',body:'Je vous demande de m’indiquer clairement les droits potentiellement concernés par ma situation, le service compétent et les démarches encore nécessaires. La Charte de l’assuré social organise notamment des obligations d’information, de conseil et de transmission entre institutions ; je souhaite savoir comment elles ont été appliquées dans mon parcours.'},
    access:{subject:'Demande d’un accès humain et accessible à mes droits sociaux',body:'La démarche numérique ou à distance ne me permet pas d’exercer effectivement mes droits. Je sollicite une alternative humaine, accessible et traçable, ainsi qu’un rendez-vous ou un point de contact capable d’examiner l’ensemble de la situation.'},
    automation:{subject:'Interpellation sur la détection proactive et l’automatisation des droits',body:'Les études belges montrent que le recours augmente fortement lorsque l’administration détecte l’éligibilité ou ouvre le droit automatiquement. Je vous demande quelles mesures concrètes sont prises pour identifier les ayants droit, les informer et éviter qu’une donnée manquante ne devienne une exclusion silencieuse.'},
    decision:{subject:'Demande de décision motivée, d’accusé de réception et d’information sur les recours',body:'Je demande un accusé de réception daté, une décision écrite et motivée, la base légale appliquée, ainsi que l’indication complète des voies et délais de recours. Cette demande vise à sécuriser la chronologie et à éviter qu’une absence de réponse ne rende le droit impraticable.'},
    policy:{subject:'Interpellation citoyenne sur l’effectivité des droits sociaux',body:'Un droit formel ne suffit pas lorsque les personnes éligibles l’ignorent, renoncent, ne reçoivent pas la prestation, ne se la voient pas proposer ou sont exclues par la conception du dispositif. Je vous demande quelles mesures évaluables vous soutenez pour réduire ces cinq formes de non-recours.'}
  };
  const recipientLabels={cpas:'la présidence ou la direction du CPAS',mutualite:'le service compétent de la mutualité',administration:'l’administration compétente',elu:'la ou le mandataire concerné',mediateur:'le service de médiation ou de plainte'};
  let latestLetter={to:'',email:'',subject:'',body:''};
  function buildLetter(){const angle=letterAngles[$('#letterAngle').value],type=$('#recipientType').value,name=$('#recipientName').value.trim(),email=$('#recipientEmail').value.trim(),ask=$('#letterAsk').value.trim()||'Je vous demande de confirmer la réception de cette démarche, d’identifier la personne ou le service responsable du suivi et de préciser les prochaines étapes par écrit.';let timeline='';if($('#includeCase').checked&&state.events.length){timeline=`\n\nChronologie synthétique :\n${state.events.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(e=>`- ${fmtDate(e.date)} — ${e.type} (${e.org}) : ${e.note||'sans note'}`).join('\n')}`;}const to=name||recipientLabels[type];const body=`Madame, Monsieur,\n\n${angle.body}\n\nDemande concrète :\n${ask}${timeline}\n\nJe vous remercie de répondre par écrit et de m’indiquer, si vous n’êtes pas compétent, à quel organisme ma demande a été transmise.\n\nCe courrier s’appuie sur la Charte de l’assuré social, les travaux fédéraux TAKE/BELMOD et la documentation publique consacrée au non-recours. Il ne préjuge pas de l’issue d’une décision individuelle.\n\nVeuillez agréer, Madame, Monsieur, mes salutations distinguées.\n\n[Nom ou signature]`;latestLetter={to,email,subject:angle.subject,body};$('#letterTo').textContent=`À : ${to}${email?` · ${email}`:''}`;$('#letterSubject').textContent=`Objet : ${angle.subject}`;$('#letterPreview').textContent=body;}
  safe('letter',()=>{$('#letterForm').addEventListener('submit',e=>{e.preventDefault();buildLetter();});['recipientType','recipientName','recipientEmail','letterAngle','letterAsk','includeCase'].forEach(id=>$(`#${id}`).addEventListener('input',buildLetter));$('#letterCopy').addEventListener('click',()=>copyText(`Objet : ${latestLetter.subject}\n\n${latestLetter.body}`));$('#letterMail').addEventListener('click',()=>{const url=`mailto:${encodeURIComponent(latestLetter.email)}?subject=${encodeURIComponent(latestLetter.subject)}&body=${encodeURIComponent(latestLetter.body)}`;location.href=url;});$('#letterSave').addEventListener('click',()=>{state.events.push({id:uid(),date:todayISO(),org:latestLetter.to||'Destinataire à préciser',type:'Projet d’interpellation',note:`Objet : ${latestLetter.subject}. Aucun envoi automatique effectué.`});saveState();renderEvents();toast('Projet de courrier ajouté au dossier.');});buildLetter();});

  function renderSources(){const q=$('#sourceSearch').value.trim().toLowerCase(),type=$('#sourceType').value,host=$('#sourcesGrid');host.replaceChildren();const list=DATA.sources.filter(s=>(type==='all'||s.type===type)&&`${s.id} ${s.title} ${s.org} ${s.note}`.toLowerCase().includes(q));list.forEach(s=>{const art=document.createElement('article');art.className='source';const id=document.createElement('span');id.className='source__id';id.textContent=`${s.id} · ${s.type} · ${s.year}`;const h=document.createElement('h3');h.textContent=s.title;const org=document.createElement('p');org.textContent=s.org;const note=document.createElement('p');note.textContent=s.note;const a=document.createElement('a');a.href=s.url;a.target='_blank';a.rel='noopener';a.textContent='Consulter la source →';art.append(id,h,org,note,a);host.append(art);});if(!list.length){const p=document.createElement('p');p.className='empty';p.textContent='Aucune source ne correspond à ce filtre.';host.append(p);}}
  safe('sources',()=>{const select=$('#sourceType');[...new Set(DATA.sources.map(s=>s.type))].sort().forEach(type=>{const o=document.createElement('option');o.value=type;o.textContent=type;select.append(o);});$('#sourceSearch').addEventListener('input',renderSources);select.addEventListener('change',renderSources);renderSources();});

  safe('data-portability',()=>{
    const modal=$('#dataModal');function updateInfo(){let bytes=0;try{bytes=new Blob([JSON.stringify(state)]).size;}catch(_){}$('#storageInfo').textContent=`${state.events.length} étape${state.events.length>1?'s':''} dans le journal · environ ${(bytes/1024).toFixed(1)} Ko stocké${bytes>1024?'s':''} localement.`;}
    $('#dataOpen').addEventListener('click',()=>{updateInfo();modal.showModal();});$('#dataClose').addEventListener('click',()=>modal.close());modal.addEventListener('click',e=>{if(e.target===modal)modal.close();});
    $('#exportAll').addEventListener('click',()=>download(`composite-backup-${todayISO()}.json`,JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),'application/json'));
    $('#importAll').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const incoming=JSON.parse(await file.text());if(incoming.version!==1||!Array.isArray(incoming.events))throw new Error('format');if(confirm(`Importer ${incoming.events.length} étape(s) et remplacer les données locales actuelles ?`)){state={...defaults,...incoming,events:incoming.events.slice(0,300)};saveState();location.reload();}}catch(_){toast('Fichier JSON non reconnu.');}e.target.value='';});
    $('#eraseAll').addEventListener('click',()=>{if(confirm('Effacer toutes les données COMPOSITE enregistrées sur cet appareil ?')){state={...defaults,theme:state.theme};saveState();location.reload();}});
  });

  safe('service-worker',()=>{if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});});
})();
