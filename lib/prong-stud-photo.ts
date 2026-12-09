import {fillMartiniStudio} from "./martini-backdrop";
import roundFaceHeights from "../public/images/prong-studs/round/calibration.json";
import emeraldFaceHeights from "../public/images/prong-studs/emerald/calibration.json";
import princessFaceHeights from "../public/images/prong-studs/princess/calibration.json";
import asscherFaceHeights from "../public/images/prong-studs/asscher/calibration.json";
import radiantFaceHeights from "../public/images/prong-studs/radiant/calibration.json";
import cushionFaceHeights from "../public/images/prong-studs/cushion/calibration.json";
import heartFaceHeights from "../public/images/prong-studs/heart/calibration.json";
import ovalFaceHeights from "../public/images/prong-studs/oval/calibration.json";
import pearFaceHeights from "../public/images/prong-studs/pear/calibration.json";
import marquiseFaceHeights from "../public/images/prong-studs/marquise/calibration.json";

const faceHeights: Record<string, Record<string, number>> = {
  round: roundFaceHeights,
  emerald: emeraldFaceHeights,
  princess: princessFaceHeights,
  asscher: asscherFaceHeights,
  radiant: radiantFaceHeights,
  cushion: cushionFaceHeights,
  heart: heartFaceHeights,
  oval: ovalFaceHeights,
  pear: pearFaceHeights,
  marquise: marquiseFaceHeights,
};
const images = new Map<string,Promise<HTMLImageElement>>();

function imageAt(url:string) {
  let promise = images.get(url);
  if (!promise) {
    promise = new Promise<HTMLImageElement>((resolve,reject)=>{
      const image = new Image();
      image.onload = ()=>resolve(image);
      image.onerror = ()=>{images.delete(url);reject(new Error("Stud photograph unavailable"));};
      image.src = url;
    });
    images.set(url,promise);
  }
  return promise;
}

// The fixed studio and ear cameras use one pixel scale. The revised cutouts
// include the full tip guards, so use the measured height of the mounted face.
export async function renderProngStud(url:string) {
  const [sprite,selection]=url.split("#prong-stud/");
  const [view,weight,gold]=selection.split("/");
  const cut=sprite.slice("/images/prong-studs/".length).split("/")[0];
  const worn=view==="worn";
  const overlay = gold !== "white" ? sprite.replace("/face.avif", `/${gold}-metal.avif`) : null;
  const [face, metal, ear] = await Promise.all([
    imageAt(sprite), overlay ? imageAt(overlay) : null,
    worn ? imageAt("/images/prong-studs/ear.webp") : null,
  ]);
  let mounted: CanvasImageSource = face;
  if (metal) {
    const layer = document.createElement("canvas");
    layer.width = face.naturalWidth;
    layer.height = face.naturalHeight;
    const brush = layer.getContext("2d");
    if (!brush) throw new Error("Stud colour composition unavailable");
    brush.drawImage(face, 0, 0);
    brush.globalCompositeOperation = "source-atop";
    brush.drawImage(metal, 0, 0);
    mounted = layer;
  }
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=720;
  const ctx=canvas.getContext("2d");
  if(!ctx) throw new Error("Stud composition unavailable");
  if(ear)ctx.drawImage(ear,0,0,720,720);
  else fillMartiniStudio(ctx,720,720);
  const height=faceHeights[cut][weight]*(worn?10.9:37);
  const width=height*face.naturalWidth/face.naturalHeight;
  const x=worn?278:360, y=worn?512:358;
  ctx.imageSmoothingQuality="high";
  ctx.shadowColor=worn?"rgba(72,35,15,.38)":"rgba(81,68,51,.19)";
  ctx.shadowBlur=worn?2.5:5;ctx.shadowOffsetY=worn?2:4;
  ctx.drawImage(mounted,x-width/2,y-height/2,width,height);
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Stud image unavailable")),"image/webp",.94));
}
