/*
   File:        build.js
   Created:     2026-12-30 07:29, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: Makes the small versions of the style sheets and scripts, and the icons
*/
const fs=require('fs'),z=require('zlib'),{transform}=require('lightningcss');const {execFileSync}=require('child_process');const W=process.argv[2];if(!W){console.error('Usage: npm run build -- /path/to/webmin');process.exit(1)}
const N=require('path').join(__dirname,'..','unauthenticated/css')+'/';const run=(...a)=>execFileSync(process.execPath,a,{stdio:'inherit'});
run(__dirname+'/icons.js',W+'/images/shared',__dirname+'/icons.css');run(__dirname+'/nav.js',W,__dirname+'/icons.css');
const U={cyrillic:'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116','cyrillic-ext':'U+0460-0479,U+0480-048F,U+0492-049D,U+04A0-04AF,U+04B2-04FF,U+052F,U+20B4,U+2DFF,U+A69F'};
const src=fs.readFileSync(__dirname+'/node_modules/@fontsource-variable/inter/wght.css','utf8');let fonts='/*!\n * Inter (https://rsms.me/inter), SIL Open Font License 1.1, see unauthenticated/LICENSES/inter\n */\n';
for(const m of src.match(/@font-face \{[^}]*\}/g)){if(m.includes('inter-extra'))continue;fonts+=m.replace("'Inter Variable'","'InterLocal'").replace('./files/','../fonts/').replace("woff2-variations","woff2")+'\n'}
const bg=fs.readFileSync(__dirname+'/node_modules/@fontsource-variable/bricolage-grotesque/wght.css','utf8');for(const m of bg.match(/@font-face \{[^}]*\}/g)){if(m.includes('-extra-'))continue;fonts+=m.replace(/font-family: '[^']*'/,"font-family: 'BricolageLocal'").replace('./files/','../fonts/').replace('woff2-variations','woff2')+'\n'}
fonts=fonts.replace(' */',' * Bricolage Grotesque (https://github.com/ateliertriay/bricolage), SIL Open Font License 1.1, see unauthenticated/LICENSES/bricolage-grotesque\n */');fs.writeFileSync(N+'fonts-inter.src.css',fonts);fs.copyFileSync(__dirname+'/icons.css',N+'modern-icons.src.css');
for(const f of ['fonts-inter','modern','modern-shell','modern-pages','modern-motion','modern-icons','awstats','help','health','risk']){const s=fs.readFileSync(N+f+'.src.css');const banner=s.toString().match(/\/\*![\s\S]*?\*\//)[0];
const r=transform({filename:f,code:s,minify:true,targets:{chrome:111<<16,firefox:121<<16,safari:(16<<16)|(4<<8)}});r.code=transform({filename:f,code:r.code,minify:true,visitor:require('./hash').visitor}).code;if(r.warnings.length)console.log(f,r.warnings.map(w=>w.message));
const out=banner+r.code.toString().replace(/\/\*![\s\S]*?\*\//,'');fs.writeFileSync(N+f+'.min.css',out);const g=z.gzipSync(out,{level:9});fs.writeFileSync(N+f+'.min.css.gz',g);console.log(f,out.length,g.length)}

// Which forms and links are risky, from risks.txt: { "module/page.cgi": [ ">field=value", "<" ] }
const risks={};{let mods=[];for(const l of fs.readFileSync(__dirname+'/../extensions/risk/risks.txt','utf8').split('\n').slice(1)){let m;if((m=/^@ (.+)/.exec(l)))mods=m[1].trim().split(/\s+/);else if((m=/^([<>]) (\S+) \|/.exec(l)))for(const o of mods)for(const f of m[2].split(',')){const [p,q]=f.split('?');(risks[o+'/'+p]=risks[o+'/'+p]||[]).push(m[1]+(q||''))}}}
for(const f of ['modern','awstats','help','update','health','risk','login']){const js=fs.readFileSync(N+'../js/'+f+'.src.js','utf8').replace("'__RISKS__'",()=>JSON.stringify(risks));const m=require('esbuild').transformSync(js,{minify:true,target:'es2020',legalComments:'inline'}).code;fs.writeFileSync(N+'../js/'+f+'.min.js',m);fs.writeFileSync(N+'../js/'+f+'.min.js.gz',z.gzipSync(m,{level:9}));console.log(f+'.js',m.length)}
