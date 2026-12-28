#!/usr/bin/env node
'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..','..');
const data=JSON.parse(fs.readFileSync(path.join(root,'gallery.json'),'utf8'));
const albums=data.albums||[];let errors=0;const ids=new Set();
for(const a of albums){
  if(!a.id||ids.has(a.id)){console.error('❌ album id duplicato/mancante',a.id);errors++;}
  ids.add(a.id);
  if(!['draft','review','published'].includes(a.status)){console.error('❌ status',a.id,a.status);errors++;}
  if((a.photos||[]).length>12){console.error('❌ più di 12 foto',a.id);errors++;}
  if(a.status==='published'&&a.consent_verified!==true){console.error('❌ pubblicato senza consenso',a.id);errors++;}
  if(a.cover_photo_id&&!(a.photos||[]).some(p=>p.id===a.cover_photo_id)){console.error('❌ cover inesistente',a.id);errors++;}
  for(const p of a.photos||[]){
    for(const src of [p.src,p.thumb].filter(Boolean)){
      if(/^https:\/\/raw\.githubusercontent\.com\/yokohamacalcio\/yokohamacalcio\/gallery-media\/albums\//.test(src)) continue;
      if(/^https?:/.test(src)){console.error('❌ storage non dedicato',a.id,src);errors++;continue;}
      if(!fs.existsSync(path.join(root,src))){console.error('❌ foto locale mancante',a.id,src);errors++;}
    }
  }
}
const admin=fs.readFileSync(path.join(root,'js/admin-gallery.js'),'utf8');
for(const needle of ['gallery-media','image/webp','consent','published','review','draft','player_tags','cover_photo_id']){
  if(!admin.includes(needle)){console.error('❌ admin gallery manca',needle);errors++;}
}
console.log(errors?`❌ gallery: ${errors} problemi`:`✅ gallery: ${albums.length} album, storage dedicato, consenso e moderazione ok`);
process.exit(errors?1:0);
