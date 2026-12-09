import {engravingWidth, engravingHeight} from "./engraving";
import {diamondTone,type DiamondTone} from "./gem-optics";
import {bandReturnShader} from "./band-scintillation";

export const vertex = `
attribute vec3 position, normal;
attribute vec4 haloCoordinates;
varying vec4 haloUV;
uniform vec3 framing;
uniform mat3 camera;
varying vec3 location, surfaceNormal;
void main() {
  location = position;
  haloUV = haloCoordinates;
  surfaceNormal = normal;
  vec3 relative = position - vec3(0., 0., 3.3);
  vec2 projected = vec2(dot(relative,camera[0]), dot(relative,camera[1]))/17.;
  gl_Position = vec4(projected*framing.x + vec2(framing.y, -framing.z)*2.,
                     -dot(relative,camera[2])/36., 1.);
}`;

const lighting = `
precision highp float;
uniform mat3 camera;
uniform sampler2D room;
varying vec3 location, surfaceNormal;
#ifdef PHOTOGRAPHED_TURN
uniform sampler2D turnSheet;
uniform mat3 turnBasis;
uniform float turnTile;
vec3 photographed(vec3 base) {
  if (turnTile < 0.) return base;
  vec3 relative = location - vec3(0., 1., 4.1);
  float depth = dot(relative, turnBasis[2]);
  vec2 uv = .5 + vec2(dot(relative,turnBasis[0]), -dot(relative,turnBasis[1])) * (100./(100.-depth)/25.5);
  if (min(uv.x,uv.y)<0. || max(uv.x,uv.y)>1.) return base;
  vec2 tile = vec2(mod(turnTile,2.), floor(turnTile/2.));
  vec2 size = vec2(1440.,1620.);
  vec3 frame = texture2D(turnSheet, ((tile+uv)*720.)/size).rgb;
  // The depth strip beneath the four views excludes surfaces hidden from the studio camera.
  float nearest = texture2D(turnSheet, (vec2(turnTile*180.,1440.)+uv*180.)/size).r*80.-40.;
  float visible = (1.-smoothstep(.45,1.4,abs(depth-nearest))) *
      smoothstep(-.06,.28,dot(normalize(surfaceNormal),turnBasis[2]));
  float alignment = dot(camera[2],turnBasis[2]);
  return mix(base,frame,visible*smoothstep(.12,.95,alignment));
}
#else
vec3 photographed(vec3 base) { return base; }
#endif
float studio(vec3 direction) {
  vec3 d = normalize(direction);
  vec2 uv = vec2(.5 + atan(d.x,d.y)*.15915494, acos(clamp(d.z,-1.,1.))*.31830989);
  return texture2D(room, uv).r;
}`;

