"""Sweep four circular shafts through the real foot, gallery and stone bearing.

The supplied profile maps the approved 1 ct drawing stations to elevations on
the target mounting. Centres, bearing clearances and seam loops are measured
from the selected source, independently for each of its four prongs.
"""
import gzip
import struct
from pathlib import Path
import numpy as np
from scipy.interpolate import CubicSpline, UnivariateSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import ConvexHull

def smooth(t):
    u=np.clip(t,0.,1.)
    return u*u*u*(10+u*(-15+6*u))

def section(tri,z):
    tri=tri[(tri[:,:,2].min(1)<z)&(tri[:,:,2].max(1)>=z)]
    points=[]
    for i in range(3):
        a,b=tri[:,i],tri[:,(i+1)%3]
        hit=(a[:,2]<z)!=(b[:,2]<z)
        a,b=a[hit],b[hit]
        points.append(a+(b-a)*((z-a[:,2])/(b[:,2]-a[:,2]))[:,None])
    return np.concatenate(points)

def unit(a):return a/np.maximum(1e-15,np.linalg.norm(a,axis=-1,keepdims=True))

def make(src, out, profile):
    dat=gzip.decompress(src.read_bytes())
    tag,n,ni,ng=struct.unpack_from('<4sIII',dat)
    if tag != b'DN3D' or not n or ni % 3 or ng % 3:
        raise ValueError('Expected a finished indexed DN3D mounting')
    m=np.frombuffer(dat,'<f4',n*6,16).reshape(-1,6).astype(float)
    fi=np.frombuffer(dat,'<u2',ni,16+24*n).reshape(-1,3)
    gem=dat[(16+24*n+2*ni+3)//4*4:]
    v=m[:,:3];edges=(fi.ravel(),fi[:,[1,2,0]].ravel())
    _,labs=connected_components(coo_matrix((np.ones(fi.size),edges),shape=(n,n)),directed=False)
    low,high=float(profile.z(9.255)),float(profile.z(13.73))
    gem_positions=np.frombuffer(gem,dtype='<f4').reshape(-1,6)[:,:3]
    planes=np.unique(np.round(ConvexHull(gem_positions).equations,8),axis=0)
    def clearance(xyz):
        return np.max(xyz @ planes[:,:3].T+planes[:,3],axis=1)
    # Return the former contact geometry through the bearing and preserve the
    # original folded nose. Only its exposed exterior flanks may gain stock.
    # Override the tangential width of those flanks, with a differentiable
    # spatial falloff to zero close to the actual gemstone facets.
    cap_gain=CubicSpline(
        [13.30,13.60,13.73,13.88,14.03,14.17,14.31,14.45,14.55,14.62],
        [.390,.366,.341,.300,.246,.190,.125,.061,.017,0.],bc_type=((1,0.),(1,0.)))
    def enlarge_cap(p,axes):
        local=p@axes.T
        u=np.clip(profile.u(local[:,2]),13.30,14.62)
        k=profile.cap_gain*cap_gain(u)*smooth((clearance(p)-getattr(profile,"tip_clearance",.020))/(.147*profile.width_scale))
        k[local[:,2]>=profile.z(14.62)]=0.
        return local[:,1]*k
    points=list(m);faces=[];edged={};prongs=0
    def clip(poly,z,above,boundary):
        ret=[]
        for a,b in zip(poly,poly[1:]+poly[:1]):
            za,zb=points[a][2],points[b][2]
            ha=(za>=z) if above else (za<=z)
            hb=(zb>=z) if above else (zb<=z)
            if ha:ret.append(a)
            if ha!=hb:
                key=(min(a,b),max(a,b),z)
                if key not in edged:
                    alpha=(z-za)/(zb-za)
                    p=points[a]+(points[b]-points[a])*alpha
                    p[2]=z;p[3:]=unit(p[3:])
                    edged[key]=len(points);points.append(p)
                id=edged[key];boundary.add(id);ret.append(id)
        for j in range(1,len(ret)-1):faces.append([ret[0],ret[j],ret[j+1]])
    for lab in np.unique(labs):
        ids=np.where(labs==lab)[0];fs=fi[labs[fi[:,0]]==lab];base=v[ids]
        if not profile.is_stem(base):
            faces.extend(map(list,fs));continue
        prongs+=1;rad=np.asarray(profile.axis(base),dtype=float)
        if abs(np.linalg.norm(rad)-1) > 1e-6:
            raise ValueError("Invalid prong axis")
        tan=np.array([-rad[1],rad[0]])
        axes=np.array([[*rad,0],[*tan,0],[0,0,1]])
        sel=ids[(m[ids,2]>high-getattr(profile,"cap_margin",.16*profile.width_scale))&(m[ids,2]<profile.z(14.62))]
        pos=m[sel,:3].copy();disp=enlarge_cap(pos,axes)
        m[sel,:3]=pos+disp[:,None]*axes[1]
        h=.00003
        derivative=np.stack([(enlarge_cap(pos+h*u,axes)-enlarge_cap(pos-h*u,axes))/(2*h) for u in axes],axis=1)
        oldn=m[sel,3:]@axes.T;nt=oldn[:,1]/(1+derivative[:,1])
        norm=np.stack([oldn[:,0]-nt*derivative[:,0],nt,oldn[:,2]-nt*derivative[:,2]],axis=1)
        m[sel,3:]=unit(norm)@axes
        tri=v[fs]
        loids,hiids=set(),set()
        for f in fs:
            zl=v[f,2]
            if np.max(zl)<=low or np.min(zl)>=high:faces.append(list(f));continue
            if zl.min()<low:clip(list(f),low,False,loids)
            if zl.max()>high:clip(list(f),high,True,hiids)
        # Measured centres, with a low-tension cubic that removes the small
        # changes of tangent created by the old faceted centreline.
        sz=np.linspace(low-.033,high+.064,150)
        rows=[]
        outer=[]
        for z in sz:
            xy=section(tri,z)[:,:2];r,t=xy@rad,xy@tan
            rows.append([(r.max()+r.min())/2,(t.max()+t.min())/2])
            outer.append(r.max())
        rows=np.array(rows)
        oldcentre=UnivariateSpline(sz,rows[:,0],k=3,s=.00070)
        # On especially deep native oval bearings, the inner face of the old
        # shaft follows the pavilion long before its outer face curls over.
        # Track that smooth, measured outer silhouette independently.
        outer_spline=UnivariateSpline(sz,outer,k=3,s=.05)
        follow_outer=getattr(profile,"follow_outer",False)
        def radial_centre(x):
            if follow_outer:
                follow=smooth((profile.u(x)-9.32)/.9)
                return (1-follow)*oldcentre(x)+follow*(outer_spline(x)-outside_radius(x))
            # Bring the sweep in front of the lower gallery rail, then return
            # tangentially to the existing bearing as in the open Exocad view.
            station=profile.u(x)
            a=profile.offset*smooth((station-9.84)/1.95)*(1-smooth((station-12.32)/1.38))
            return oldcentre(x)+a
        def cr(x,der=0):
            if der==0:return radial_centre(x)
            h=.0001
            return (radial_centre(x+h)-radial_centre(x-h))/(2*h)
        ct=UnivariateSpline(sz,rows[:,1],k=3,s=.00007)
        # The horizontal cut of a round inclined tube is an ellipse, of
        # aspect sqrt(1+c'^2). The section normal to its trajectory is round.
        zref=np.array([9.26,9.71,10.08,10.66,11.38,12.05,12.65,12.90,13.16,13.38,13.59,13.79])
        widths=[1.151,1.147,1.143,1.123,1.091,1.055,1.026,1.013,.995,.974,.951,.924]
        width=CubicSpline(zref,widths,bc_type='natural')
        width_station = getattr(profile, 'width_station', profile.u)
        def outside_radius(z):
            gauge=profile.width_scale*width(width_station(z))/2
            return gauge*np.sqrt(1+outer_spline(z,nu=1)**2)
        def radii(z):
            a=profile.width_scale*width(width_station(z))/2
            return (outside_radius(z) if follow_outer else a*np.sqrt(1+cr(z,1)**2)),a
        def bank(raw,z):
            ids=np.array(list(raw));p=np.array([points[i] for i in ids]);loc=p[:,:3]@axes.T
            da,db=radii(z)
            angle=np.mod(np.arctan2((loc[:,1]-ct(z))/db,(loc[:,0]-cr(z))/da),2*np.pi)
            direction=np.array([da*np.cos(angle),db*np.sin(angle)]).T
            gain=np.linalg.norm(loc[:,:2]-np.array([cr(z),ct(z)]),axis=1)/np.linalg.norm(direction,axis=1)
            order=np.argsort(angle)
            # This boundary graph is the exact cut of the original triangle
            # faces; retaining every node is what guarantees a watertight seam.
            angle=angle[order]
            return ids[order],angle,gain[order]
        lb,la,lg=bank(loids,low);hb,ha,hg=bank(hiids,high)
        # Root and bearing boundaries remain exact, including their transverse
        # offsets. The regular centre sections share the same 96 directions.
        def periodic(a,bankph,gain):return np.interp((a)%(2*np.pi),bankph,gain,period=2*np.pi)
        def grid(z,a):
            A,B=radii(z)
            e0=smooth(1-(profile.u(z)-9.255)/.46)
            e1=smooth(1-(13.73-profile.u(z))/.36)
            k=1+(periodic(a,la,lg)-1)*e0+(periodic(a,ha,hg)-1)*e1
            return np.stack([cr(z)+k*A*np.cos(a),ct(z)+k*B*np.sin(a),np.broadcast_to(z,np.shape(a))],axis=-1)
        # Join boundary loops in angular order; triangles carry outward
        # orientation because (radial,tangential,vertical) is right-handed.
        def join(old,oa,new,na):
            i=j=0
            while i<len(old) or j<len(new):
                qi=oa[(i+1)%len(old)]+2*np.pi*((i+1)//len(old)) if i<len(old) else np.inf
                qj=na[(j+1)%len(new)]+2*np.pi*((j+1)//len(new)) if j<len(new) else np.inf
                if qi<=qj:
                    faces.append([old[i%len(old)],old[(i+1)%len(old)],new[j%len(new)]]);i+=1
                else:
                    faces.append([old[i%len(old)],new[(j+1)%len(new)],new[j%len(new)]]);j+=1
        count=getattr(profile,"sides",80);angles=np.arange(count)*(2*np.pi/count)
        old,th=lb,la
        for zz in np.linspace(low,high,getattr(profile,"steps",72))[1:-1]:
            h=1e-5
            xyz=grid(zz,angles);du=grid(zz,angles+h)-grid(zz,angles-h);dv=grid(zz+h,angles)-grid(zz-h,angles)
            normal=unit(np.cross(du,dv));line=np.concatenate([xyz@axes,normal@axes],axis=1)
            ids=np.arange(len(points),len(points)+count);points.extend(list(line))
            join(old,th,ids,angles);old,th=ids,angles
        join(old,th,hb,ha)
    if prongs!=4:raise ValueError('Expected four independent prongs')
    f=np.asarray(faces,int);used=np.unique(f.ravel());idx=np.zeros(len(points),int);idx[used]=np.arange(len(used));f=idx[f]
    m=np.array(points)[used].astype('<f4')
    e,c=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1),axis=0,return_counts=True)
    if not np.all(c==2):raise ValueError(('Open surface',np.unique(c,return_counts=True)))
    if len(m)>=65535:raise ValueError('16 bit index overflow')
    raw=struct.pack('<4sIII',b'DN3D',len(m),f.size,ng)+m.tobytes()+f.astype('<u2').tobytes()
    out.write_bytes(gzip.compress(raw+bytes((-len(raw))%4)+gem,mtime=0))
    print(len(m),len(f),len(e))
