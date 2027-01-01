/*
   File:        world.js
   Created:     2026-12-30 09:14, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: Makes the dotted world map: one dot every few degrees of land, grouped by country
*/
// Needs: npm install --no-save topojson-client@3 d3-geo@3 i18n-iso-countries@7 world-atlas@2
// The dotted world: one dot every few degrees of land, grouped by country (Natural Earth through world-atlas, public domain)
const t=require('topojson-client'),d=require('d3-geo'),iso=require('i18n-iso-countries');const w=require('world-atlas/countries-50m.json');
const fc=t.feature(w,w.objects.countries).features.filter(f=>f.id!=='010');const W=1000,H=476,P=d.geoNaturalEarth1().fitExtent([[6,4],[W-6,H+66]],{type:'Sphere'});
const out={},step=8.4;const bb=fc.map(f=>[f,d.geoBounds(f)]);
for(let r=0,y=8;y<H-4;y+=step*.866,r++)for(let x=6+(r%2?step/2:0);x<W-4;x+=step){const ll=P.invert([x,y]);if(!ll||Math.abs(ll[0])>180||ll[1]<-57)continue;const back=P(ll);if(Math.hypot(back[0]-x,back[1]-y)>1)continue;for(const [f,b] of bb){if(ll[1]<b[0][1]-1||ll[1]>b[1][1]+1)continue;if(d.geoContains(f,ll)){const a=(iso.numericToAlpha2(f.id)||(f.properties.name==='Kosovo'?'XK':'')).toLowerCase();if(a)(out[a]??=[]).push([Math.round(x),Math.round(y)]);break}}}
let n=0,add=0;for(const f of fc){const a=(iso.numericToAlpha2(f.id)||(f.properties.name==='Kosovo'?'XK':'')).toLowerCase();if(a&&!out[a]){const c=P(d.geoCentroid(f));if(c[1]<H){out[a]=[c.map(Math.round)];add++}}}
const s={};for(const k of Object.keys(out).sort()){n+=out[k].length;s[k]=out[k].map(p=>p.join(' ')).join(',')}
const j=JSON.stringify(s);require('fs').writeFileSync('world.json',j);console.log(Object.keys(s).length,n,'dots',add,'tiny',j.length,'bytes');