export const metal = lighting + `
uniform sampler2D palette;
uniform float gold;
uniform int polishMode;
uniform bool engravedRing, solitaireFinish, bezelFinish;
uniform vec3 bandStock;
uniform vec2 clawPolishZ;
uniform sampler2D bandProbe;
vec3 sampleProfile(float row, float position) {
  return texture2D(bandProbe,vec2((.5+95.*clamp(.5+.5*position,0.,1.))/96.,(.5+67.*gold+row)/201.)).rgb;
}
vec3 solitaireGold(vec3 n) {
  if(dot(n,camera[2])<0.) n=-n;
  vec2 normal=vec2(dot(n,camera[0]),-dot(n,camera[1]));
  if(bezelFinish){
    float row=fract(atan(normal.y,normal.x)/6.283185307+1.)*64.;
    return sampleProfile(row,clamp((length(normal)-.53)/.37,-1.,1.));
  }
  vec3 point=location-vec3(0.,0.,2.1);
  vec2 pos=vec2(dot(point,camera[0]),-dot(point,camera[1]));
  float row=fract(atan(pos.y,pos.x)/6.283185307+1.)*64.;
  vec3 shank=sampleProfile(row,dot(normal,pos)/max(.00001,length(pos)));
  float horizontal=(normal.x*normal.x+.015)/(dot(normal,normal)+.03);
  vec3 claw=mix(sampleProfile(66.,-normal.y),sampleProfile(65.,normal.x),horizontal);
  return mix(shank,claw,max(camera[2].z*camera[2].z,smoothstep(7.4,9.9,-pos.y)));
}
float polishedBand(vec3 n) {
  vec3 pos=location-vec3(0.,0.,3.3);
  float radius=length(pos.xz);
  vec2 radial=pos.xz/radius;
  float height=(radius-bandStock.x)/bandStock.y, side=2.*pos.y/bandStock.z;
  float shank=1.-smoothstep(1.,1.55,height);
  float slope=dot(n.xz,radial);
  float tilt=shank*.42*(2.*height-1.)*abs(n.y);
  n.y+=shank*.38*side*abs(slope);
  n.xz+=tilt*radial;
  n=normalize(n);
  vec2 normalUV=vec2(dot(n,camera[0]),dot(n,camera[1]));
  normalUV+=.006*vec2(dot(pos,camera[0]),dot(pos,camera[1]));
  vec4 probe=texture2D(bandProbe,vec2(.5)+vec2(.5,-.5)*normalUV);
  return mix(probe.r,probe.a,shank);
}
uniform sampler2D engraving;
uniform vec2 engravingFit; // scale, axial offset (mm)
float signatureAt(vec2 uv) {
  return texture2D(engraving, uv).r;
}
void main() {
  vec3 normal = normalize(surfaceNormal);
  vec3 ray = reflect(-camera[2],normal);
  float brightness;
  vec3 finish=vec3(0.);
  if (solitaireFinish) {
    finish=solitaireGold(normal);
    brightness=dot(finish,vec3(.2126,.7152,.0722));
  } else if (bandStock.z>0.) {
    brightness=polishedBand(surfaceNormal);
  } else if (polishMode == 1) {
    // The same graduated studio strips used by the pendant stills and canvas renderer.
    float across = dot(ray,vec3(.30,.91,.20));
    float strip = (across+.18)/.29, fill = (across-.65)/.24;
    brightness = clamp((227.-137.*exp(-strip*strip)-47.*exp(-fill*fill)+15.*ray.z)/255.,0.,1.);
  } else {
    brightness = studio(ray);
  }
  if (location.z > clawPolishZ.x) {
    // Reflections of the long diagonal studio strips on the domed terminal.
    vec3 r=vec3(dot(ray,camera[0]),-dot(ray,camera[1]),dot(ray,camera[2]));
    float across=.89605*r.x+.44395*r.y, along=-.44395*r.x+.89605*r.y;
    float a=across+.30+.12*r.z, b=across-.84+.13*r.z, c=across-.16;
    float flag=(.66+.34*max(0.,1.-along*along))*exp(-a*a/.047);
    float lit=.54+.22*brightness+.22*abs(dot(normal,camera[2]))+.07*exp(-c*c/.042);
    float reflection=clamp(lit*(1.-.985*flag)*(1.-.56*exp(-b*b/.021)),.01,1.);
    brightness=mix(brightness,reflection,smoothstep(clawPolishZ.x,clawPolishZ.y,location.z));
  }
  float baseLight=brightness;
  float engravingY = location.y-engravingFit.y;
  if (engravedRing && location.x>0. && abs(location.z)<${engravingWidth/2}*engravingFit.x &&
      abs(engravingY)<${engravingHeight/2}*engravingFit.x && dot(surfaceNormal.xz,location.xz)<-5.) {
    float arc = atan(location.z,location.x)*length(location.xz);
    vec2 uv = vec2(.5+arc/(${engravingWidth}*engravingFit.x),.5-engravingY/(${engravingHeight}*engravingFit.x));
    if (uv.x>0. && uv.x<1.) {
      float groove = signatureAt(uv);
      vec2 bevelOffset = vec2(1.8/591.,1.5/105.);
      float bevel = signatureAt(uv-bevelOffset)-signatureAt(uv+bevelOffset);
      float level = 255.*brightness;
      float inside = min(level-40.,101.+.10*level+7.*camera[2].x);
      brightness = clamp((mix(level,inside,groove)+34.*bevel)/255.,0.,1.);
    }
  }
  vec3 colour=solitaireFinish ? finish+vec3(brightness-baseLight)
    : texture2D(palette,vec2((brightness*255.+.5)/256.,(gold+.5)/3.)).rgb;
  gl_FragColor=vec4(photographed(colour),1.);
}`;

