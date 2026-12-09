// Orthographic jewellery stills. Embree 4 single ray API, triangle buffers.
// Output channels are neutral studio intensity, metal coverage and object coverage.
#include <vector>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
using namespace std;
struct V{float x,y,z;V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};}V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};}V operator*(float s)const{return{x*s,y*s,z*s};}float dot(V b)const{return x*b.x+y*b.y+z*b.z;}V unit()const{return (*this)*(1/sqrtf(max(1e-24f,dot(*this))));}};
struct Vertex{V pos,n;}; struct Tri{unsigned a,b,c;};
// Aligned trailing space accommodates builds with different instance stack depths.
struct alignas(16) Hit{V pos;float near;V dir;float time;float far;unsigned mask,id,flags;V normal;float u,v;unsigned prim,geo,instances[32];};
using Ptr=void*;
extern "C"{Ptr rtcNewDevice(const char*);Ptr rtcNewScene(Ptr);Ptr rtcNewGeometry(Ptr,unsigned);void rtcSetSharedGeometryBuffer(Ptr,unsigned,unsigned,unsigned,void*,size_t,size_t,size_t);void rtcCommitGeometry(Ptr);unsigned rtcAttachGeometry(Ptr,Ptr);void rtcCommitScene(Ptr);void rtcIntersect1(Ptr,Hit*,Ptr);}
Ptr scene; vector<Vertex> verts[2];vector<Tri> tris[2];
bool intersect(V &p,V d,V &n,int &id){
 Hit h;h.pos=p;h.near=.000003f;h.dir=d;h.time=0;h.far=10;h.mask=~0u;h.flags=h.id=0;h.geo=~0u;
 rtcIntersect1(scene,&h,nullptr); if(h.geo==~0u)return false;
 p=p+d*h.far;id=h.geo;n=h.normal.unit();
 if(!id){Tri t=tris[0][h.prim];auto &a=verts[0];V s=a[t.a].n*(1-h.u-h.v)+a[t.b].n*h.u+a[t.c].n*h.v;if(s.dot(s)>.001)n=s.unit();}
 if(n.dot(d)>0)n=n*(-1);return true;
}
float band(float x,float lo,float hi,float softness){float t=clamp(min(x-lo,hi-x)/softness,0.f,1.f);return t*t*(3-2*t);}
float room(V v){
 // White cyclorama, overhead diffuser and black flags on either side.
 float u=v.y+.18f*v.x+.07f*v.z;
 float l=.81f+.13f*v.y+.06f*v.x;
 l-=.66f*band(u,-.50f,-.18f,.154f);
 l-=.28f*band(v.x+.28f*v.z,.66f,.91f,.075f)*band(v.y,-1.1f,.52f,.14f);
 l-=.37f*band(v.x-.33f*v.z,-.81f,-.62f,.07f);
 l+=.20f*band(u,.17f,.49f,.09f)+.26f*band(u,-.78f,-.65f,.045f);
 return clamp(l,.07f,1.06f);
}
float shade(V p,V d,V n,int first){
 float power=1,sum=0;bool inside=false;int id=first;
 for(int j=0;j<13;j++){
  float c=clamp(-n.dot(d),0.f,1.f);V r=d+n*(2*c);
  if(id==0){float w=j==0?.78f:.83f;sum+=power*w*room(r);power*=(1-w)*.92f;d=r;}
  else{
   float eta=inside?2.417f:1/2.417f,k=1-eta*eta*(1-c*c);
   if(k<=0)d=r;else{
    float f=.172f+.828f*powf(1-c,5);sum+=power*f*room(r);power*=1-f;d=d*eta+n*(eta*c-sqrtf(k));inside=!inside;
   }
  }
  if(power<.025f||!intersect(p,d,n,id))break;
 }
 float val=sum+power*room(d);
 return 255*clamp(first?(.71f+(val-.76f)*1.32f):val,.115f,1.f);
}
int main(int argc,char**argv){
 int N=atoi(argv[1]);Ptr dev=rtcNewDevice("threads=2");scene=rtcNewScene(dev);
 float low=1,high=-1;
 for(int k=0;k<2;k++){
  unsigned count[2];if(fread(count,4,2,stdin)!=2)return 1;
  verts[k].resize(count[0]);tris[k].resize(count[1]);if(fread(verts[k].data(),sizeof(Vertex),count[0],stdin)!=count[0]||fread(tris[k].data(),sizeof(Tri),count[1],stdin)!=count[1])return 1;
  for(auto a:verts[k]){low=min(low,a.pos.y);high=max(high,a.pos.y);}
  Ptr g=rtcNewGeometry(dev,0);rtcSetSharedGeometryBuffer(g,1,0,0x9003,verts[k].data(),0,24,verts[k].size());rtcSetSharedGeometryBuffer(g,0,0,0x5003,tris[k].data(),0,12,tris[k].size());rtcCommitGeometry(g);rtcAttachGeometry(scene,g);
 }
 rtcCommitScene(scene);
 vector<unsigned char> pixels(N*N*3);
 #pragma omp parallel for schedule(dynamic,16)
 for(int y=max(0,int((.5-high)*N)-2);y<min(N,int((.5-low)*N)+2);y++)for(int x=0;x<N;x++){
  V d={0,0,-1},p={(x+.5f)/N-.5f,.5f-(y+.5f)/N,4},n;int id;auto ptr=pixels.data()+(y*N+x)*3;
  if(intersect(p,d,n,id)){ptr[0]=roundf(shade(p,d,n,id));ptr[1]=id?0:255;ptr[2]=255;}
 }
 fwrite(pixels.data(),1,pixels.size(),stdout);
}
