import {inflateLargeModel} from "./inflate-large-model";
import {pairedModelKey, type PairedKind, type PairedScope} from '../paired-settings';
import {loadCrownImage} from '../ring-studio/crown';
import {setCrownPhoto} from './model';
import {assemblePaired, readPairedArchive, type PairedArchive, type PairedMounting} from './paired-mesh';

export type {PairedMounting} from './paired-mesh';

let archive: Promise<PairedArchive> | undefined;
const crowns = new Map<string, Promise<ImageData>>();

function loadArchive() {
  if (!archive) {
    // A site-relative asset works in both the browser bundle and the preview.
    const url = '/models/paired-jewellery-v1.bin?v=atelier-2225-galbe-10-formes';
    archive = fetch(url).then(async response => {
      if (!response.ok) throw new Error(`Paired model archive ${url} returned HTTP ${response.status}`);
      const data = new Uint8Array(await response.arrayBuffer());
      const decoded = data[0] === 0x1f && data[1] === 0x8b ? await inflateLargeModel(data) : data;
      return readPairedArchive(new DataView(decoded.buffer, decoded.byteOffset, decoded.byteLength));
    }).catch(error => { archive = undefined; throw error; });
  }
  return archive;
}

function crownFor(cut: string, rotation: number) {
  const key = `${cut}/${rotation}`;
  let pending = crowns.get(key);
  if (!pending) {
    pending = loadCrownImage(`/images/prong-studs/${cut}/crown.webp?v=panier-4`).then(source => {
      if (!source) throw new Error(`Diamond crown unavailable for ${cut}`);
      if (!rotation) return source;
      // On east–west bracelets the diamond and its photographic facets rotate together.
      if (rotation !== -90) throw new Error('Unsupported crown orientation');
      const rotated = new ImageData(source.height, source.width);
      for (let y=0; y<source.height; y++) for (let x=0; x<source.width; x++) {
        const from = 4*(y*source.width+x);
        const to = 4*((source.width-1-x)*source.height+y);
        rotated.data[to] = source.data[from];
        rotated.data[to+1] = source.data[from+1];
        rotated.data[to+2] = source.data[from+2];
        rotated.data[to+3] = source.data[from+3];
      }
      return rotated;
    }).catch(error => { crowns.delete(key); throw error; });
    crowns.set(key,pending);
  }
  return pending;
}

let prongs:Promise<PairedArchive>|undefined;
function loadProngs(){
  return prongs ??= fetch('/models/bracelet-prong-studio.bin?v=hd-1').then(async r=>{
    if(!r.ok) throw Error('Bracelet model unavailable');
    const raw=new Uint8Array(await r.arrayBuffer());
    const data=raw[0]===31?await inflateLargeModel(raw):raw;
    return readPairedArchive(new DataView(data.buffer,data.byteOffset,data.byteLength));
  }).catch(e=>{prongs=undefined;throw e});
}

export async function loadPairedMounting(url: string, scope: PairedScope = 'macro'): Promise<PairedMounting> {
  const key = pairedModelKey(url);
  if (!key) throw new Error('Unknown paired model');
  const source = key.includes("/prong/")? await loadProngs() : await loadArchive();
  const piece = source.header.models[key];
  if (!piece) throw new Error('Unknown paired model');
  const [kind,,cut] = key.split('/');
  const photo = await crownFor(cut,piece.r);
  const model = assemblePaired(source,piece,kind as PairedKind,scope);
  setCrownPhoto(model,photo,source.geom(piece.g[0][0]).f.length,'xy',.72);
  return model;
}
