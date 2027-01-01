/*
   File:        globe.js
   Created:     2026-12-30 07:29, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: The sign-in globe: orthographic meridians and parallels, prime meridian in marigold
*/
const R=480,C=500,f=n=>+n.toFixed(1);let e='';
for(let l=-75;l<=75;l+=15){const y=C-R*Math.sin(l*Math.PI/180),x=R*Math.cos(l*Math.PI/180);e+=`<path d='M${f(C-x)} ${f(y)}H${f(C+x)}'${l?'':" stroke-opacity='.6'"}/>`}
let t='';for(let a=-60;a<=60;a+=3){const s=Math.sin(a*Math.PI/180),c=Math.cos(a*Math.PI/180),r2=a%15?R+8:R+16;t+=`M${f(C+(R+2)*s)} ${f(C-(R+2)*c)}L${f(C+r2*s)} ${f(C-r2*c)}`}
const rx=l=>f(Math.abs(R*Math.sin(l*Math.PI/180)));
/* A turning wire globe: every meridian moves on by 15 degrees, so the loop has no seam */
const mer=live=>{let m='';for(let l=0;l<180;l+=15)m+=`<ellipse cx='${C}' cy='${C}' rx='${rx(l)}' ry='${R}'>${live?`<animate attributeName='rx' values='${[0,3,6,9,12,15].map(d=>rx(l+d)).join(';')}' dur='14s' repeatCount='indefinite'/>`:''}</ellipse>`;return m};
const make=live=>"url(\"data:image/svg+xml,"+(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 -40 1000 1040' fill='none' stroke='#fff' stroke-opacity='.3' stroke-width='1.2'><circle cx='${C}' cy='${C}' r='${R}' stroke-opacity='.65' stroke-width='1.6'/>${mer(live)}${e}<path d='${t}' stroke-opacity='.6'/><path d='M${C} -18V1000' stroke='#f5b335' stroke-opacity='1' stroke-width='3'/><circle cx='${C}' cy='-18' r='9' fill='#f5b335' stroke='none'/></svg>`).replace(/#/g,'%23').replace(/</g,'%3C').replace(/>/g,'%3E')+"\")";

module.exports={still:make(false),live:make(true)};
