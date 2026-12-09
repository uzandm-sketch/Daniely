"""Sweep the polished trilogy shank, gallery and prongs in millimetres."""
import math
import gzip
import struct
import numpy as np

C = 3.3
R = 54/(2*math.pi)

def unit(value):
    return value/max(np.linalg.norm(value), 1e-12)

class Mount:
    def __init__(self):
        self.vertices=[]
        self.triangles=[]
        self.gems=[]

    def tube(self, path, radii, axis=(0,1,0), closed=False, sides=12):
        """Sweep a variable elliptic section with its first axis projected onto the normal plane."""
        path=np.array(path)
        loops=[]
        a=np.arange(sides)*(2*np.pi/sides)
        tangent=np.gradient(path,axis=0)
        if closed:
            tangent[0]=path[1]-path[-1]
            tangent[-1]=path[0]-path[-2]
        for p,t,(w,h) in zip(path,tangent,radii):
            t=unit(t)
            u=unit(axis-np.dot(axis,t)*t)
            v=np.cross(t,u)
            loops.append(p+np.outer(w*np.cos(a),u)+np.outer(h*np.sin(a),v))
        offset=len(self.vertices)
        self.vertices.extend(np.reshape(loops,(-1,3)))
        for i in range(len(path) if closed else len(path)-1):
            j=(i+1)%len(path)
            for k in range(sides):
                l=(k+1)%sides
                f,g=offset+i*sides,offset+j*sides
                self.triangles.extend(((f+k,f+l,g+l),(f+k,g+l,g+k)))
        if not closed:
            for i in [0,len(path)-1]:
                end=len(self.vertices)
                self.vertices.append(path[i])
                for k in range(sides):
                    f=offset+i*sides+k
                    g=offset+i*sides+(k+1)%sides
                    self.triangles.append((end,f,g) if i else (end,g,f))

    def rail(self,points):
        self.tube(points,[(.265,.185)]*len(points),axis=(0,0,1),closed=True)

    def claw(self,foot,girdle,inward,r,diameter):
        """A softly curved stock rising into a rounded, turned-in tip."""
        foot,girdle,inward=map(np.array,(foot,girdle,inward))
        up=np.array([0.,0.,1.])
        base=girdle-up*.32
        path=[foot*(1-t)+base*t for t in [0,.33,.65,1]]
        radius=diameter/2
        widths=[radius]*4
        for t in np.linspace(0,1,10):
            path.append(girdle+up*(r*1.95*np.sin(1.8*t))+inward*r*1.85*t*t)
            widths.append(radius*(1-.93*t**2.6))
        axis=unit(np.cross(inward,up))
        self.tube(path,[(v,v) for v in widths],axis=axis,sides=24)

    def facet(self,a,b,c,interior):
        normal=unit(np.cross(b-a,c-a))
        if np.dot(normal,a-interior)<0:
            b,c=c,b
            normal=-normal
        for p in [a,b,c]:
            self.gems.append([*p,*normal])

    def save(self,path):
        faces=np.array(self.triangles)
        verts=np.array(self.vertices)
        a,b,c=verts[faces].transpose(1,0,2)
        normals=np.zeros_like(verts)
        for col in faces.T:
            np.add.at(normals,col,np.cross(b-a,c-a))
        normals/=np.linalg.norm(normals,axis=1,keepdims=True)
        assert np.isfinite(normals).all() and len(verts)<65535
        # Compact DN3Q columns, delta encoded for studio delivery.
        data=bytearray(struct.pack('<4sIII',b'DN3Q',len(verts),faces.size,len(self.gems)))
        gem=np.array(self.gems)
        for values,scale in ((verts,512),(normals,32767),(faces,1),(gem[:,:3],2048),(gem[:,3:],32767)):
            for col in values.T:
                delta=np.rint(col*scale).astype(np.int64)
                assert max(abs(delta))<32768
                delta=np.diff(delta,prepend=0).astype('<u2')
                data.extend(delta.view(np.uint8).reshape(-1,2).T.tobytes())
        path.write_bytes(gzip.compress(data,mtime=0))

def bridge(x):
    return C+math.sqrt((R+.39)**2-x*x)

def add_shank(ring,outer,shoulder_z):
    angle_end=math.asin(min(.95,outer/(R+1)))
    # A continuous polished body and a thinner supporting bridge beneath the baskets.
    # One continuous sweep from shoulder tip to shoulder tip, with a tangential
    # transition from the circular shank to the outer stone supports.
    start_angle=angle_end+.48
    base_radius=R+.79
    start=np.array([base_radius*math.sin(start_angle),0,C+base_radius*math.cos(start_angle)])
    end=np.array([outer,0,shoulder_z])
    p1=start+2.8*np.array([-math.cos(start_angle),0,math.sin(start_angle)])
    p2=end+np.array([.12,0,-2.4])
    shoulder=[]
    radii=[]
    for t in np.linspace(0,1,24)[1:]:
        shoulder.append((1-t)**3*start+3*t*(1-t)**2*p1+3*t*t*(1-t)*p2+t**3*end)
        radii.append((.90-.34*t*t,.79-.51*t*t))
    body=list(reversed(shoulder))
    shape=list(reversed(radii))
    for a in np.linspace(start_angle,2*math.pi-start_angle,110):
        body.append([base_radius*math.sin(a),0,C+base_radius*math.cos(a)])
        shape.append((.90,.79))
    body.extend([p*[-1,1,1] for p in shoulder])
    shape.extend(radii)
    ring.tube(body,shape,sides=18)
    a=np.linspace(-start_angle+.08,start_angle-.08,44)
    ring.tube([[(R+.42)*math.sin(t),0,C+(R+.42)*math.cos(t)] for t in a],[(.8,.42)]*len(a))
