/*
   File:        hash.js
   Created:     2026-12-30 10:19, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: Browsers file rules by the tag, class, id or attribute their last part names, and test only the elements that have it
*/
// Browsers file rules by the tag, class, id or attribute their last part names, and test only the
// elements that have it. A last part that is only :is(a, b) is tested against every element on the
// page, so it is written out as two selectors here. The meaning stays the same.
const SEL=['is','where','not','has','any'];
const spec=(sel)=>{let a=0,b=0,c=0;for(const x of sel){if(x.type==='id')a++;else if(x.type==='class'||x.type==='attribute')b++;else if(x.type==='type'||x.type==='pseudo-element')c++;else if(x.type==='pseudo-class'){if(x.kind==='where')continue;if(SEL.includes(x.kind)&&x.selectors){const m=Math.max(...x.selectors.map(spec));a+=m>>20;b+=(m>>10)&1023;c+=m&1023}else b++}}return (a<<20)+(b<<10)+c};
const complex=(s)=>s.some((x)=>x.type==='combinator'&&x.value!=='pseudo-element');
const split=(sel)=>{let i=sel.length;while(i>0&&!(sel[i-1].type==='combinator'&&sel[i-1].value!=='pseudo-element'))i--;return [sel.slice(0,i),sel.slice(i)]};
function expand(sel){
  const [head,last]=split(sel);
  if(last.some((x)=>['id','class','type','attribute'].includes(x.type)))return [sel];
  const at=last.findIndex((x)=>x.type==='pseudo-class'&&x.kind==='is');
  if(at<0)return [sel];
  const args=last[at].selectors;
  if(args.length>120||args.some((s)=>complex(s)&&head.length)||args.some((s)=>s.some((x)=>x.type==='pseudo-element'||x.type==='nesting')))return [sel];
  const rest=[...last.slice(0,at),...last.slice(at+1)];
  // :is() counts as its heaviest part, so the lighter ones are given the missing weight
  const max=Math.max(...args.map(spec));
  const none=(o,n)=>Array.from({length:n},()=>({type:'pseudo-class',kind:'not',selectors:[[o]]}));
  const pad=(s)=>{const m=spec(s);if(m===max)return [];let a=(max>>20)-(m>>20),b=((max>>10)&1023)-((m>>10)&1023),c=(max&1023)-(m&1023);
    return a<0||b<0||c<0?null:[...none({type:'id',name:'_'},a),...none({type:'class',name:'_'},b),...none({type:'type',name:'_'},c)]};
  const pads=args.map(pad);
  if(pads.includes(null))return [sel];
  return args.flatMap((s,i)=>expand([...head,...s,...pads[i],...rest]));
}
module.exports={visitor:{Selector:(s)=>{const o=expand(s);return o.length>1||o[0]!==s?o:undefined}}};
