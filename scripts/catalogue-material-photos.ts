import {products} from "../lib/catalog";
import {galleryPhoto, galleryAngles} from "../lib/gallery";

const colours = ["yellow","white","rose"];
const records = new Map();
for (const p of products) {
  for (const weight of [null,...(p.ct ?? [])]) for (const [idx,angle] of galleryAngles.entries()) {
    const urls = colours.map(gold => galleryPhoto(p.id, gold, angle, weight));
    const files = urls.map(url => url.split(/[?#]/)[0]);
    const id = urls[0].split("#finish/")[1]?.split("/")[0] ?? p.id;
    const legacy = files[0] === "/images/"+id+".webp" || files[0] === "/images/gallery/"+id+"/yellow-"+angle+".webp";
    if (!records.has(files[0])) records.set(files[0], {id,angle,idx,legacy,files});
  }
}
for (const cut of new Set(products.map(p => p.cut))) {
  const files = colours.map(gold => "/images/calibres/"+cut+"-"+gold+".webp");
  records.set(files[0], {id:cut+"-calibre", angle:"front", idx:0, legacy:false, files});
}
process.stdout.write(JSON.stringify([...records.values()]));
