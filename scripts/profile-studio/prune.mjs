// Superseded studio plates are still in the source for authoring.
import {readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import {products} from '../../lib/catalog.ts';
import {galleryPhoto} from '../../lib/gallery.ts';
const root=process.argv[2]||'dist/client',base=root+'/images';
for(const p of products.filter(p=>p.category==='pendant'||p.category==='pendanthalo')) for(const ct of p.ct) for(const gold of ['yellow','white','rose']){
 const plate=galleryPhoto(p.id,gold,'profile',ct);
 if(!plate.includes('#studio-profile/'))continue;
 const front=galleryPhoto(p.id,gold,'front',ct).split(/[?#]/)[0];
 const folder=path.dirname(root+front);
 for(const ext of ['avif','webp'])await rm(folder+'/'+gold+'-profile.'+ext,{force:true});
}
for(const folder of await readdir(base+'/bracelets-forza-18'))if(folder.includes('-chainprong')){
 const dir=base+'/bracelets-forza-18/'+folder;
 for(const file of await readdir(dir))if(/^(full|macro)-\d+\.webp$/.test(file))await rm(dir+'/'+file);
}
for(const folder of await readdir(base+'/bracelets-forza-18'))if(folder.includes('-chainprong')){
 for(const file of ['front.webp','profile.webp','threequarter.webp'])await rm(base+'/bracelets-forza-18/'+folder+'/'+file,{force:true});
}
for(const cut of await readdir(base+'/paired-jewellery/bracelet/halo')){
 await rm(base+'/paired-jewellery/bracelet/halo/'+cut+'/100/profile.webp',{force:true});
}

// Dedicated paired photos replace these delivery copies. Keep source plates for the workshop.
for(const file of await readdir(base+'/profiles-studio')){
 const bezel=/^(\w+-chainbezel)-(\d+)\.avif$/.exec(file);
 if(bezel && galleryPhoto(bezel[1],'yellow','profile',Number(bezel[2])/100).includes('#paired-gallery/'))await rm(base+'/profiles-studio/'+file,{force:true});
 const match=/^(\w+-chainhalo)-(\d+)\.avif$/.exec(file);
 if(match && galleryPhoto(match[1],'yellow','profile',Number(match[2])/100).endsWith('/yellow-profile-hd.avif'))
   await rm(base+'/profiles-studio/'+file,{force:true});
}