export const diamondShader = (tone:DiamondTone=diamondTone) => lighting + `
${bandReturnShader}
uniform sampler2D facets;
uniform float nodeCount, treeHeight;
uniform sampler2D crownPhoto, haloPhoto;
varying vec4 haloUV;
uniform vec4 photoBounds;
uniform bool pendantCrown;
uniform float crownMinZ;
float reflector(vec3 ray) {
  float d=dot(ray,vec3(.73,-.56,.39));
  return max(0.,d)*max(0.,d)-.44*min(0.,d)*min(0.,d);
}
vec4 readFacet(float i) {
  return texture2D(facets, vec2((mod(i,256.)+.5)/256.,(floor(i/256.)+.5)/treeHeight));
}
// Find the next facet hit by the refracted ray. All positions are in millimetres.
bool nextFacet(vec3 origin, vec3 ray, out float distance, out vec3 normal) {
  vec3 inv = sign(ray+vec3(.00000001))/max(abs(ray),vec3(.0000001));
  distance = 1000.; normal = vec3(0.);
  float node = 0.;
  for (int visit=0; visit<768; visit++) {
    if (node>=nodeCount) break;
    vec4 lo=readFacet(node*2.), hi=readFacet(node*2.+1.);
    vec3 a=(lo.xyz-origin)*inv, b=(hi.xyz-origin)*inv;
    vec3 nearP=min(a,b), farP=max(a,b);
    float enter=max(max(nearP.x,nearP.y),max(0.,nearP.z));
    float leave=min(min(farP.x,farP.y),min(distance,farP.z));
    if (leave+.00001<enter) {node=lo.w; continue;}
    node+=1.;
    if (hi.w<0.) continue;
    for (int j=0; j<4; j++) {
      float idx=nodeCount*2.+(hi.w+float(j))*3.;
      vec3 a0=readFacet(idx).xyz, e1=readFacet(idx+1.).xyz, e2=readFacet(idx+2.).xyz;
      vec3 p=cross(ray,e2); float det=dot(e1,p);
      if (abs(det)<.000001) continue;
      vec3 delta=origin-a0;
      float u=dot(delta,p)/det;
      if (u<-.00002 || u>1.00002) continue;
      vec3 q=cross(delta,e1);
      float v=dot(ray,q)/det, t=dot(e2,q)/det;
      if (v<-.00002 || u+v>1.00002 || t<.00015 || t>=distance) continue;
      normal=normalize(cross(e1,e2));
      distance=t;
    }
  }
  return distance<999.;
}
void main() {
  vec3 incident=-camera[2], n=normalize(surfaceNormal);
  if(dot(n,incident)>0.) n=-n;
  float fresnel=.172+.828*pow(1.-max(0.,-dot(n,incident)),5.);
  vec3 reflected=reflect(incident,n);
  float exterior=studio(reflected);
  vec3 ray=refract(incident,n,1./2.417), origin=location+ray*.00055;
  float transmitted=0., tint=0., throughput=1.;
  for (int bounce=0; bounce<9; bounce++) {
    vec3 side; float dist;
    if (!nextFacet(origin,ray,dist,side)) {
      transmitted+=throughput*studio(ray);
      tint+=throughput*reflector(ray); throughput=0.; break;
    }
    vec3 hit=origin+ray*dist;
    if(dot(side,ray)>0.) side=-side;
    vec3 exitRay=refract(ray,side,2.417);
    if(dot(exitRay,exitRay)>.1) {
      float f=.172+.828*pow(1.-max(0.,-dot(ray,side)),5.);
      transmitted+=throughput*(1.-f)*studio(exitRay);
      tint+=throughput*(1.-f)*reflector(exitRay);
      throughput*=f;
      if(throughput<.045) break;
    }
    ray=reflect(ray,side); origin=hit+ray*.00055;
  }
  float light=mix(transmitted+throughput*${tone.fill},exterior,fresnel);
  float contrast=smoothstep(${tone.blackPoint},${tone.whitePoint},light);
  float silver=mix(${tone.shadow},1.,pow(contrast,${tone.midtone}));
  float reflection=4.*contrast*(1.-contrast)*mix(tint,reflector(reflected),fresnel);
  vec3 colour=vec3(silver)+vec3(-14.,0.,22.)*reflection/255.;
  if (pendantCrown && photoBounds.z>0.) {
    vec2 uv=(location.xz-photoBounds.xy)*photoBounds.zw;
    float tip=smoothstep(.48,.91,abs(2.*uv.y-1.));
    colour=vec3(mix(silver,1.,.09+.27*tip));
    vec4 facet=texture2D(crownPhoto,uv);
    colour=mix(colour,facet.rgb,.94*facet.a*smoothstep(.10,.98,-camera[2].y));
  } else if (photoBounds.z>0. && camera[2].z>crownMinZ && (crownMinZ>=0. || surfaceNormal.z>=.04)) {
    vec4 facet=texture2D(crownPhoto,(location.xy-photoBounds.xy)*photoBounds.zw);
    colour=mix(colour,facet.rgb,.96*facet.a*smoothstep(crownMinZ,1.,camera[2].z));
  }
  if(haloUV.x>-.5 && dot(haloUV.zw,haloUV.zw)>.5) {
    float facing=dot(camera[2].xz,haloUV.zw);
    if(facing>0. && dot(surfaceNormal.xz,haloUV.zw)>.04) {
      vec4 facet=texture2D(haloPhoto,haloUV.xy);
      float weight=.975*smoothstep(.06,.76,facing)*facet.a;
      float incident=(1.-facing)*.36*(colour.g-168./255.);
      float light=bandLight(haloUV.xy-.5,haloUV.zw,camera[2],reflected);
      float bright=max(light,0.)*(.42+.58*smoothstep(85./255.,193./255.,facet.g));
      float shade=max(-light,0.)*(.29+.71*(1.-smoothstep(153./255.,242./255.,facet.g)));
      vec3 base=clamp(facet.rgb+incident,0.,1.);
      vec3 value=base+bright*(1.-base)-shade*(base-vec3(49.,52.,55.)/255.);
      vec3 tone=8./255.*smoothstep(185./255.,227./255.,value)*(1.-smoothstep(242./255.,1.,value))
        -12./255.*smoothstep(23./255.,82./255.,value)*(1.-smoothstep(141./255.,197./255.,value));
      colour=mix(colour,clamp(value+tone,0.,1.),weight);
    }
  } else if(haloUV.x>-.5) {
    float card=dot(reflected,vec3(-.42,.82,.39));
    float level=clamp((colour.g*255.-170.)*1.30+153.-64.*smoothstep(.42,.9,card),42.,255.);
    if(camera[2].z>-.13 && surfaceNormal.z>0.) {
      vec4 photo=texture2D(haloPhoto,haloUV.xy);
      float luma=255.*dot(photo.rgb,vec3(.213,.715,.072));
      float bright=clamp((luma-189.)*1.50+172.,40.,255.);
      level=mix(level,bright,.94*smoothstep(-.13,.83,camera[2].z)*photo.a);
    }
    float steel=3.2*(1.-abs(level-151.)/151.);
    colour=vec3(level-steel,level,level+steel)/255.;
  }
  gl_FragColor=vec4(photographed(colour),1.);
}`;

export const diamond=diamondShader();
