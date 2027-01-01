/*
   File:        icons.js
   Created:     2026-12-30 07:29, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: Makes the icons of the modules from icons.txt and extra.txt
*/
const fs=require('fs');const [,,shared,out]=process.argv;const L=__dirname+'/node_modules/lucide-static/';
const map=Object.fromEntries(fs.readFileSync(__dirname+'/icons.txt','utf8').trim().split(/\s+/).map(x=>x.split('=')));
const names=fs.readdirSync(shared).map(f=>f.replace('.svg',''));
const miss=names.filter(n=>!map[n]),bad=Object.entries(map).filter(([k,v])=>!fs.existsSync(L+'icons/'+v+'.svg')||!names.includes(k));
if(miss.length||bad.length){console.log('missing',miss,'bad',bad);process.exit(1)}
const hue=require('./hue');for(const p of fs.readFileSync(__dirname+'/extra.txt','utf8').trim().split(/\s+/)){const[k,v]=p.split('=');names.push(k);map[k]=v}
const by={};for(const n of names)(by[map[n]]??=[]).push(n);
let css='/*!\n * Modern line icons for Webmin\'s shared icon set.\n * Glyphs: Lucide (https://lucide.dev), ISC License, see unauthenticated/LICENSES/lucide-icons\n */\n';
for(const [g,ns] of Object.entries(by)){let s=fs.readFileSync(L+'icons/'+g+'.svg','utf8').replace(/<!--.*?-->/gs,'').replace(/\s+class="[^"]*"/,'').replace(/\s*\n\s*/g,' ').replace(/> </g,'><').replace(/ (width|height)="24"/,'').replace(/ height="24"/,'').replace('stroke-width="2"','stroke-width="1.75"').replace('currentColor','#000').trim().replace(/"/g,"'").replace(/#/g,'%23').replace(/</g,'%3C').replace(/>/g,'%3E');
const at=ns.map(n=>`img[src*="${n.includes('/')?'/'+n:'/images/shared/'+n}.svg"]`).join(',');css+=ns.map(n=>`.icons-tiles.grayscaled a[data-m-i="${n}"]`).join(',')+`{--c1:var(--c-${hue(g)}-1);--c2:var(--c-${hue(g)}-2);--chip:var(--chip-on)}\n`;css+=at+`{--mi:url("data:image/svg+xml,${s}");--mi-bg:currentColor;--mi-pos:-999px}\n`}
fs.writeFileSync(out,css);console.log(names.length,'icons,',Object.keys(by).length,'glyphs,',css.length,'bytes');
