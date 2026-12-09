/*
 * Sample the central face-up brilliant from the approved 3.3 mm, T56
 * creation visual. Also produce the two alternate gold finishes from exactly
 * the same frame and highlights. Run from project root.
 *
 * The local U,V frame follows the band. Landmark coordinates are measured
 * in the 1086 px square, whose origin is (122,0) in the initial 1448 px view.
 */
import {mkdir} from 'node:fs/promises';
import sharp from 'sharp';
import {trilogyGold as colours} from '../lib/orbit/trilogy-gold.ts';

const folder = 'public/images/demi-tour/hand-v3';
const crowns = 'public/images/demi-tour/crowns';
await mkdir(crowns, {recursive:true});
const path = metal => folder + '/33-56-' + metal + '.webp';
const yellow = await sharp('scripts/assets/approved-demi-tour-worn.webp').ensureAlpha().raw().toBuffer({resolveWithObject:true});
const W = 1086;
if(yellow.info.width!==W || yellow.info.height!==W) throw Error('Unexpected worn reference dimensions');
const angle = 19.8 * Math.PI/180, c = Math.cos(angle), s = Math.sin(angle);
function source(u,v) {return [441 + c*(u-220) - s*(v-60), 515 + s*(u-220) + c*(v-60)];}
function local(x,y) {return [220 + c*(x-441) + s*(y-515), 60 - s*(x-441) + c*(y-515)];}
const clamp = x => Math.max(0,Math.min(1,x));
const smooth = x => clamp(x)**2*(3-2*clamp(x));
const byte = x => Math.round(Math.max(0,Math.min(255,x)));
const image = yellow.data;
function sample(u,v) {
 const [cx,cy] = source(u,v), x = cx-.5, y = cy-.5;
 const i = Math.floor(x), j = Math.floor(y), a = x-i, b = y-j;
 const k = (i + W*j)*4;
 return [0,1,2].map(h=> {
  const p = k+h;
  return (1-b)*(image[p]*(1-a) + image[p+4]*a) + b*(image[p+4*W]*(1-a) + image[p+4*W+4]*a);
 });
}

// Rounded ends of the fourteen claws. Include their narrow roots, which
// are visible between pairs of crowns, and the shoulders on either side.
const prongs = [
 [38,39,7,10],[37,80,9,11],
 [89,32,11,11],[87,74,11,11],
 [154,29,10.8,10.3],[153,72,11,10.6],
 [228,27,11.3,10.8],[228,70,11.3,11.6],
 [301,28,10.9,10.9],[301,71,11,11.8],
 [368,32,10.7,11.4],[368,74,11,12.1],
 [419,34,7.5,7],[417,86,7.7,10],
];
// Additional contours follow the exposed portions of the rail placed
// just above and below the gems. The diamond discs protect their edges.
const top = [[23,88],[29,68],[31,39],[36,30],[60,25],[87,23],[98,23],[105,27],
 [135,21],[155,22],[168,23],[190,17],[215,20],[228,20],[240,20],
 [263,17],[283,21],[301,21],[315,21],[332,19],[355,23],[378,24],[397,25],[412,28],[422,28],[426,34]];
const bottom = [[23,101],[28,103],[42,96],[56,95],[70,92],[86,89],[97,90],[110,88],
 [123,90],[140,87],[157,85],[173,85],[190,87],[208,84],[227,84],[240,82],[261,87],
 [280,83],[301,84],[318,84],[331,88],[351,86],[366,90],[380,88],[393,93],[406,95],[417,96],[424,90],[426,36]];
const stones = [
 [63,58,26.5,35.5],[123,54,34,35.8],[191.5,51.5,36.0,35.8],
 [263,51,35.7,35.8],[333.5,52.5,34.8,35.6],[395.6,57.6,27,35.7]
];
function interpolate(line, u) {
 let i=1;
 while(i+1<line.length && line[i][0]<u) i++;
 const [a,l]=line[i-1], [b,h]=line[i];
 return l+(h-l)*clamp((u-a)/(b-a));
}
function distance(ellipses, u,v) {
 return Math.min(...ellipses.map(([x,y,a,b])=>(Math.hypot((u-x)/a,(v-y)/b)-1)*Math.min(a,b)));
}

// Reproject the centre-left crown, which presents an almost circular outline.
// For the few samples occluded by claws at the girdle, use the closest clean
// facet at the same radius, clocked by exact multiples of a brilliant's octant.
const size=128, tex=Buffer.alloc(4*size*size);
for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
 const dx=(x+.5)*2/size-1,dy=(y+.5)*2/size-1;
 const radius=Math.hypot(dx,dy), k=4*(x+y*size);
 const r=Math.min(.975,radius),phase=Math.atan2(dy,dx);
 let rgb=[], trust=0;
 for(const octant of [0,4,2,6,1,7,3,5]) {
  const a=phase+octant*Math.PI/4, u=191.5+35*r*Math.cos(a),v=51.5+35*r*Math.sin(a);
  const available=smooth((distance(prongs,u,v)-.4)/1.8);
  if(available>trust){
   rgb=sample(u,v);trust=available;
  }
  if(available===1)break;
 }
 for(let j=0;j<3;j++)tex[k+j]=byte(rgb[j]??230);
 // Extend the edge just beyond the UV disc to avoid sampling transparent
 // black in the mipmaps. Geometry itself clips the projected texture.
 tex[k+3] = 255;
}
await sharp(tex,{raw:{width:size,height:size,channels:4}}).webp({lossless:true}).toFile(crowns+'/porte.webp');

// Only metal is recoloured. Strong white reflections stay white, the
// calibrated solitaire curves preserve the highlights and the dark flags.
const levels = colours.yellow.map((_,i)=>i);
const variants = ['white','rose'].map(metal=>({
 metal,pixels:Buffer.from(image),
 channels:[0,1,2].map(h=>levels.map((v,i)=>[v,colours[metal][i][h]]))
}));
for(let y=411;y<628;y++)for(let x=228;x<661;x++) {
 const [u,v]=local(x+.5,y+.5);
 if(u<20||u>430||v<12||v>105)continue;
 const k=4*(x+y*W),r=image[k],g=image[k+1],b=image[k+2];
 const edge=Math.min(u-23,426-u,v-interpolate(top,u),interpolate(bottom,u)-v);
 const rail=smooth((edge+1.2)/3.6)*smooth((u-19)/18)*smooth((distance(stones,u,v)+1.5)/2.2);
 const claw=smooth((1.4-distance(prongs,u,v))/2.6);
 const coverage=Math.max(claw,rail)*smooth((r-b-3)/20);
 if(!coverage)continue;
 const level=.213*r+.715*g+.072*b;
 for(const {pixels,channels} of variants)for(let z=0;z<3;z++) {
  const target=interpolate(channels[z],level);
  pixels[k+z]=byte(image[k+z]+(target-image[k+z])*coverage);
 }
}
for(const {metal,pixels} of [{metal:'yellow',pixels:image},...variants])
 await sharp(pixels,{raw:{width:W,height:W,channels:4}}).removeAlpha().webp({quality:95,smartSubsample:true,effort:3}).toFile(path(metal));
