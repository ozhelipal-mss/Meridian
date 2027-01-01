/*
   File:        nav.js
   Created:     2026-12-30 07:29, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: Makes the icons of the menus from nav.txt and pages.txt
*/
const hue=require('./hue');const fs=require('fs');const [,,mods,out]=process.argv;const L=__dirname+'/node_modules/lucide-static/icons/';
const g=n=>{const p=L+n+'.svg';if(!fs.existsSync(p)){console.log('NO GLYPH',n);process.exitCode=1;return''}
return 'url("data:image/svg+xml,'+fs.readFileSync(p,'utf8').replace(/<!--.*?-->/gs,'').replace(/\s+class="[^"]*"/,'').replace(/\s*\n\s*/g,' ').replace(/> </g,'><').replace(/ (width|height)="24"/g,'').replace('stroke-width="2"','stroke-width="1.75"').replace('currentColor','#000').trim().replace(/"/g,"'").replace(/#/g,'%23').replace(/</g,'%3C').replace(/>/g,'%3E')+'")'};
const map=Object.fromEntries(fs.readFileSync(__dirname+'/nav.txt','utf8').trim().split(/\s+/).map(x=>x.split('=')));
const miss=fs.readdirSync(mods).filter(d=>fs.existsSync(mods+'/'+d+'/module.info')&&!map[d]);if(miss.length)console.log('unmapped',miss);
const by={};for(const k in map)(by[map[k]]??=[]).push(k);let c='/* Module and control icons: Lucide, ISC License */\nhtml{--i-dot:'+g('dot')+';--i-search:'+g('search')+';--m-globe:'+require('./globe').still+';--m-globe-live:'+require('./globe').live+'}\n';
for(const i in by)c+=`${by[i].map(m=>`#sidebar ul.sub>li>a[href*="/${m}/"],.m-palette li>a[href*="/${m}/"]`).join(',')}{--i:${g(i)};--hc:var(--c-${hue(i)}-2)}\n`;
const chue={webmin:'teal',system:'blue',servers:'violet',other:'orange',net:'green',hardware:'amber',cluster:'pink',unused:'indigo',usermin:'teal',login:'pink',mail:'blue',apps:'violet',others:'orange',info:'blue',syslet:'indigo',cat_dnsreg:'green',cat_create:'teal',cat_links:'blue',cat_webmin:'teal',cat_objects:'violet',cat_backup:'amber'};const cat={webmin:'settings',system:'monitor-cog',servers:'server',other:'wrench',net:'network',hardware:'cpu',cluster:'boxes',unused:'package-open',usermin:'settings',login:'user-round',mail:'mail',apps:'blocks',others:'wrench',info:'info',syslet:'puzzle',cat_dnsreg:'badge-check',cat_create:'circle-plus',cat_links:'link',cat_webmin:'settings',cat_objects:'blocks',cat_backup:'archive-restore','':'dot'};delete cat[''];
for(const k in cat)c+=`#sidebar a[href="#${k}"]>i{--i:${g(cat[k])};--hc:var(--c-${chue[k]}-2)}\n`;
/* Virtualmin's menu: single links by address, groups by name */
c+=`#sidebar .navigation_module_trigger>i{--i:${g('layout-grid')}}\n#sidebar .navigation_module_trigger[href*="refresh"]>i{--i:${g('refresh-cw')}}\n`;
const vm=[['/virtual-server/','globe','blue'],['/virtual-server/domain_form.cgi','circle-plus','teal'],['domain_form.cgi?add1','git-branch-plus','teal'],['domain_form.cgi?to=','forward','teal'],['summary_domain.cgi','info','blue'],['/domain_health.cgi','heart-pulse','rose'],['edit_domain.cgi','sliders-horizontal','violet'],['list_users.cgi','users-round','pink'],['list_databases.cgi','database','indigo'],['list_scripts.cgi','blocks','orange'],['/filemin/','folder-open','amber'],['/virtual-server/index.cgi','list','blue'],['/virtual-server/list_domains.cgi','list','blue'],['sysinfo.cgi','gauge','teal'],['/xterm/','square-terminal','green'],['/shell/','square-terminal','green']];
for(const [u,i,h] of vm)c+=`#sidebar .navigation_module_trigger[href*="${u}"]>i{--i:${g(i)};--hc:var(--c-${h}-2)}\n`;
// Single pages, from pages.txt. A link in the top level of a menu also takes the colour of its icon
const pg=fs.readFileSync(__dirname+'/pages.txt','utf8').replace(/^# .*$/gm,'').trim().split(/\s+/).map(x=>{const n=x.lastIndexOf('=');return[x.slice(0,n),x.slice(n+1)]});const pi={};for(const [u,i] of pg)(pi[i]??=[]).push(u);
for(const i in pi){const at=pi[i].map(u=>`[href*="/${u}"]`).join(',');c+=`#sidebar ul.sub>li>a:is(${at}),.m-palette li>a:is(${at}){--i:${g(i)}}\n#sidebar .navigation_module_trigger:is(${at})>i{--i:${g(i)};--hc:var(--c-${hue(i)}-2)}\n`}
c+=`#sidebar .navigation_module_trigger[href$="/changepass/"]>i{--i:${g('key-round')};--hc:var(--c-rose-2)}\n#sidebar .navigation_module_trigger[href*="/filter/?"]>i{--i:${g('funnel')};--hc:var(--c-rose-2)}\n`;
c+=`#sidebar .navigation_module_trigger[href*="sysinfo.cgi"]>i.fa-user-circle{--i:${g('circle-user-round')};--hc:var(--c-teal-2)}\n`;
const vc={cat_server:['server-cog','violet'],cat_services:['server-cog','violet'],cat_admin:['user-cog','pink'],cat_dns:['signpost','green'],cat_web:['globe','blue'],cat_mail:['mail','pink'],cat_logs:['chart-spline','blue'],cat_delete:['power-off','rose'],cat_backup:['archive-restore','amber'],global_setting:['settings','teal'],global_custom:['paintbrush','orange'],global_ip:['network','green'],global_email:['mail','pink'],global_check:['shield-check','rose'],global_add:['circle-plus','teal'],global_backup:['archive-restore','amber']};
for(const k in vc)c+=`#sidebar a[href="#${k}"]>i{--i:${g(vc[k][0])};--hc:var(--c-${vc[k][1]}-2)}\n`;
const ctl={help:'circle-question-mark',menu:'menu',dark:'sun-moon',terminal:'square-terminal',favorites:'star',bell:'bell',options:'palette',user:'user-cog',logout:'log-out',dash:'gauge'};
for(const k in ctl)c+=`.m-i-${k}{--i:${g(ctl[k])}}\n`;c+='.m-i-search{--i:var(--i-search)}\n';
// The icon beside a page's title, and the two colours the page takes from its module
for(const i in by){const at=by[i].map(m=>`[data-mod="${m}"]`).join(',');c+=`.m-chip:is(${at}){--i:${g(i)}}\n`}
const hs={};for(const k in map)(hs[hue(map[k])]??=[]).push(k);for(const h in hs)c+=`:is(${hs[h].map(m=>`[data-m-mod="${m}"]`).join(',')}){--pc1:var(--c-${h}-1);--pc2:var(--c-${h}-2)}\n`;
c+=`html{--i-care:${g('triangle-alert')};--i-blocks:${g('blocks')};--i-lock:${g('lock')};--i-folder:${g('folder')};--i-date:${g('calendar-days')};--i-time:${g('clock')};--i-users:${g('users-round')};--i-steps:${g('footprints')};--i-page:${g('file-text')};--i-hit:${g('mouse-pointer-click')};--i-down:${g('cloud-download')};--i-save:${g('download')};--i-table:${g('table-2')};--i-refresh:${g('refresh-cw')};--i-stats:${g('chart-spline')}}\n`;
for(const x of ['server','cpu','memory-stick','hard-drive','terminal','shield-check','circuit-board','barcode','clock','user','globe','package','activity','folder','info','heart-pulse','download','compass','star','mail','mail-warning','archive','truck','gauge','triangle-alert','key-round'])c+=`.m-g-${x}{--i:${g(x)};--c1:var(--c-${hue(x)}-1);--c2:var(--c-${hue(x)}-2)}\n`;
fs.appendFileSync(out,c);console.log(Object.keys(map).length,'modules')
