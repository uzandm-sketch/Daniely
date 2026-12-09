import {roomReflection} from "./room-reflection";
import {shadeSolitaireGold} from "./solitaire-profile-light";
import {studioPolish} from "./studio-polish";
import {bandPolish} from "./demi-tour-polish";
import {engravedLuminance} from "./engraving";
import {shadeHalo} from "./halo-finish";
import {bandCrownFilter} from "./band-crown";
import {fit} from "./framing";
import {diamondOptics,type DiamondTone} from "./gem-optics";
import {type Mounting, type OrbitRenderer} from "./model";

// A depth-buffered renderer for phones and browsers that disable WebGL.
export function createSoftware(ctx: CanvasRenderingContext2D, room: HTMLImageElement | Pick<ImageData,"data"|"width"|"height">, palette: Uint8Array, studioCrownMix?: number, studioMetal?: typeof import("./studio-polish").studioPolish, tone?:DiamondTone, solitaireFinish:boolean|"bezel"=false): OrbitRenderer & {stoneMask(): Uint8Array; surfaceDepth(): Float32Array} {
  let lightCanvas: HTMLCanvasElement | undefined;
  let light: Uint8ClampedArray;
  const w="data" in room ? room.width : room.naturalWidth;
  const h="data" in room ? room.height : room.naturalHeight;
  if ("data" in room) light=room.data;
  else {
    lightCanvas=document.createElement("canvas");
    lightCanvas.width=w; lightCanvas.height=h;
    const lightCtx=lightCanvas.getContext("2d")!;
    lightCtx.drawImage(room,0,0);
    light=lightCtx.getImageData(0,0,w,h).data;
  }
  const finalWidth=ctx.canvas.width;
  let width=finalWidth;
  let framing=fit;
  let frame=ctx.createImageData(width,width);
  let depth=new Float32Array(width*width);
  let visibleFacet=new Int32Array(width*width);
  let gemTop=width,gemBottom=0,gemLeft=width,gemRight=0;
  let optics:ReturnType<typeof diamondOptics>;
  const metalColour = new Float32Array(3);
  const gemColour = new Float32Array(3);
  let model: Mounting, surface=new Float32Array(), facets=new Float32Array();
  function sample(x:number,y:number,z:number) {
    const u=Math.min(w-1,Math.max(0,Math.floor((.5+Math.atan2(x,y)/(2*Math.PI))*w)));
    const v=Math.min(h-1,Math.floor(Math.acos(Math.min(1,Math.max(-1,z)))*h/Math.PI));
    return light[(v*w+u)*4];
  }
  const reflectedRoom=roomReflection(light,w,h);
  function project(vertices:Float32Array,out:Float32Array,b:Float32Array,gem:boolean) {
    const vx=b[6],vy=b[7],vz=b[8],scale=width*framing.scale/34;
    for(let i=0,j=0;i<vertices.length;i+=6,j+=4) {
      const x=vertices[i], y=vertices[i+1], z=vertices[i+2]-3.3;
      const nx=vertices[i+3],ny=vertices[i+4],nz=vertices[i+5];
      const d=vx*nx+vy*ny+vz*nz;
      out[j]=width*(.5+framing.x)+scale*(x*b[0]+y*b[1]+z*b[2]);
      out[j+1]=width*(.5+framing.y)-scale*(x*b[3]+y*b[4]+z*b[5]);
      out[j+2]=x*vx+y*vy+z*vz;
      if(!gem && !studioMetal && !model.bandShank)out[j+3]=sample(nx*2*d-vx,ny*2*d-vy,nz*2*d-vz);
    }
  }
  function triangle(p:Float32Array,a:number,b:number,c:number,colour:number,face:number,view:Float32Array,metalLight=studioMetal) {
    const na=a*6,nb=b*6,nc=c*6;
    a*=4;b*=4;c*=4;
    const ax=p[a],ay=p[a+1],bx=p[b],by=p[b+1],cx=p[c],cy=p[c+1];
    const dx1=bx-ax,dy1=by-ay,dx2=cx-ax,dy2=cy-ay;
    const area=dx1*dy2-dx2*dy1;
    if(Math.abs(area)<.008) return;
    const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),right=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),bottom=Math.min(width-1,Math.floor(Math.max(ay,by,cy)-.5));
    if(face>=0){gemLeft=Math.min(left,gemLeft);gemRight=Math.max(right,gemRight);gemTop=Math.min(top,gemTop);gemBottom=Math.max(bottom,gemBottom);}
    const db=dy2/area,dc=-dy1/area;
    const az=p[a+2],bz=p[b+2]-az,cz=p[c+2]-az,al=p[a+3],bl=p[b+3]-al,cl=p[c+3]-al;
    for(let y=top;y<=bottom;y++){
      let u=((left+.5-ax)*dy2-(y+.5-ay)*dx2)/area;
      let v=(dx1*(y+.5-ay)-dy1*(left+.5-ax))/area;
      for(let x=left,i=y*width+left;x<=right;x++,i++,u+=db,v+=dc) {
        if(u<0||v<0||u+v>1)continue;
        const z=az+u*bz+v*cz;
        if(z<depth[i])continue;
        depth[i]=z;
        if(face>=0){visibleFacet[i]=face;continue;}
        if(solitaireFinish) {
          shadeSolitaireGold(metalColour,colour,model.metal,na,nb,nc,u,v,view,solitaireFinish==="bezel");
          const light=.2126*metalColour[0]+.7152*metalColour[1]+.0722*metalColour[2];
          const delta=model.ringEngraving ? engravedLuminance(light,model.metal,na,nb,nc,u,v,view,model.engravingPlacement)-light : 0;
          for(let ch=0;ch<3;ch++)frame.data[i*4+ch]=metalColour[ch]+delta;
          frame.data[i*4+3]=255;
          continue;
        }
        let value=model.bandShank ? bandPolish(model.metal,na,nb,nc,u,v,view,model.bandShank) :
          metalLight ? metalLight(model.metal,na,nb,nc,u,v,view) : Math.round(al+u*bl+v*cl);
        if (model.clawPolishZ) {
          const mesh=model.metal, t=1-u-v;
          const height=t*mesh[na+2]+u*mesh[nb+2]+v*mesh[nc+2];
          if (height>model.clawPolishZ[0]) {
            const nx=t*mesh[na+3]+u*mesh[nb+3]+v*mesh[nc+3];
            const ny=t*mesh[na+4]+u*mesh[nb+4]+v*mesh[nc+4];
            const nz=t*mesh[na+5]+u*mesh[nb+5]+v*mesh[nc+5];
            const n=Math.hypot(nx,ny,nz)||1, toward=(nx*view[6]+ny*view[7]+nz*view[8])/n;
            const rx=2*toward*(nx*view[0]+ny*view[1]+nz*view[2])/n;
            const ry=-2*toward*(nx*view[3]+ny*view[4]+nz*view[5])/n, rz=2*toward*toward-1;
            const across=.89605*rx+.44395*ry, along=-.44395*rx+.89605*ry;
            const a=across+.30+.12*rz, b=across-.84+.13*rz, c=across-.16;
            const flag=(.66+.34*Math.max(0,1-along*along))*Math.exp(-a*a/.047);
            const lit=.54+.22*value/255+.22*Math.abs(toward)+.07*Math.exp(-c*c/.042);
            const reflection=255*Math.min(1,Math.max(.01,lit*(1-.985*flag)*(1-.56*Math.exp(-b*b/.021))));
            const k=Math.min(1,(height-model.clawPolishZ[0])/(model.clawPolishZ[1]-model.clawPolishZ[0]));
            value=Math.round(value+(reflection-value)*k*k*(3-2*k));
          }
        }
        const luminance = model.ringEngraving ? engravedLuminance(value,model.metal,na,nb,nc,u,v,view,model.engravingPlacement) : value;
        const l=Math.min(255,Math.max(0,luminance)),k=i*4,pi=(colour*256+l)*3;
        frame.data[k]=palette[pi];frame.data[k+1]=palette[pi+1];frame.data[k+2]=palette[pi+2];frame.data[k+3]=255;
      }
    }
  }
  // Trace only the visible part of the gemstone. Adjacent pixels on one facet
  // share a sample at interactive resolution; facet boundaries remain sharp.
  function shadeDiamond(b:Float32Array, step:number) {
    const scale=34/(width*framing.scale);
    const firstSeat=model.haloFaces?.[0];
    const bandFilter=model.haloCrown && firstSeat?.band
      ? bandCrownFilter(model.haloCrown,firstSeat,scale) : undefined;
    const crown=model.crown;
    const pendant=crown?.plane==="xz";
    const minZ=crown?.minViewZ ?? .86;
    const tilt=Math.max(0,Math.min(1,pendant ? (-b[7]-.10)/.88 : (b[8]-minZ)/(1-minZ)));
    const photoWeight=studioCrownMix ?? (pendant ? .94 : .96)*tilt*tilt*(3-2*tilt);
    for(let y=gemTop;y<=gemBottom;y+=step)for(let x=gemLeft;x<=gemRight;x+=step) {
      let lastFace=-1;
      for(let j=0;j<step&&y+j<width;j++)for(let k=0;k<step&&x+k<width;k++){
        const index=(y+j)*width+x+k,face=visibleFacet[index];if(face<0)continue;
        const u=(x+k+.5-width*(.5+framing.x))*scale,v=(width*(.5+framing.y)-y-j-.5)*scale,d=depth[index];
        if(face!==lastFace){
          optics(u*b[0]+v*b[3]+d*b[6],u*b[1]+v*b[4]+d*b[7],3.3+u*b[2]+v*b[5]+d*b[8],face,b,gemColour);
          lastFace=face;
        }
        const i=index*4;
        frame.data[i]=gemColour[0];frame.data[i+1]=gemColour[1];frame.data[i+2]=gemColour[2];frame.data[i+3]=255;
        const seat=model.haloFaces?.[face];
        if(seat) shadeHalo(frame.data,i,seat,u*b[0]+v*b[3]+d*b[6],u*b[1]+v*b[4]+d*b[7],model.diamond,face,b,model.haloCrown,3.3+u*b[2]+v*b[5]+d*b[8],bandFilter);
        if (crown && (pendant || photoWeight>0) && face*3<crown.vertexCount) {
          const [left,top,sx,sy]=crown.bounds, photo=crown.image;
          const px=Math.max(0,Math.min(photo.width-1,Math.floor((u*b[0]+v*b[3]+d*b[6]-left)*sx*photo.width)));
          const vertical=pendant ? 3.3+u*b[2]+v*b[5]+d*b[8] : u*b[1]+v*b[4]+d*b[7];
          const t=(vertical-top)*sy;
          const py=Math.max(0,Math.min(photo.height-1,Math.floor(t*photo.height)));
          const offset=4*(py*photo.width+px);
          // In oblique studio stills, keep the girdle and pavilion optically shaded.
          const mix=(studioCrownMix !== undefined || minZ < 0) && model.diamond[18*face+5] < .04 ? 0 : photoWeight;
          const weight=mix*photo.data[offset+3]/255;
          if(pendant) {
            const tip=Math.max(0,Math.min(1,(Math.abs(2*t-1)-.48)/.43));
            const light=gemColour[1]+(255-gemColour[1])*(.09+.27*tip*tip*(3-2*tip));
            frame.data[i]=frame.data[i+1]=frame.data[i+2]=light+weight*(photo.data[offset]-light);
          } else {
            for(let c=0;c<3;c++) frame.data[i+c]=gemColour[c]+weight*(photo.data[offset+c]-gemColour[c]);
          }
        }
      }
    }
  }
  return {
    setModel(m) { model=m; optics=diamondOptics(m.diamond,sample,tone); surface=new Float32Array(m.metal.length/6*4);facets=new Float32Array(m.diamond.length/6*4); },
    draw(basis,colour,interactive=false,view=fit) {
      framing=view;
      const target=interactive?Math.min(360,finalWidth):finalWidth;
      if (target!==width) {
        width=target;ctx.canvas.width=ctx.canvas.height=width;
        frame=ctx.createImageData(width,width);depth=new Float32Array(width*width);visibleFacet=new Int32Array(width*width);
      }
      depth.fill(-Infinity);frame.data.fill(0);visibleFacet.fill(-1);gemTop=gemLeft=width;gemRight=gemBottom=0;
      project(model.metal,surface,basis,false);project(model.diamond,facets,basis,true);
      const shoulder=model.studioPolishIndices, shank=model.reflectedShankIndices;
      for(let i=0;i<model.indices.length;i+=3){
        const light = shank && i>=shank[0] && i<shank[1] ? reflectedRoom :
          shoulder && i>=shoulder[0] && i<shoulder[1] ? studioPolish :
          !studioMetal && model.clawIndexStart !== undefined && i>=model.clawIndexStart ? reflectedRoom : studioMetal;
        triangle(surface,model.indices[i],model.indices[i+1],model.indices[i+2],colour,-1,basis,light);
      }
      for(let i=0;i<model.diamond.length/6;i+=3)triangle(facets,i,i+1,i+2,colour,i/3,basis);
      shadeDiamond(basis,interactive?3:1);
      ctx.putImageData(frame,0,0);
    },
    surfaceDepth() {return depth;},
    stoneMask() {return Uint8Array.from(visibleFacet, face => face < 0 ? 0 : 255);},
    dispose() {if(lightCanvas) lightCanvas.width=lightCanvas.height=0;},
  };
}
