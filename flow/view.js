/* 틀(#tpl)에 값을 채우고, 달라진 부분만 화면에 반영한다. 막대를 끄는 동안 초점이 유지된다. */
const app=document.getElementById('app'),tpl=document.getElementById('tpl').content;
const get=(c,p)=>p.trim().split('.').reduce((o,k)=>o==null?o:o[k],c);
const fill=(s,c)=>s.replace(/\{\{([^}]*)\}\}/g,(m,p)=>get(c,p)??'');
const SVG='http://www.w3.org/2000/svg';
function make(node,c,into,looped){
  if(node.nodeType===3){into.append(fill(node.data,c));return}
  if(node.nodeType!==1)return;
  /* data-for="x of list": 목록 수만큼 이 요소를 되풀이한다 */
  const loop=!looped&&node.getAttribute('data-for');
  if(loop){const [as,list]=loop.split(' of ');for(const x of c[list])make(node,{...c,[as]:x},into,true);return}
  const tag=node.localName,val=a=>get(c,node.getAttribute(a).replace(/[{}]/g,''));
  if(tag==='sc-if'){if(val('value'))kids(node,c,into);return}
  const el=node.namespaceURI===SVG?document.createElementNS(SVG,tag):document.createElement(tag);el.on={};
  for(const a of node.attributes){
    if(a.name==='data-for')continue;
    if(/^on/i.test(a.name))el.on[a.name.slice(2).toLowerCase()]=val(a.name);
    else if(a.name==='aria-current'){if(val(a.name))el.setAttribute(a.name,val(a.name))}
    else el.setAttribute(a.name,fill(a.value,c));
  }
  kids(node,c,el);if(tag==='select')el.value=fill(node.getAttribute('value'),c);into.append(el);
}
function kids(node,c,into){for(const n of node.childNodes)make(n,c,into)}
function patch(a,b){
  const A=[...a.childNodes],B=[...b.childNodes];
  B.forEach((n,i)=>{const o=A[i];
    if(!o)a.append(n);
    else if(o.nodeType!==n.nodeType||o.nodeName!==n.nodeName||(o.id||'')!==(n.id||''))o.replaceWith(n);
    else if(o.nodeType===3){if(o.data!==n.data)o.data=n.data}
    else{for(const x of [...o.attributes])if(!n.hasAttribute(x.name))o.removeAttribute(x.name);
      for(const x of n.attributes)if(o.getAttribute(x.name)!==x.value)o.setAttribute(x.name,x.value);
      o.on=n.on;patch(o,n);if('value' in o&&n.hasAttribute('value'))o.value=n.getAttribute('value')}});
  A.slice(B.length).forEach(n=>n.remove());
}
for(const t of ['click','input','change','mousemove'])app.addEventListener(t,e=>{
  for(let el=e.target;el&&el!==app;el=el.parentNode)if(el.on&&el.on[t]){el.on[t]({target:e.target,currentTarget:el,clientX:e.clientX});return}});
/* 주소 뒤 #상품/화면 으로 바로 열 수 있다 */
const read=()=>{const [id,scr]=location.hash.slice(1).split('/');return {...(ITEMS.some(p=>p.id===id)&&{id}),...(STEP.some(s=>s[0]===scr)&&{scr})}};
/* 단계가 바뀌면 본문이 다음은 오른쪽, 이전은 왼쪽에서 들어온다. 상품이 바뀌면 처음부터 다시 들어온다 */
let was=null;
function turn(){
  const {scr,id}=flow?flow.state:{},i=STEP.findIndex(s=>s[0]===scr),now={i,id},from=was;was=now;
  if(!from||from.i===i)return;
  const d=from.id!==id||i>from.i?1:-1,m=app.querySelector('main'),top=app.querySelector('nav').getBoundingClientRect().top+scrollY-12;
  if(scrollY>top)scrollTo(0,top);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)m.animate([{opacity:0,transform:`translateX(${d*70}px)`},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.2,.7,.2,1)'});
}
const flow=new Flow(()=>{
  const f=document.createDocumentFragment();kids(tpl,flow.renderVals(),f);patch(app,f);
  turn();
  const h='#'+flow.state.id+'/'+flow.state.scr;if(location.hash!==h)history[flow.shown&&flow.shown!==flow.state.scr?'pushState':'replaceState'](null,'',h);flow.shown=flow.state.scr;
});
addEventListener('popstate',()=>{const o=read();flow.shown=o.scr||flow.shown;flow.setState(o)});
flow.setState(read());
