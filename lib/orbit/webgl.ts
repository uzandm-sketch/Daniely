import {polishProbe,polishSize} from "./demi-tour-polish";
import {bezelProfileColours,profileColours,profileRows,profileWidth} from "./solitaire-profile-light";
import {engravingMask} from "./engraving";
import {haloU,haloV} from "./halo-finish";
import {fit} from "./framing";
import {facetTree, type Mounting, type OrbitRenderer} from "./model";
import type {DiamondTone} from "./gem-optics";
import * as shaders from "./shaders";

export function createWebGL(gl: WebGLRenderingContext, room: HTMLImageElement, palette: Uint8Array, studioPolish = false, photographedTurn = false, tone?:DiamondTone, solitaireFinish:boolean|"bezel"=false): OrbitRenderer {
  if (!gl.getExtension("OES_texture_float")) throw new Error("Floating point texture unavailable");
  const programs: WebGLProgram[] = [], buffers: WebGLBuffer[] = [], textures: WebGLTexture[] = [];
  function dispose() {
    for (const object of buffers) gl.deleteBuffer(object);
    for (const object of textures) gl.deleteTexture(object);
    for (const object of programs) gl.deleteProgram(object);
  }
  function makeProgram(fragment: string) {
    const program = gl.createProgram()!;
    programs.push(program);
    for (const [type, text] of [[gl.VERTEX_SHADER, shaders.vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, photographedTurn ? "#define PHOTOGRAPHED_TURN\n"+text : text); gl.compileShader(shader);
      gl.attachShader(program, shader); gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program, 0, "position"); gl.bindAttribLocation(program, 1, "normal");
    gl.bindAttribLocation(program, 2, "haloCoordinates");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Studio shader unavailable");
    return program;
  }
  function texture(unit: number, filter: number) {
    const id = gl.createTexture()!;
    textures.push(id); gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,id);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  function buffer() { const b=gl.createBuffer()!; buffers.push(b); return b; }
  try {
    const metal=makeProgram(shaders.metal), gem=makeProgram(tone?shaders.diamondShader(tone):shaders.diamond);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    texture(0,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,room);
    texture(1,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,256,3,0,gl.RGB,gl.UNSIGNED_BYTE,palette);
    texture(5,gl.LINEAR);
    const mark=engravingMask();
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,mark.width,mark.height,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,mark.pixels);
    texture(2,gl.NEAREST);
    texture(4,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    texture(3,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    for (const p of programs) {
      gl.useProgram(p);
      gl.uniform1i(gl.getUniformLocation(p,"room"),0);
    }
    gl.useProgram(metal); gl.uniform1i(gl.getUniformLocation(metal,"palette"),1);
    gl.uniform1i(gl.getUniformLocation(metal,"engraving"),5);
    const polish=gl.getUniformLocation(metal,"polishMode");
    gl.uniform1i(polish,studioPolish ? 1 : 0);
    gl.useProgram(gem); gl.uniform1i(gl.getUniformLocation(gem,"facets"),2);
    gl.uniform1i(gl.getUniformLocation(gem,"crownPhoto"),3);
    gl.uniform1i(gl.getUniformLocation(gem,"haloPhoto"),4);
    gl.useProgram(metal);
    gl.uniform1i(gl.getUniformLocation(metal,"solitaireFinish"),solitaireFinish?1:0);
    gl.uniform1i(gl.getUniformLocation(metal,"bezelFinish"),solitaireFinish==="bezel"?1:0);
    if(solitaireFinish) {
      texture(7,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,profileWidth,profileRows*3,0,gl.RGB,gl.UNSIGNED_BYTE,solitaireFinish==="bezel"?bezelProfileColours:profileColours);
      gl.uniform1i(gl.getUniformLocation(metal,"bandProbe"),7);
    }
    let bandProbeReady=false;
    let turnSheet: HTMLImageElement | null = null;
    const turnUniforms = photographedTurn ? programs.map(program => ({
      program,
      tile: gl.getUniformLocation(program,"turnTile"),
      basis: gl.getUniformLocation(program,"turnBasis"),
    })) : [];
    if (photographedTurn) {
      texture(6,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      for (const {program,tile} of turnUniforms) {
        gl.useProgram(program);
        gl.uniform1i(gl.getUniformLocation(program,"turnSheet"),6);
        gl.uniform1f(tile,-1);
      }
    }
    const haloBuffer=buffer();
    let hasHalo=false;
    const photoBounds=gl.getUniformLocation(gem,"photoBounds");
    const vertexBuffer=buffer(), indexBuffer=buffer(), gemBuffer=buffer();
    const wideIndices=gl.getExtension("OES_element_index_uint");
    let indexType:number=gl.UNSIGNED_SHORT, indexed=true, indices=0, gemVertices=0;
    let crown: Mounting["crown"];
    let shoulder: Mounting["studioPolishIndices"];
    function metalRange(start:number,end:number) {
      if(end<=start)return;
      if(indexed) gl.drawElements(gl.TRIANGLES,end-start,indexType,start*(indexType===gl.UNSIGNED_SHORT?2:4));
      else gl.drawArrays(gl.TRIANGLES,start,end-start);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.clearColor(0,0,0,0);
    const metalCamera=gl.getUniformLocation(metal,"camera"), gemCamera=gl.getUniformLocation(gem,"camera");
    const metalFraming=gl.getUniformLocation(metal,"framing"), gemFraming=gl.getUniformLocation(gem,"framing");
    const gold=gl.getUniformLocation(metal,"gold");
    function geometry(p: WebGLProgram, camera: WebGLUniformLocation|null, buffer: WebGLBuffer, basis: Float32Array) {
      gl.useProgram(p); gl.uniformMatrix3fv(camera,false,basis);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0); gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
    }
    return {
      setTurnPhoto(photo) {
        if (!photographedTurn) return;
        if (photo && photo.sheet !== turnSheet) {
          gl.activeTexture(gl.TEXTURE6);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,photo.sheet);
          turnSheet=photo.sheet;
        }
        for (const {program,tile,basis} of turnUniforms) {
          gl.useProgram(program);
          gl.uniform1f(tile,photo?.tile ?? -1);
          if (photo) gl.uniformMatrix3fv(basis,false,photo.basis);
        }
      },
      setModel(model: Mounting) {
        gl.useProgram(metal);
        const stock=model.bandShank;
        gl.uniform3f(gl.getUniformLocation(metal,"bandStock"),stock?.[0]??0,stock?.[1]??1,stock?.[2]??0);
        if(stock&&!bandProbeReady){
          texture(7,gl.LINEAR);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE_ALPHA,polishSize,polishSize,0,gl.LUMINANCE_ALPHA,gl.UNSIGNED_BYTE,polishProbe);
          gl.uniform1i(gl.getUniformLocation(metal,"bandProbe"),7);
          bandProbeReady=true;
        }
        gl.uniform2f(gl.getUniformLocation(metal,"clawPolishZ"),model.clawPolishZ?.[0] ?? 1e4,model.clawPolishZ?.[1] ?? 1e4+1);
        gl.uniform1i(gl.getUniformLocation(metal,"engravedRing"),model.ringEngraving ? 1 : 0);
        gl.uniform2f(gl.getUniformLocation(metal,"engravingFit"), model.engravingPlacement?.scale ?? 1, model.engravingPlacement?.centerY ?? 0);
        shoulder=model.studioPolishIndices;
        const wide=model.indices instanceof Uint32Array;
        indexed=!wide||!!wideIndices;
        indexType=wide?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
        gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);
        if(indexed) {
          gl.bufferData(gl.ARRAY_BUFFER,model.metal,gl.STATIC_DRAW);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW);
        } else {
          // WebGL 1 devices without wide indices can draw the same triangles directly.
          const triangles=new Float32Array(model.indices.length*6);
          for(let i=0;i<model.indices.length;i++){
            const start=model.indices[i]*6;
            triangles.set(model.metal.subarray(start,start+6),i*6);
          }
          gl.bufferData(gl.ARRAY_BUFFER,triangles,gl.STATIC_DRAW);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER,gemBuffer); gl.bufferData(gl.ARRAY_BUFFER,model.diamond,gl.STATIC_DRAW);
        hasHalo=!!model.haloFaces;
        if(model.haloFaces) {
          const uv=new Float32Array(model.diamond.length/6*4).fill(-2);
          model.haloFaces.forEach((seat,face)=>{
            for(let i=face*3;i<face*3+3;i++){
              const x=model.diamond[i*6],y=model.diamond[i*6+1],z=model.diamond[i*6+2];
              uv[i*4]=haloU(seat,x,y,z); uv[i*4+1]=haloV(seat,x,y,z);
              uv[i*4+2]=seat.band?.nx??0; uv[i*4+3]=seat.band?.nz??0;
            }
          });
          gl.bindBuffer(gl.ARRAY_BUFFER,haloBuffer); gl.bufferData(gl.ARRAY_BUFFER,uv,gl.STATIC_DRAW);
          gl.activeTexture(gl.TEXTURE4);
          if(model.haloCrown) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,model.haloCrown);
          else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
          // Minify the band photograph smoothly when several stones share a
          // narrow mobile viewport. WebGL 1 requires power-of-two mip levels.
          const photo=model.haloCrown;
          const mip=model.haloFaces[0]?.band && photo
            && (photo.width & (photo.width-1))===0 && (photo.height & (photo.height-1))===0;
          if(mip) gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        }
        const tree=facetTree(model.diamond);
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,tree.height,0,gl.RGBA,gl.FLOAT,tree.pixels);
        gl.useProgram(gem); gl.uniform1f(gl.getUniformLocation(gem,"treeHeight"),tree.height);
        gl.uniform1f(gl.getUniformLocation(gem,"nodeCount"),tree.count);
        crown=model.crown;
        gl.uniform1f(gl.getUniformLocation(gem,"crownMinZ"),crown?.minViewZ ?? .86);
        gl.uniform4fv(photoBounds,crown?.bounds ?? [0,0,0,0]);
        gl.uniform1i(gl.getUniformLocation(gem,"pendantCrown"), crown?.plane==="xz" ? 1 : 0);
        if (crown) {
          gl.activeTexture(gl.TEXTURE3);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,crown.image);
        }
        indices=model.indices.length; gemVertices=model.diamond.length/6;
      },
      draw(basis, colour, _interactive, framing=fit) {
        gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.disableVertexAttribArray(2); gl.vertexAttrib2f(2,-2,-2);
        geometry(metal,metalCamera,vertexBuffer,basis); gl.uniform1f(gold,colour);
        gl.uniform3f(metalFraming,framing.scale,framing.x,framing.y);
        if(shoulder && !studioPolish) {
          metalRange(0,shoulder[0]);
          gl.uniform1i(polish,1);
          metalRange(shoulder[0],shoulder[1]);
          gl.uniform1i(polish,0);
          metalRange(shoulder[1],indices);
        } else metalRange(0,indices);
        geometry(gem,gemCamera,gemBuffer,basis);
        if(hasHalo){
          gl.bindBuffer(gl.ARRAY_BUFFER,haloBuffer); gl.enableVertexAttribArray(2);
          gl.vertexAttribPointer(2,4,gl.FLOAT,false,0,0);
        }
        gl.uniform3f(gemFraming,framing.scale,framing.x,framing.y);
        if (crown && crown.vertexCount < gemVertices) {
          // The first faces are the original centre stone. Accent diamonds
          // have their own cuts and continue through the optical shader.
          gl.drawArrays(gl.TRIANGLES,0,crown.vertexCount);
          gl.uniform4f(photoBounds,0,0,0,0);
          gl.drawArrays(gl.TRIANGLES,crown.vertexCount,gemVertices-crown.vertexCount);
          gl.uniform4fv(photoBounds,crown.bounds);
        } else {
          gl.drawArrays(gl.TRIANGLES,0,gemVertices);
        }
      }, dispose,
    };
  } catch (error) { dispose(); throw error; }
}
