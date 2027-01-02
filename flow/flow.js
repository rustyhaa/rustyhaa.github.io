const NOTE={
P01:'출시 행사 주에 1,902개가 팔린 뒤로는 한 주에 150개 안팎입니다. 재고가 7,771개 있을 때 4,000개를 더 넣었고, 지금 3,846개가 남아 있습니다.',
P02:'처음 8,000개가 들어온 뒤로는 자동 보충으로만 운영했습니다. 재고가 정체된 적은 없습니다.',
P03:'두 해 모두 판매가 꺾이고 2~3주 뒤에 추가 발주가 들어왔습니다. 그 재고는 할인으로 넘어갔습니다.',
P04:'성수기 전에 발주를 줄였습니다. 시즌이 끝날 때 1,815개가 남았고, 그 뒤에 다 팔렸습니다.',
P05:'여름에 안 팔려서 할인했는데, 겨울에는 7주 동안 품절이었습니다. 이때 못 판 수량을 약 4,363개로 추정합니다.',
P06:'판매 기록이 11주뿐이라 계획 수량이 맞았는지는 아직 알기 어렵습니다. 재고가 5,634개 있을 때 8,000개가 더 들어왔습니다.',
P07:'세 번째 행사에 맞춰 9,000개를 넣었는데 행사 2주 동안 4,016개가 팔렸습니다.',
P08:'행사를 여섯 번 했고, 행사가 끝난 뒤 남은 재고는 매번 2주 치를 넘지 않았습니다.'};
const SRC=[['plan','계획 발주','계획에 따라 들어온 물량','#1d2429'],['extra','추가 발주','계획에 없던 물량','#a82c10'],['auto','자동 보충','판매량에 맞춰 자동으로 들어온 물량','#66727b']];
const sum=a=>a.reduce((x,y)=>x+(y||0),0),mean=a=>a.length?sum(a)/a.length:0,nf=n=>Math.round(n).toLocaleString('ko-KR');
const won=n=>{const m=Math.round(Math.abs(n)/1e4);return (n<0?'-':'')+(m>=1e4?(m/1e4).toFixed(1)+'억':nf(m)+'만')+'원'};
const day=(k,y)=>{const d=new Date(Date.UTC(2024,11,30)+k*6048e5);return (y?String(d.getUTCFullYear()).slice(2)+'년 ':'')+(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일'};
const lift=d=>!d?1:Math.max(1,d<=30?1+.3*d/30:1.3+.3*(d-30)/20);
const ITEMS=DATA.map(p=>{
  const total=p.plan.map((v,i)=>v+p.extra[i]+p.auto[i]),cin=[],cout=[];let a=0,b=0;
  for(let i=0;i<97;i++){a+=total[i];b+=p.sale[i]||0;cin.push(a);cout.push(b)}
  const from=Math.max(p.start,46)-1,n=97-from,av=mean(p.stock.slice(from).map(v=>v||0))*p.cost,cg=sum(p.sale.slice(from))*p.cost;let pr=0;
  for(let i=from;i<97;i++)pr+=(p.sale[i]||0)*(p.price*(1-p.disc[i]/100)-p.cost);
  const t80=cout.findIndex(v=>v>=p.review.agreed_qty*.8);
  return {...p,total,cin,cout,inn:a,out:b,now:p.stock[96]||0,peak:Math.max(...p.stock.map(v=>v||0)),x0:Math.max(0,p.start-2),months:av/(cg/(n/4.345)),ret:pr/av*52/n,av,t80:t80<0?0:t80-(p.start-1)+1};
});
const med=a=>{a=[...a].sort((x,y)=>x-y);const m=a.length/2;return (a[m-1]+a[m])/2};
const MM=med(ITEMS.map(p=>p.months)),MR=med(ITEMS.map(p=>p.ret));
const GR=['먼저 볼 상품','발주 줄일 상품','마진 볼 상품','유지'];
ITEMS.forEach(p=>p.g=p.months>=MM?(p.ret<MR?0:1):(p.ret<MR?2:3));
const RANK=[...ITEMS].sort((a,b)=>a.g-b.g||b.now*b.cost-a.now*a.cost);RANK.forEach((p,i)=>p.rank=i+1);
/* disp-lifecycle-site의 policy.js와 같은 계산식 */
function rule(p,P){
  if(!p.eo)return null;const s=p.start-1,n=97-s,t0=p.eo-1-s,st=p.stock.slice(s),sa=p.sale.slice(s),dc=p.disc.slice(s),cens=st.map((v,t)=>v==null||v<=0||sa[t]==null),raw=sa.map((v,t)=>cens[t]?null:v/lift(dc[t]));
  if(!cens.slice(t0).some(c=>!c))return null;
  const base=raw.map((v,t)=>{if(!cens[t])return v;const L=[],R=[];for(let i=t-1;i>=0&&L.length<2;i--)if(!cens[i])L.push(raw[i]);for(let i=t+1;i<n&&R.length<2;i++)if(!cens[i])R.push(raw[i]);return mean(L.concat(R))});
  const inf=st.map((v,t)=>t&&v!=null&&st[t-1]!=null&&sa[t]!=null?Math.max(0,v-st[t-1]+sa[t]):0);
  let S=Math.max(0,st[t0-1]!=null?st[t0-1]:(st[t0]||0)+(sa[t0]||0)-inf[t0]),stg=0,s1=-1,s2=-1,term=-1,left=0,sold=-1,md=0;
  const sale=sa.map((v,t)=>t<t0?v||0:0),stock=st.slice(0,t0),d2=Math.max(40,P.d1);
  for(let t=t0;t<n;t++){
    if(term>=0||sold>=0){stock[t]=0;continue}
    const tr=sale.slice(Math.max(0,t-4),t);
    if(!stg&&tr.length===4&&S/Math.max(mean(tr),.05)>P.X){stg=1;s1=t}
    if(stg===1&&t===s1+4&&mean(sale.slice(s1,t))/Math.max(mean(sale.slice(Math.max(0,s1-4),s1)),.05)<1.3){stg=2;s2=t}
    if(stg&&t===s1+P.Z&&S>0){term=t;left=S;S=0;stock[t]=0;continue}
    const q0=stg===1?P.d1:stg===2?d2:0;S+=inf[t];const q=Math.min(S,base[t]*lift(q0));S-=q;sale[t]=q;stock[t]=S;md+=q*p.price*q0/100;
    if(S<=1e-9){S=0;stock[t]=0;sold=t}
  }
  let amd=0;for(let t=t0;t<n;t++)amd+=(sa[t]||0)*p.price*dc[t]/100;
  const first=dc.findIndex((v,t)=>t>=t0&&v>0),end=(term>=0?left:S),k=t=>t<0?-1:t+s;
  return {stock:stock.map((v,t)=>[t+s,v]).filter(([t])=>t>=p.eo-2),s1:k(s1),s2:k(s2),term:k(term),sold:k(sold),first:k(first),left:end,md,d2,loss:md+end*p.cost*.6,aloss:amd+p.now*p.cost*.6,amd,t0:p.eo-1};
}
const STEP=[['pick','상품 고르기'],['in','입고·판매'],['stock','재고 이력'],['out','할인 시점']];
class Flow{
  constructor(draw){this.draw=draw;this.state={scr:'pick',id:'P01',wk:96,X:12,d1:20,Z:20}}
  setState(o){Object.assign(this.state,o);this.draw()}
  renderVals(){
    const s=this.state,p=ITEMS.find(x=>x.id===s.id),set=o=>this.setState(o),r=rule(p,{X:s.X,d1:s.d1,Z:s.Z}),rem=r?r.left:p.now,ix=STEP.findIndex(x=>x[0]===s.scr);
    const go=k=>()=>set({scr:k});
    /* 물길: 두께가 수량에 비례한다 */
    const V=[0,p.inn,p.now,rem],h=V.map((v,i)=>i&&!v?0:Math.max(2.5,v/p.inn*94));
    const seg=i=>{const a=h[i],b=i<3?h[i+1]:h[3],x=i*100-(i?.4:0),y=(100-a)/2,z=(100-b)/2;return `M${x} ${y}H${x+62}C${x+84} ${y} ${x+78} ${z} ${i*100+100} ${z}V${z+b}C${x+78} ${z+b} ${x+84} ${y+a} ${x+62} ${y+a}H${x}Z`};
    const poly=(f,t)=>{const a=[],b=[];for(let i=f;i<=t;i++){const q=(X(i)+500/N).toFixed(1);a.push(q+' '+(300-p.cin[i]/top*300).toFixed(1));b.unshift(q+' '+(300-p.cout[i]/top*300).toFixed(1))}return 'M'+a.concat(b).join('L')+'Z'};
    const slowNow=p.slow.some(c=>c[1]>=97);
    const cap=['8개 상품 중','누적 입고','현재 재고',r?'규칙 적용 뒤 재고':p.eo?'할인할 재고 없음':'발주 진행 중'];
    const steps=STEP.map(([k,t],i)=>({k,t,go:go(k),cur:k===s.scr?'step':undefined,n:i===0?p.rank+'순위':i===3&&!r?'':nf(V[i])+'개',cap:cap[i],bar:k===s.scr?'#1d2429':'transparent',ink:k===s.scr?'#1d2429':'#3f4a52',w:k===s.scr?700:400}));
    const ribbon=STEP.map((x,i)=>({d:seg(i),f:i>ix?'#aeb7be':i>=2&&slowNow&&(i<3||r)?'#e8431f':'#1d2429'}));
    /* 세 화면이 함께 쓰는 시간축 */
    const x0=p.x0,N=97-x0,X=k=>(k-x0)/N*1000,pct=k=>((k-x0)/N*100).toFixed(2)+'%';
    const line=(a,m,H)=>a.slice(x0).map((v,i)=>(i?'L':'M')+(X(i+x0)+500/N).toFixed(1)+' '+(H-(v||0)/m*H).toFixed(1)).join('');
    const bars=(a,m,H)=>a.slice(x0).map((v,i)=>v?`M${X(i+x0).toFixed(1)} ${H}V${(H-v/m*H).toFixed(1)}h${(1000/N*.74).toFixed(1)}V${H}Z`:'').join('');
    const ticks=[];for(let k=x0,lm=-1;k<97;k++){const d=new Date(Date.UTC(2024,11,30)+k*6048e5),m=Math.floor(d.getUTCMonth()/3);if(m!==lm){if(lm>=0&&k<92)ticks.push({l:pct(k),t:String(d.getUTCFullYear()).slice(2)+'년 '+(d.getUTCMonth()+1)+'월'});lm=m}}
    const slow=p.slow.map(c=>({x:X(c[0]-1),w:X(c[1])-X(c[0]-1),l:pct(c[0]-1),r:(100-parseFloat(pct(c[1]))).toFixed(2)+'%'}));
    const w=s.wk,move=e=>{const b=e.currentTarget.getBoundingClientRect(),k=Math.round(x0+(e.clientX-b.left)/b.width*N-.5);set({wk:Math.max(x0,Math.min(96,k))})};
    const read={date:day(w,1)+' 주',inn:nf(p.total[w]),out:nf(p.sale[w]||0),now:nf(p.stock[w]||0),off:p.disc[w]?p.disc[w]+'% 할인 중':'정상가'};
    const top=p.inn*1.04,A=line(p.cin,top,300),B=line(p.cout,top,300),L1=(X(96)+500/N).toFixed(1),F=(X(x0)+500/N).toFixed(1);
    const rev=line(p.cout.slice(),top,300).replace(/^M/,'').split('L').reverse().join('L');
    const ms=Math.max(...p.sale.map(v=>v||0)),mi=Math.max(...p.total),mk=p.peak;
    const ev=p.ev.map((e,i)=>({n:i+1,t:e.t,d:e.d.join(', '),l:pct(Math.max(x0,e.w-1)+.5),c:e.bad?'#a82c10':'#1d2429',on:()=>set({wk:Math.max(x0,Math.min(96,e.w-1))})}));
    const src=SRC.map(([k,t,d,c])=>{const v=sum(p[k]);return {t,d,c,n:nf(v)+'개',w:(v/p.inn*100).toFixed(1)+'%',show:v>0}}).filter(x=>x.show);
    /* 고르기 */
    const lx=v=>(Math.log(v/.2)/Math.log(20/.2)*100),ly=v=>(Math.log(v/.15)/Math.log(36/.15)*100);
    const LB={P01:'l',P02:'d',P03:'r',P04:'u',P05:'r',P06:'r',P07:'l',P08:'l'};
    const dots=ITEMS.map(q=>{const on=q.id===p.id,z=12+Math.sqrt(q.now*q.cost/1e6)*3.2,b=LB[q.id];return {id:q.id,name:q.name,l:lx(q.months).toFixed(1)+'%',b:ly(q.ret).toFixed(1)+'%',z:z.toFixed(0)+'px',c:q.g===0?'#e8431f':'#f3f5f7',o:on?'3px solid #1d2429':'1px solid #1d2429',w:on?700:400,on:()=>set({id:q.id,wk:96}),lab:b==='r'?'left:calc(50% + '+(z/2+5)+'px);top:50%;transform:translateY(-50%)':b==='l'?'right:calc(50% + '+(z/2+5)+'px);top:50%;transform:translateY(-50%)':b==='u'?'left:50%;transform:translateX(-50%);bottom:calc(50% + '+(z/2+2)+'px)':'left:50%;transform:translateX(-50%);top:calc(50% + '+(z/2+2)+'px)'}});
    const rows=RANK.map(q=>({r:q.rank,name:q.name,g:GR[q.g],gc:q.g===0?'#932208':'#1d2429',m:q.months.toFixed(1),ret:q.ret.toFixed(1)+'원',now:won(q.now*q.cost),bg:q.id===p.id?'#f3f5f7':'transparent',w:q.id===p.id?700:400,on:()=>set({id:q.id,wk:96})}));
    /* 비우기: 발주를 멈추기 8주 전부터 확대 */
    const t0=r?Math.max(p.start-1,p.eo-9):x0,n4=97-t0,X4=k=>(k-t0)/n4*1000,P4=k=>((k-t0)/n4*100).toFixed(2)+'%',seg4=p.stock.slice(t0).map(v=>v||0),m4=Math.max(...seg4,1)*1.06;
    const act=seg4.map((v,i)=>(i?'L':'M')+(X4(i+t0)+500/n4).toFixed(1)+' '+(300-v/m4*300).toFixed(1)).join('');
    const rl=r?r.stock.map(([t,v],i)=>(i?'L':'M')+(X4(t)+500/n4).toFixed(1)+' '+(300-v/m4*300).toFixed(1)).join(''):'';
    const mk4=[];if(r){mk4.push({l:P4(r.t0),t:'발주 중단',y:'0px'});if(r.s1>=0)mk4.push({l:P4(r.s1),t:'규칙: 할인 시작',y:'26px'});if(r.first>=0&&r.first!==r.s1)mk4.push({l:P4(r.first),t:'실제: 할인 시작',y:'52px'});if(r.term>=0)mk4.push({l:P4(r.term),t:'규칙: 재고 정리',y:'0px'})}
    mk4.forEach(m=>{m.side=parseFloat(m.l)>70?'right:6px':'left:6px'});
    const t4=[];for(let i=0;i<5;i++){const k=Math.round(t0+n4*i/5);t4.push({l:P4(k),t:day(k)})}
    const dl=r?r.loss-r.aloss:0,gap=r&&r.s1>=0&&r.first>=0?r.first-r.s1:0;
    const cmp=r?[{t:'남은 재고',a:nf(p.now)+'개',b:nf(r.left)+'개'},{t:'할인 금액',a:won(r.amd),b:won(r.md)},{t:'할인 금액 + 재고 손실',a:won(r.aloss),b:won(r.loss)}]:[];
    let lk=-1;for(let i=0;i<97;i++)if(p.extra[i]>0)lk=i;
    const outN=[];
    if(!r)outN.push(p.eo?'발주를 중단한 뒤 재고를 모두 팔아서 할인할 물량이 없습니다.':'아직 발주 중인 상품입니다. 할인 규칙은 발주를 중단한 상품에만 적용합니다.');
    else{
      if(r.s1<0)outN.push('지금 기준으로는 할인 대상이 아닙니다.');
      else{outN.push(r.term>=0?`이 규칙이면 ${day(r.s1)}에 할인을 시작하고, ${day(r.term)}에 남은 ${nf(r.left)}개를 정리합니다.`:r.sold>=0?`이 규칙이면 ${day(r.s1)}에 할인을 시작하고, ${day(r.sold)}에 다 팔립니다.`:`이 규칙이면 ${day(r.s1)}에 할인을 시작하고, 11월 2일 주까지 ${nf(r.left)}개가 남습니다.`);
        outN.push(r.first<0?'실제로는 아직 할인하지 않았습니다.':gap?`실제 할인은 ${Math.abs(gap)}주 ${gap>0?'늦은':'이른'} ${day(r.first)}에 시작했습니다.`:'실제 할인도 같은 주에 시작했습니다.')}
      if(Math.abs(dl)>=1e4)outN.push(`손실은 규칙대로 했을 때가 ${won(Math.abs(dl))} ${dl>0?'더 큽니다':'더 작습니다'}.`);
    }
    const plan=`${nf(p.review.agreed_qty)}개를 ${p.review.expected_weeks}주 안에 팔 계획이었`;
    const head={in:['입고·판매',p.t80?(p.t80>p.review.expected_weeks?`${plan}는데, 80%를 파는 데 ${p.t80}주가 걸렸습니다.`:`${plan}고, ${p.t80}주 만에 80%를 팔았습니다.`):`${plan}는데, ${97-p.start+1}주 동안 ${Math.round(p.out/p.review.agreed_qty*100)}%를 팔았습니다.`],
      stock:['재고 이력',NOTE[p.id]],
      pick:['상품 고르기',`${p.name}${(p.name.charCodeAt(p.name.length-1)-44032)%28?'은':'는'} 8개 상품 중 ${p.rank}순위입니다. 평균 재고가 ${p.months.toFixed(1)}개월 치였고, 재고 1원당 이익은 연 ${p.ret.toFixed(1)}원이었습니다.`],
      out:['할인 시점',outN.join(' ')]}[s.scr];
    /* 아래 띠: 이 단계가 무엇으로 끝났는지 적고 다음 단계로 넘긴다. 마지막 단계에서는 다음 순위 상품으로 간다 */
    const last=ix===3,np=RANK[p.rank%8],hand={in:p.now?`${nf(p.inn)}개가 들어와 ${nf(p.out)}개를 팔았고, ${nf(p.now)}개가 남았습니다.`:`${nf(p.inn)}개가 들어와 모두 팔렸습니다.`,
      stock:p.now?`많을 때 ${nf(p.peak)}개였던 재고가 지금 ${nf(p.now)}개입니다.`:`많을 때 ${nf(p.peak)}개였던 재고를 모두 팔았습니다.`,
      pick:`고른 상품: ${p.name}`,
      out:!r?(p.eo?'할인할 재고 없이 끝났습니다.':'아직 발주 중이라 할인 규칙을 적용하지 않습니다.'):r.term>=0?`규칙대로 하면 ${nf(r.left)}개를 정리하고 끝납니다.`:r.sold>=0?'규칙대로 하면 모두 팔고 끝납니다.':`규칙대로 하면 ${nf(r.left)}개가 남습니다.`}[s.scr];
    return {items:ITEMS.map(q=>({id:q.id,name:q.name})),id:s.id,pickItem:e=>set({id:e.target.value,wk:96}),cat:p.cat,
      state:slowNow?'정체 재고':p.eo?(p.now?'발주 중단':'다 팔림'):'판매 중',stBg:slowNow?'#e8431f':'#aeb7be',steps,ribbon,
      h:head[0],sub:head[1],isIn:s.scr==='in',isStock:s.scr==='stock',isPick:s.scr==='pick',isOut:s.scr==='out',timed:s.scr==='in'||s.scr==='stock',hasRule:!!r,
      ticks,slow,cx:X(w)+500/N,cxp:pct(w+.5),move,wk:w,wmin:x0,setWk:e=>set({wk:+e.target.value}),read,
      inPath:A,outArea:B+`L${L1} 300L${F} 300Z`,gapArea:A+'L'+rev+'Z',slowGap:p.slow.map(c=>poly(Math.max(x0,c[0]-1),c[1]-1)).join('')||'M0 0',inL:'누적 입고 '+nf(p.inn),outL:'누적 판매 '+nf(p.out),leftL:p.now?'남은 '+nf(p.now):'남은 재고 없음',outTop:((1-p.out/top)*100+5).toFixed(1)+'%',
      src,planN:nf(p.review.agreed_qty),t80:p.t80?p.t80+'주':'아직',exp:p.review.expected_weeks+'주',shop:nf(p.shop)+'개',center:nf(p.center)+'개',
      stockPath:line(p.stock,mk*1.06,200),stockArea:line(p.stock,mk*1.06,200)+`L${L1} 200L${F} 200Z`,saleBars:bars(p.sale,ms,110),bPlan:bars(p.plan,mi,70),bExtra:bars(p.extra,mi,70),bAuto:bars(p.auto,mi,70),mk:nf(mk),ms:nf(ms),mi:nf(mi),ev,
      dots,rows,mx:lx(MM).toFixed(1)+'%',my:ly(MR).toFixed(1)+'%',
      act,actArea:act+`L${(X4(96)+500/n4).toFixed(1)} 300L${(500/n4).toFixed(1)} 300Z`,rl,mk4,t4,cmp,Xv:s.X,dv:s.d1,Zv:s.Z,d2:r?r.d2:40,sX:e=>set({X:+e.target.value}),sd:e=>set({d1:+e.target.value}),sZ:e=>set({Z:+e.target.value}),
      num:ix+1+' / 4',hand,nb:last?'다음 상품 고르기':'다음: '+STEP[ix+1][1],ngo:()=>set(last?{id:np.id,scr:'pick',wk:96}:{scr:STEP[ix+1][0]}),hasBack:ix>0,bgo:()=>set({scr:STEP[ix-1][0]})};
  }
}
if(typeof module!=='undefined')module.exports={rule,ITEMS,Flow};
