const NOTE={
P01:'출시 행사 주에 1,902개가 팔린 뒤로는 한 주에 150개 안팎입니다. 재고가 7,771개 있을 때 4,000개를 더 넣었고, 지금 3,846개가 남아 있습니다.',
P02:'처음 8,000개가 들어온 뒤로는 자동 보충으로만 운영했습니다. 재고가 정체된 적은 없습니다.',
P03:'두 해 모두 판매가 꺾이고 2~3주 뒤에 추가 발주가 들어왔습니다. 그 재고는 할인으로 넘어갔습니다.',
P04:'성수기 전에 발주를 줄였습니다. 시즌이 끝날 때 1,815개가 남았고, 그 뒤에 다 팔렸습니다.',
P05:'여름에 안 팔려서 할인했는데, 겨울에는 7주 동안 품절이었습니다. 이때 못 판 수량을 약 4,363개로 추정합니다.',
P06:'판매 기록이 11주뿐이라 계획 수량이 맞았는지는 아직 알기 어렵습니다. 재고가 5,634개 있을 때 8,000개가 더 들어왔습니다.',
P07:'세 번째 행사에 맞춰 9,000개를 넣었는데 행사 2주 동안 4,016개가 팔렸습니다.',
P08:'행사를 여섯 번 했고, 행사가 끝난 뒤 남은 재고는 매번 2주 치를 넘지 않았습니다.'};
const SRC=[['plan','계획 발주','#1d2429'],['extra','추가 발주','#a82c10'],['auto','자동 보충','#66727b']];
const sum=a=>a.reduce((x,y)=>x+(y||0),0),mean=a=>a.length?sum(a)/a.length:0,nf=n=>Math.round(n).toLocaleString('ko-KR');
const won=n=>{const m=Math.round(Math.abs(n)/1e4);return (n<0?'-':'')+(m>=1e4?(m/1e4).toFixed(1)+'억':nf(m)+'만')+'원'};
const day=(k,y)=>{const d=new Date(Date.UTC(2024,11,30)+k*6048e5);return (y?String(d.getUTCFullYear()).slice(2)+'년 ':'')+(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일'};
const lift=(d,A)=>!d?1:Math.max(1,d<=30?1+(A.r30-1)*d/30:A.r30+(A.r50-A.r30)*(d-30)/20);
/* 추가 발주를 ex%만 넣었다면: 재고가 있는 만큼만 팔고, 모자라면 못 판 수량으로 센다. ex=100이면 실제 기록과 같다 */
function calc(p,ex){
  const extra=p.extra.map(v=>v*ex/100),total=p.plan.map((v,i)=>v+extra[i]+p.auto[i]),sale=[],stock=[];let S=0,lost=0,miss=0;
  for(let i=0;i<97;i++){S+=total[i];const want=p.sale[i]||0,q=Math.min(S,want);lost+=want-q;miss+=(want-q)*(p.price*(1-p.disc[i]/100)-p.cost);S-=q;sale.push(p.sale[i]==null?null:q);stock.push(p.stock[i]==null?null:S)}
  const from=Math.max(p.start,46)-1,n=97-from,av=mean(stock.slice(from).map(v=>v||0))*p.cost,cg=sum(sale.slice(from))*p.cost;let pr=0,acc=0,t80=0;
  for(let i=from;i<97;i++)pr+=(sale[i]||0)*(p.price*(1-p.disc[i]/100)-p.cost);
  for(let i=0;i<97&&!t80;i++){acc+=sale[i]||0;if(acc>=p.review.agreed_qty*.8)t80=i-p.start+2}
  /* 정체 구간은 시작할 때 재고가 12주 치를 넘는 경우만 남긴다 */
  const slow=p.slow.filter(c=>ex===100||stock[c[0]-1]/Math.max(mean(p.sale.slice(c[0]-4,c[0])),.05)>=12);
  return {...p,extra,total,sale,stock,slow,lost,miss,inn:sum(total),out:sum(sale),now:S,peak:Math.max(...stock.map(v=>v||0)),months:cg?av/(cg/(n/4.345)):0,ret:av?pr/av*52/n:0,t80};
}
const BASE=DATA.map(p=>calc(p,100));
const med=a=>{a=[...a].sort((x,y)=>x-y);const m=a.length/2;return (a[m-1]+a[m])/2};
const MM=med(BASE.map(p=>p.months)),MR=med(BASE.map(p=>p.ret));
const GR=['먼저 볼 상품','발주 줄일 상품','마진 볼 상품','유지'];
const rank=L=>{L.forEach(p=>p.g=p.now<1?3:p.months>=MM?(p.ret<MR?0:1):(p.ret<MR?2:3));return [...L].sort((a,b)=>a.g-b.g||b.now*b.cost-a.now*a.cost)};
/* 아래 계산은 disp-lifecycle-site의 policy.js와 같다 */
/* 차지한 공간: 매주 남은 재고를 상자로 올림한 뒤 파레트(1.452㎥) 수로 바꿔 더한다. 분류별 [1개 부피 L, 상자 입수]는 가상 값 */
const VOL={소형가전:[2,12],주방세제:[2,12],컵라면:[2,12],생활용품:[3,12],세탁세제:[2,12],침구:[2,12],과자:[1.5,20]};
const space=(p,a)=>{const [l,box]=VOL[p.cat];return sum(a.map(v=>v>0?Math.ceil(v/box)*l*box/1000/1.452:0))};
function rule(p,P){
  if(!p.eo)return null;const s=p.start-1,n=97-s,t0=p.eo-1-s,st=p.stock.slice(s),sa=p.sale.slice(s),dc=p.disc.slice(s),cens=st.map((v,t)=>v==null||v<=0||sa[t]==null),raw=sa.map((v,t)=>cens[t]?null:v/lift(dc[t],P));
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
    const q0=stg===1?P.d1:stg===2?d2:0;S+=inf[t];const q=Math.min(S,base[t]*lift(q0,P));S-=q;sale[t]=q;stock[t]=S;md+=q*p.price*q0/100;
    if(S<=1e-9){S=0;stock[t]=0;sold=t}
  }
  let amd=0;for(let t=t0;t<n;t++)amd+=(sa[t]||0)*p.price*dc[t]/100;
  const first=dc.findIndex((v,t)=>t>=t0&&v>0),end=(term>=0?left:S),k=t=>t<0?-1:t+s,gone=st.findIndex((v,t)=>t>=t0&&v!=null&&v<=0),fin=sold>=0?sold:term,cost=p.cost*P.loss/100;
  return {stock:stock.map((v,t)=>[t+s,v]).filter(([t])=>t>=p.eo-2),s1:k(s1),s2:k(s2),term:k(term),sold:k(sold),first:k(first),left:end,md,d2,loss:md+end*cost,aloss:amd+p.now*cost,amd,t0:p.eo-1,
    wk:(fin>=0?fin:n)-t0,awk:(gone>=0?gone:n)-t0,done:fin>=0,adone:gone>=0,pw:space(p,stock.slice(t0)),apw:space(p,st.slice(t0))};
}
/* 할인 대상 상품을 합친 결과. 실제(a)와 규칙(b) */
const total=(L,P)=>{const R=L.map(p=>rule(p,P)).filter(Boolean);return {n:R.length,wk:[mean(R.map(r=>r.awk)),mean(R.map(r=>r.wk))],pw:[sum(R.map(r=>r.apw)),sum(R.map(r=>r.pw))],loss:[sum(R.map(r=>r.aloss)),sum(R.map(r=>r.loss))]}};
/* 가정 65가지: 차이가 아주 작은 경우(0.5주, 0.5파레트·주, 5만원 미만)는 나아진 것으로 세지 않는다 */
const GRID=[];for(const r30 of[1,1.3,1.6,2,2.5])for(const r50 of[1,1.6,2.2,3])if(r50>=r30)for(const loss of[0,30,60,80,100])GRID.push({r30,r50,loss});
const better=(L,P)=>{const c=[0,0,0];for(const g of GRID){const t=total(L,{...P,...g});[['wk',.5],['pw',.5],['loss',5e4]].forEach(([k,f],i)=>{if(t[k][1]-t[k][0]<=-f)c[i]++})}return c};
const PART=['in','sale','stock','out','pick'],START={ex:100,X:12,d1:20,Z:20,r30:1.3,r50:1.6,loss:60};
class Flow{
  constructor(draw){this.draw=draw;this.state={at:'',id:'P01',wk:96,near:false,...START}}
  setState(o){Object.assign(this.state,o);this.draw()}
  renderVals(){
    const s=this.state,set=o=>this.setState(o),L=rank(DATA.map(p=>calc(p,s.ex))),R=new Map(L.map(p=>[p.id,rule(p,s)])),p=L.find(x=>x.id===s.id),b=BASE.find(x=>x.id===s.id),r=R.get(p.id),cut=sum(b.extra)>0&&s.ex<100;
    const x0=s.near?Math.max(71,p.start-2):Math.max(0,p.start-2),N=97-x0,X=k=>(k-x0)/N*1000,mid=k=>(X(k)+500/N).toFixed(1),pct=k=>((k-x0)/N*100).toFixed(2)+'%';
    const top=Math.max(...b.stock.slice(x0).map(v=>v||0),...(r?r.stock.map(v=>v[0]>=x0?v[1]:0):[]),1)*1.05,y=v=>(300-(v||0)/top*300).toFixed(1);
    const line=a=>a.map(([k,v],i)=>(i?'L':'M')+mid(k)+' '+y(v)).join(''),cut0=a=>a.map((v,i)=>[i,v]).slice(x0),area=a=>a.length?line(a)+`L${mid(a[a.length-1][0])} 300L${mid(a[0][0])} 300Z`:'M0 0';
    const bar=(k,lo,v,m)=>v>0?`M${X(k).toFixed(1)} ${(100-lo/m*100).toFixed(1)}v${(-v/m*100).toFixed(1)}h${(740/N).toFixed(1)}v${(v/m*100).toFixed(1)}Z`:'';
    const mi=Math.max(...b.total.slice(x0),1),ms=Math.max(...b.sale.slice(x0).map(v=>v||0),1),bars={plan:'',extra:'',auto:'',gone:''};let sb='',lb='';
    for(let k=x0;k<97;k++){let lo=0;for(const c of['plan','auto','extra']){bars[c]+=bar(k,lo,p[c][k],mi);lo+=p[c][k]}bars.gone+=bar(k,lo,b.extra[k]-p.extra[k],mi);sb+=bar(k,0,p.sale[k],ms);lb+=bar(k,p.sale[k]||0,(b.sale[k]||0)-(p.sale[k]||0),ms)}
    const ticks=[];for(let k=x0,was=-1;k<97;k++){const d=new Date(Date.UTC(2024,11,30)+k*6048e5),m=s.near?d.getUTCMonth():Math.floor(d.getUTCMonth()/3);if(m!==was){if(was>=0&&k<97-N*.17)ticks.push({l:pct(k),t:(s.near?'':String(d.getUTCFullYear()).slice(2)+'년 ')+(d.getUTCMonth()+1)+'월'});was=m}}
    const slow=p.slow.filter(c=>c[1]>x0).map(c=>({d:area(cut0(p.stock).filter(([k])=>k>=c[0]-1&&k<=c[1]-1))}));
    const ev=p.ev.map((e,i)=>({n:i+1,t:e.t,d:e.d.join(', '),k:e.w-1,l:pct(Math.max(x0,e.w-1)+.5),c:e.bad?'#a82c10':'#1d2429',on:()=>set({wk:Math.max(x0,Math.min(96,e.w-1)),near:s.near&&e.w-1>=71})}));
    const pins=ev.filter(e=>e.k>=x0||!s.near).map((e,i,a)=>({...e,y:i&&parseFloat(e.l)-parseFloat(a[i-1].l)<7&&!(i>1&&parseFloat(a[i-1].l)-parseFloat(a[i-2].l)<7)?'28px':'0px'}));
    const w=Math.max(x0,s.wk),move=e=>{const q=e.currentTarget.getBoundingClientRect(),k=Math.round(x0+(e.clientX-q.left)/q.width*N-.5);set({wk:Math.max(x0,Math.min(96,k))})};
    const mk=[];if(r){if(r.s1>=0)mk.push({l:pct(r.s1+.5),t:'규칙 할인 시작',c:'#a82c10'});if(r.first>=0&&r.first!==r.s1)mk.push({l:pct(r.first+.5),t:'실제 할인 시작',c:'#1d2429'});if(r.term>=0)mk.push({l:pct(r.term+.5),t:'규칙 재고 정리',c:'#a82c10'})}
    mk.forEach((m,i)=>{m.y=i*24+'px';m.side=parseFloat(m.l)>60?'right:5px':'left:5px'});
    const word=!r?(p.now<1?'재고가 남지 않아 할인할 물량이 없습니다.':p.eo?'할인할 물량이 없습니다.':'발주 중인 상품이라 할인 규칙을 적용하지 않습니다.'):r.s1<0?'이 기준으로는 할인 대상이 아닙니다.':`${day(r.s1)}에 할인을 시작해 `+(r.term>=0?`${day(r.term)}에 남은 ${nf(r.left)}개를 정리합니다.`:r.sold>=0?`${day(r.sold)}에 다 팝니다.`:`11월 2일 주에 ${nf(r.left)}개가 남습니다.`);
    const tot=a=>a.reduce((x,v)=>x+v,0),maxV=Math.max(...BASE.map(q=>q.now*q.cost));
    const T=total(L,s);
    const slowNow=p.slow.some(c=>c[1]>=97)&&p.now>=1,stock0=tot(BASE.map(q=>q.now*q.cost)),stock1=tot(L.map(q=>q.now*q.cost)),los=L.reduce((a,q)=>a+q.miss,0);
    const at=Object.fromEntries(PART.map(k=>[k,k===s.at?'#1d2429':'transparent'])),ink=Object.fromEntries(PART.map(k=>[k,k===s.at?'#ffffff':'#1d2429']));
    return {id:p.id,name:p.name,cat:p.cat,at,ink,items:L.map(q=>({id:q.id,name:q.name})),pickItem:e=>set({id:e.target.value,wk:96}),
      state:slowNow?'정체 재고':p.now<1?'다 팔림':p.eo?'발주 중단':'판매 중',stBg:slowNow?'#e8431f':'#aeb7be',
      note:cut?`추가 발주를 ${s.ex}%로 줄이면 현재 재고가 ${nf(b.now)}개에서 ${nf(p.now)}개로 바뀝니다. `+(p.lost>=1?`대신 ${nf(p.lost)}개는 품절로 못 팝니다.`:'품절은 생기지 않습니다.'):NOTE[p.id],
      list:L.map((q,i)=>({r:i+1,name:q.name,g:GR[q.g],gc:q.g===0?'#932208':'#3f4a52',m:q.now<1?'재고 없음':q.months.toFixed(1)+'개월 치, '+won(q.now*q.cost),w:(q.now*q.cost/maxV*100).toFixed(1)+'%',c:q.g===0?'#e8431f':'#66727b',cur:q.id===p.id?'true':undefined,bg:q.id===p.id?'#f3f5f7':'transparent',on:()=>set({id:q.id,wk:96})})),
      sumNow:won(stock1),sumWas:won(stock0),chg:s.ex<100,hasT:T.n>0,tn:T.n,tot:T.n?[{t:'평균 정리 기간',a:T.wk[0].toFixed(1)+'주',b:T.wk[1].toFixed(1)+'주'},{t:'차지한 공간',a:nf(T.pw[0]),b:nf(T.pw[1])},{t:'할인 + 재고 손실',a:won(T.loss[0]),b:won(T.loss[1])}]:[],
      grid:T.n?better(L,s):[0,0,0],r30:s.r30,r50:s.r50,loss:s.loss,r30t:s.r30.toFixed(1),r50t:s.r50.toFixed(1),s30:e=>{const v=+e.target.value;set({r30:v,r50:Math.max(v,s.r50)})},s50:e=>{const v=+e.target.value;set({r50:v,r30:Math.min(v,s.r30)})},sL:e=>set({loss:+e.target.value}),sumLost:won(los),
      src:SRC.map(([k,t,c])=>({t,c,v:sum(p[k]),n:nf(sum(p[k]))+'개'})).filter(x=>x.v>0||x.t==='추가 발주'&&sum(b.extra)>0),inn:nf(p.inn),out:nf(p.out),now:nf(p.now),peak:nf(p.peak),lost:p.lost>=1?nf(p.lost):'',
      hasEx:sum(b.extra)>0,noEx:!sum(b.extra),ex:s.ex,setEx:e=>set({ex:+e.target.value}),planN:nf(p.review.agreed_qty),exp:p.review.expected_weeks,t80:p.t80?p.t80+'주':'아직',
      bars,sb,lb,slow,mk,ticks,ev,pins,actual:cut?line(cut0(b.stock)):'M0 0',stArea:area(cut0(p.stock)),stLine:line(cut0(p.stock)),rl:r?line(r.stock.filter(v=>v[0]>=x0)):'M0 0',cut,
      hasRule:!!r,noRule:!r,word,Xv:s.X,dv:s.d1,Zv:s.Z,d2:r?r.d2:Math.max(40,s.d1),sX:e=>set({X:+e.target.value}),sd:e=>set({d1:+e.target.value}),sZ:e=>set({Z:+e.target.value}),
      cmp:r?[{t:'정리까지 걸린 기간',a:r.adone?r.awk+'주':r.awk+'주 넘음',b:r.done?r.wk+'주':r.wk+'주 넘음'},{t:'차지한 공간',a:r.apw.toFixed(1),b:r.pw.toFixed(1)},{t:'남은 재고',a:nf(p.now)+'개',b:nf(r.left)+'개'+(r.term>=0?' 정리':'')},{t:'할인 금액',a:won(r.amd),b:won(r.md)},{t:'할인 금액 + 재고 손실',a:won(r.aloss),b:won(r.loss)}]:[],
      cxp:pct(w+.5),wk:w,wmin:x0,move,setWk:e=>set({wk:+e.target.value}),read:{date:day(w,1)+' 주',inn:nf(p.total[w]),out:nf(p.sale[w]||0),now:nf(p.stock[w]||0),off:p.disc[w]?p.disc[w]+'% 할인 중':'정상가'},
      far:()=>set({near:false}),near:()=>set({near:true}),pF:String(!s.near),pN:String(s.near),fB:s.near?'transparent':'#1d2429',fC:s.near?'#1d2429':'#ffffff',nB:s.near?'#1d2429':'transparent',nC:s.near?'#ffffff':'#1d2429',
      moved:Object.keys(START).some(k=>s[k]!==START[k]),reset:()=>set({...START})};
  }
}
if(typeof module!=='undefined')module.exports={rule,calc,total,better,BASE,Flow};
