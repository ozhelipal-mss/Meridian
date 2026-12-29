const hue=require('./hue');const fs=require('fs');const [,,mods,out]=process.argv;const L=__dirname+'/node_modules/lucide-static/icons/';
const g=n=>{const p=L+n+'.svg';if(!fs.existsSync(p)){console.log('NO GLYPH',n);process.exitCode=1;return''}
return 'url("data:image/svg+xml,'+fs.readFileSync(p,'utf8').replace(/<!--.*?-->/gs,'').replace(/\s+class="[^"]*"/,'').replace(/\s*\n\s*/g,' ').replace(/> </g,'><').replace(/ (width|height)="24"/g,'').replace('stroke-width="2"','stroke-width="1.75"').replace('currentColor','#000').trim().replace(/"/g,"'").replace(/#/g,'%23').replace(/</g,'%3C').replace(/>/g,'%3E')+'")'};
const map=Object.fromEntries(fs.readFileSync(__dirname+'/nav.txt','utf8').trim().split(/\s+/).map(x=>x.split('=')));
const miss=fs.readdirSync(mods).filter(d=>fs.existsSync(mods+'/'+d+'/module.info')&&!map[d]);if(miss.length)console.log('unmapped',miss);
const by={};for(const k in map)(by[map[k]]??=[]).push(k);let c='/* Module and control icons: Lucide, ISC License */\nhtml{--i-dot:'+g('dot')+';--i-search:'+g('search')+';--m-globe:'+require('./globe').still+';--m-globe-live:'+require('./globe').live+'}\n';
for(const i in by)c+=`:is(#sidebar ul.sub>li>a,.m-palette li>a):is(${by[i].map(m=>`[href*="/${m}/"]`).join(',')})${''}{--i:${g(i)};--hc:var(--c-${hue(i)}-2)}\n`;
const chue={webmin:'teal',system:'blue',servers:'violet',other:'orange',net:'green',hardware:'amber',cluster:'pink',unused:'indigo'};const cat={webmin:'settings',system:'monitor-cog',servers:'server',other:'wrench',net:'network',hardware:'cpu',cluster:'boxes',unused:'package-open','':'dot'};delete cat[''];
for(const k in cat)c+=`#sidebar a[href="#${k}"]>i{--i:${g(cat[k])};--hc:var(--c-${chue[k]}-2)}\n`;
c+=`#sidebar .navigation_module_trigger>i{--i:${g('refresh-cw')}}\n`;
const ctl={menu:'menu',dark:'sun-moon',terminal:'square-terminal',favorites:'star',bell:'bell',options:'palette',user:'user-cog',logout:'log-out',dash:'gauge'};
for(const k in ctl)c+=`.m-i-${k}{--i:${g(ctl[k])}}\n`;c+='.m-i-search{--i:var(--i-search)}\n';
// The icon beside a page's title, and the two colours the page takes from its module
for(const i in by){const at=by[i].map(m=>`[data-mod="${m}"]`).join(',');c+=`.m-chip:is(${at}){--i:${g(i)}}\n`}
const hs={};for(const k in map)(hs[hue(map[k])]??=[]).push(k);for(const h in hs)c+=`:is(${hs[h].map(m=>`[data-m-mod="${m}"]`).join(',')}){--pc1:var(--c-${h}-1);--pc2:var(--c-${h}-2)}\n`;
c+=`html{--i-blocks:${g('blocks')};--i-lock:${g('lock')};--i-folder:${g('folder')};--i-date:${g('calendar-days')};--i-time:${g('clock')};--i-users:${g('users-round')};--i-steps:${g('footprints')};--i-page:${g('file-text')};--i-hit:${g('mouse-pointer-click')};--i-down:${g('cloud-download')};--i-save:${g('download')};--i-table:${g('table-2')};--i-refresh:${g('refresh-cw')};--i-stats:${g('chart-spline')}}\n`;
for(const x of ['server','cpu','memory-stick','hard-drive','terminal','shield-check','circuit-board','barcode','clock','user','globe','package','activity','folder','info'])c+=`.m-g-${x}{--i:${g(x)};--c1:var(--c-${hue(x)}-1);--c2:var(--c-${hue(x)}-2)}\n`;
fs.appendFileSync(out,c);console.log(Object.keys(map).length,'modules')
