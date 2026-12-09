"""Build DN3D render meshes from the 9434 mountings (not manufacturing CAD)."""
from pathlib import Path
import argparse, json, struct
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

DT = np.dtype([('n','<f4',3),('v','<f4',(3,3)),('attr','<u2')])
SHAPES = {'asscher': 'Asscher', 'radiant': 'radian', 'heart': 'heart', 'cushion': 'Princess'}
WEIGHTS = [100,150,200,300,400]
# Approximate face-up sides from https://variation.in/pages/cushion-cut-diamond-size-chart
CUSHION_SIDES = json.loads((Path(__file__).resolve().parents[1] / 'lib/cushion-sides.json').read_text())

def cushion_outline(xy):
    # Map a square to a soft-sided cushion. Points on the principal axes stay put.
    radius = np.max(np.abs(xy), axis=1)
    outline_norm = np.sum(np.abs(xy)**3.25, axis=1)**(1/3.25)
    return xy * (radius / np.maximum(outline_norm, 1.e-10))[:, None]

def cushion_stone(width, z, centre):
    # Eight bezel facets with star and upper/lower girdle facets around a rounded square.
    n = 32
    t = np.arange(n) * (2*np.pi/n)
    directions = np.c_[np.cos(t), np.sin(t)]
    outline = directions / np.sum(np.abs(directions)**3.25, axis=1)[:, None]**(1/3.25)
    def level(indices, fraction, height):
        return np.c_[centre + outline[indices]*width*.5*fraction,
                     np.full(len(indices), z + width*height)]
    top = level(np.arange(n), 1., .012)
    bottom = level(np.arange(n), 1., -.012)
    table = level(np.arange(0,n,4), .58, .155)
    stars = level(np.arange(2,n,4), .81, .090)
    lower = level(np.arange(2,n,4), .53, -.245)
    apex = np.r_[centre,z-width*.465]
    table_centre = np.r_[centre,z+width*.155]
    faces = []
    for i in range(n):
        j = (i+1)%n
        faces.extend([[bottom[i], bottom[j], top[j]], [bottom[i], top[j], top[i]]])
    for i in range(8):
        j, k = (i+1)%8, i*4
        faces.extend([[table_centre,table[i],table[j]], [table[i],stars[i],table[j]],
                      [table[i],stars[i-1],top[k]], [table[i],top[k],stars[i]],
                      [apex,bottom[k],lower[i-1]], [apex,lower[i],bottom[k]]])
        for offset in range(4):
            a,b=(k+offset)%n,(k+offset+1)%n
            faces.extend([[stars[i],top[a],top[b]], [lower[i],bottom[b],bottom[a]]])
    return np.asarray(faces),table_centre[2]


def source(path):
    with path.open('rb') as f:
        f.seek(80)
        count=struct.unpack('<I',f.read(4))[0]
        tri=np.fromfile(f,DT,count=count)['v'].astype(float)
    vertices, ids=np.unique(tri.reshape(-1,3).round(5),axis=0,return_inverse=True)
    faces=ids.reshape(-1,3)
    _, comp=connected_components(coo_matrix((np.ones(faces.size),(faces.ravel(),np.roll(faces,1,axis=1).ravel())),shape=(len(vertices),)*2),directed=False)
    shank=np.argmax(np.bincount(comp))
    rails=[k for k in set(comp) if k!=shank and np.ptp(vertices[comp==k,2]) < 2.0]
    assert len(rails)==1,(path,rails)
    return vertices, faces, comp==shank, comp==rails[0]

def gemstone(shape, width, length, centre, z, units):
    if shape=='heart':
        base=np.array([[0,-.5],[.22,-.335],[.405,-.14],[.485,.055],[.5,.24],[.43,.41],[.305,.50],[.18,.49],[.08,.425],[0,.315],[-.08,.425],[-.18,.49],[-.305,.50],[-.43,.41],[-.5,.24],[-.485,.055],[-.405,-.14],[-.22,-.335]])
    else:
        a=.32 if shape=='asscher' else .38
        base=np.array([[.5,-a],[.5,0],[.5,a],[a,.5],[0,.5],[-a,.5],[-.5,a],[-.5,0],[-.5,-a],[-a,-.5],[0,-.5],[a,-.5]])
    base*=np.array([width,length]); scale=min(width,length)
    height=scale*(.174 if shape=='asscher' else .153)
    depth=scale*(.49 if shape=='asscher' else .45)
    n=len(base)
    if shape=='asscher':
        levels=[(.09,-depth),(.31,-.73*depth),(.58,-.43*depth),(.82,-.18*depth),(1,-.12*units),(1,.12*units),(.83,.44*height),(.68,.75*height),(.54,height)]
    else:
        levels=[(.045,-depth),(.44,-.65*depth),(.78,-.26*depth),(1,-.11*units),(1,.11*units),(.77,.52*height),(.56,height)]
    rings=np.array([np.c_[centre+base*f,np.full(n,z+h)] for f,h in levels])
    if shape!='asscher':
        for i in (1,2,len(levels)-2):
            rings[i,:,2]+=np.tile([1,-1],n//2)*scale*.025
    out=[]
    for lo,hi in zip(rings,rings[1:]):
        for i in range(n):
            j=(i+1)%n
            if shape!='asscher' and i%2:
                out += [[lo[i],lo[j],hi[i]],[lo[j],hi[j],hi[i]]]
            else:
                out += [[lo[i],lo[j],hi[j]],[lo[i],hi[j],hi[i]]]
    for i in range(n):
        j=(i+1)%n
        out += [[[centre[0],centre[1],rings[0,0,2]],rings[0,j],rings[0,i]],[[centre[0],centre[1],rings[-1,0,2]],rings[-1,i],rings[-1,j]]]
    return np.array(out),z+height

def normals(tri):
    q=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    return q, q/np.maximum(np.linalg.norm(q,axis=1,keepdims=True),1e-12)

def clip_prongs(triangles, height, above):
    """Slice triangles without capping them and return their joining rim."""
    inside = triangles[:, :, 2] > height if above else triangles[:, :, 2] < height
    preserved = triangles[inside.all(1)]
    split, rim = [], []
    for face, kept in zip(triangles[inside.any(1) & ~inside.all(1)],
                          inside[inside.any(1) & ~inside.all(1)]):
        polygon = []
        for i in range(3):
            if kept[i] != kept[i-1]:
                a, b = sorted((face[i-1], face[i]), key=lambda v: v[2])
                point = a + (b-a)*((height-a[2])/(b[2]-a[2]))
                point[2] = height
                polygon.append(point)
                rim.append(point)
            if kept[i]:
                polygon.append(face[i])
        split.extend([polygon[0], polygon[i], polygon[i+1]] for i in range(1,len(polygon)-1))
    return np.concatenate([preserved, split]), np.unique(rim,axis=0)


def join_prong_rims(bottom, top):
    # Stitch the two convex sections by polar angle, keeping the winding outward.
    def ordered(rim):
        delta = rim[:,:2] - (rim[:,:2].min(0)+rim[:,:2].max(0))/2
        angles = np.arctan2(delta[:,1],delta[:,0])
        order = np.argsort(angles)
        return rim[order], angles[order]
    lower, a = ordered(bottom)
    upper, b = ordered(top)
    i = j = 0
    faces = []
    while i < len(a) or j < len(b):
        low = lower[(i-1)%len(a)]
        high = upper[(j-1)%len(b)]
        if j == len(b) or (i < len(a) and a[i] <= b[j]):
            faces.append([low,lower[i],high])
            i += 1
        else:
            faces.append([low,upper[j],high])
            j += 1
    return faces


def blend_prong_rims(lower_near, lower, upper, upper_near):
    # Match both bodies' surface slopes. A straight ruled join leaves a visible
    # horizontal ridge in polished gold under a moving studio reflection.
    angles = np.linspace(-np.pi, np.pi, 64, endpoint=False)
    def sample(rim):
        xy = rim[:,:2]
        delta = xy - (xy.min(0)+xy.max(0))/2
        positions = np.arctan2(delta[:,1],delta[:,0])
        return np.column_stack([np.interp(angles, positions, xy[:,axis], period=2*np.pi)
                                for axis in range(2)])
    bottom, top = sample(lower), sample(upper)
    low_z, high_z = lower[0,2], upper[0,2]
    span = high_z - low_z
    tangent_a = (bottom-sample(lower_near)) * span/(low_z-lower_near[0,2])
    tangent_b = (sample(upper_near)-top) * span/(upper_near[0,2]-high_z)
    faces = []
    previous = lower
    for t in np.linspace(0, 1, 8)[1:-1]:
        xy = ((2*t**3-3*t*t+1)*bottom + (t**3-2*t*t+t)*tangent_a
              + (-2*t**3+3*t*t)*top + (t**3-t*t)*tangent_b)
        loop = np.column_stack([xy,np.full(len(xy),low_z+t*span)])
        faces.extend(join_prong_rims(previous,loop))
        previous = loop
    faces.extend(join_prong_rims(previous,upper))
    return faces


def polish_claw_mesh(triangles):
    # One Loop subdivision rounds off the coarse CAD sections in the elbow.
    # Each closed surface retains its own vertices at the foot and gallery.
    points, index = np.unique(triangles.reshape(-1,3).round(5),axis=0,return_inverse=True)
    faces = index.reshape(-1,3)
    directed = np.stack([faces,np.roll(faces,-1,axis=1)],axis=-1).reshape(-1,2)
    edges, incident = np.unique(np.sort(directed,axis=1),axis=0,return_inverse=True)
    opposite = np.roll(faces,-2,axis=1).ravel()
    edge_points = .375*(points[edges[:,0]]+points[edges[:,1]])
    np.add.at(edge_points,incident,.125*points[opposite])
    neighbours = np.zeros_like(points)
    np.add.at(neighbours, edges[:,0], points[edges[:,1]])
    np.add.at(neighbours, edges[:,1], points[edges[:,0]])
    degree = np.bincount(edges.ravel(),minlength=len(points))
    weight = np.where(degree==3, 3./16., 3./(8.*degree))
    smooth = (1-degree*weight)[:,None]*points + weight[:,None]*neighbours
    a,b,c = faces.T
    ab,bc,ca = incident.reshape(-1,3).T + len(points)
    refined = np.concatenate([np.stack(face,axis=1) for face in
                              ((a,ab,ca),(b,bc,ab),(c,ca,bc),(ab,bc,ca))])
    return np.concatenate([smooth,edge_points])[refined]


def set_asscher_claws(mount, faces, prongs, centre, girdle_z, width, weight):
    # Use the actual finished round solitaire claw for this weight. Place the closed toe
    # on the Asscher’s clipped corner before dressing the visible flanks.
    reference = Path(__file__).resolve().parents[1] / f'public/models/solitaires-v1/round/{weight}.bin'
    data = reference.read_bytes()
    _, n, indices, facets = struct.unpack_from('<4sIII', data)
    metal = np.frombuffer(data,'<f4',n*6,16).reshape(-1,6)[:,:3].astype(float)
    offset = 16+n*24
    tris = np.frombuffer(data,'<u2',indices,offset).reshape(-1,3)
    stone = np.frombuffer(data,'<f4',facets*6,(offset+indices*2+3)//4*4).reshape(-1,6)[:,:3]
    radius = np.linalg.norm(stone[:,:2],axis=1)
    round_radius = radius.max()
    edge_z = stone[radius > .998*round_radius,2]
    round_girdle = (edge_z.min()+edge_z.max())/2
    scale = round_radius/3.25
    cap_mesh = metal[tris]
    caps, top = clip_prongs(cap_mesh,round_girdle-.73*scale,True)
    _, above = clip_prongs(cap_mesh,round_girdle-.56*scale,True)
    corner_radius = .41 * width * np.sqrt(2.)
    for points in (caps, top, above):
        xy = points[..., :2]
        xy += np.sign(xy) * ((corner_radius-round_radius-.22*scale)/np.sqrt(2.))
        xy += centre
        points[...,2] = girdle_z + .045*scale + 1.07*(points[...,2]-round_girdle)
    on_claw = prongs[faces[:,0]]
    stock = mount[faces[on_claw]]
    lower, bottom = clip_prongs(stock,girdle_z-2.20*scale,False)
    _, below = clip_prongs(stock,girdle_z-2.38*scale,False)
    joins = []
    for signs in ((1,1),(-1,1),(-1,-1),(1,-1)):
        rings = [rim[np.all((rim[:,:2]-centre)*signs > 0,axis=1)]
                 for rim in (below, bottom, top, above)]
        joins.extend(blend_prong_rims(*rings))
    claws = np.concatenate([lower, caps, joins])
    # Dress the outside and flanks of each claw, retaining its inside bearing.
    # Gradually leave stock at the foot and at the folded end of the claw.
    height = claws[...,2]
    progress = np.clip((height - 10.05)/(girdle_z - 10.05), 0., 1.)
    foot_blend = np.clip(progress/.44, 0., 1.)
    foot_blend = foot_blend**2 * (3.-2.*foot_blend)
    end_blend = np.clip((height-girdle_z)/(.52*scale), 0., 1.)
    dress = foot_blend * (1.-.52*end_blend**2*(3.-2.*end_blend))
    xy = claws[...,:2]-centre
    outward = np.sign(xy)/np.sqrt(2.)
    radial = np.sum(xy*outward, axis=2)
    flank = xy - radial[...,None]*outward
    seat = corner_radius + .75*scale - .57*np.maximum(girdle_z-height,0.)
    radial -= .21*dress*(radial-seat)
    # Carry the closed end back over the corner instead of narrowing the bearing.
    turn = np.clip(((height-girdle_z)/scale+.48)/.94, 0., 1.)
    radial -= .27*scale*turn**2*(3.-2.*turn)
    radial -= .10*scale*foot_blend*np.sin(np.pi*progress)**2
    claws[...,:2] = centre + radial[...,None]*outward + flank*(1.-.26*dress[...,None])
    surface = np.concatenate([mount[faces[~on_claw]],polish_claw_mesh(claws)])
    verts, ids = np.unique(surface.reshape(-1,3).round(5),axis=0,return_inverse=True)
    return verts, ids.reshape(-1,3)

def crown_height(gem, xy):
    """Find the visible crown facet at this point on the finished claw."""
    a, b, c = gem.transpose(1, 0, 2)
    ab, ac, q = b-a, c-a, xy-a[:, :2]
    det = ab[:,0]*ac[:,1] - ab[:,1]*ac[:,0]
    valid = np.abs(det) > 1.e-10
    det = np.where(valid, det, 1.)
    u = (q[:,0]*ac[:,1] - q[:,1]*ac[:,0])/det
    v = (ab[:,0]*q[:,1] - ab[:,1]*q[:,0])/det
    valid &= (u >= -1.e-7) & (v >= -1.e-7) & (u+v <= 1.+1.e-7)
    return (a[:,2] + u*ab[:,2] + v*ac[:,2])[valid].max()


def finish_corner_claws(mount, faces, prongs, centre, z, gem, casting, shape, corners=None):
    """Keep the gauge of the STL branch and dress the turned end on its crown facet."""
    from scipy.interpolate import CubicHermiteSpline, PchipInterpolator
    from scipy.spatial import ConvexHull
    on_prong = prongs[faces[:,0]]
    stock = mount[faces[on_prong]]
    # Measure the casting before adapting the Princess corners to a cushion.
    # The original shaft provides the width normal to each corner's radial axis.
    _, gauge_rim = clip_prongs(casting[faces[on_prong]], z, True)
    planes = ConvexHull(gem[:,:,:2].reshape(-1,2)-centre).equations
    angles = np.linspace(-np.pi,np.pi,48,endpoint=False)
    circle = np.column_stack((np.cos(angles),np.sin(angles)))
    # A heart has two lobe claws and a third, centred on its point.
    if corners is None:
        corners = ((1,1),(-1,1),(0,-1)) if shape=='heart' else ((1,1),(-1,1),(-1,-1),(1,-1))
    def quadrant(section, signs):
        keep = (section[:,:2]-centre)*signs > 0
        return section[np.all(keep | (np.array(signs)==0),axis=1)]
    def shaft_width(signs):
        raw = quadrant(gauge_rim,signs)[:,:2]
        axis = (raw.max(0)+raw.min(0))*.5-centre
        axis /= np.linalg.norm(axis)
        return np.ptp(raw @ np.array([-axis[1],axis[0]]))
    widths = [shaft_width(signs) for signs in corners]
    # Preserve the Radiant casting up to its bearing. Start the Princess join
    # lower down so its original two-lobed stock resolves into one claw.
    cut = z - (2.12 if shape=='cushion' else 1.03)*np.mean(widths)
    lower,rims = clip_prongs(stock,cut,False)
    _,below = clip_prongs(stock,cut-.12,False)
    new_faces = []
    for signs,gauge in zip(corners,widths):
        rim,previous = quadrant(rims,signs),quadrant(below,signs)
        xy = rim[:,:2]
        origin = (xy.min(0)+xy.max(0))/2
        prev = previous[:,:2]
        tangent = (origin-(prev.min(0)+prev.max(0))/2)/.12
        radius = np.linalg.norm(origin-centre)
        outward = (origin-centre)/radius
        across = np.array([-outward[1],outward[0]])
        denom = planes[:,:2] @ outward
        edge = np.min(-planes[denom>0,2]/denom[denom>0])
        # The upper Princess shaft widens slightly when mapped to the rounded corner.
        # Dress that excess on the finished head, preserving the original root section.
        finish = gauge*(.94 if shape=='cushion' else 1.)
        # On the heart the cast shoulders already cover the bearing. File the
        # rounded casting cap off, leaving a short inward-facing talon.
        reach = .78*gauge if shape=='heart' else .83*finish
        tip_xy = centre+(edge-reach)*outward
        end_z = crown_height(gem,tip_xy)
        local = np.column_stack([(xy-origin)@outward,(xy-origin)@across])
        theta = np.arctan2(local[:,1],local[:,0])
        radii = np.ptp(local,axis=0)*.5
        sampled = np.column_stack([np.interp(angles,theta,local[:,k],period=2*np.pi)
                                   for k in range(2)])
        unit = sampled/radii
        if shape=='heart':
            # The heart's three original stems have a round cross section.
            # File both flanks progressively as they turn onto the crown. The
            # last 0.7 shaft diameters have an actual triangular footprint.
            ts = [0,.37,.53,.65,.74,.87,1.]
            shaft_r = PchipInterpolator(ts, [radius,edge+.09*gauge,edge+.13*gauge,
                edge+.055*gauge,edge-.10*gauge,edge-.44*gauge,edge-reach])
            bearing_z = crown_height(gem,centre+(edge-.10*gauge)*outward)
            heel_h = PchipInterpolator(ts[:5], [cut,z-.40*gauge,z-.16*gauge,
                z+.06*gauge,bearing_z+.09*gauge])
            section = PchipInterpolator(ts,[radii,[.415*gauge,.40*gauge],
                [.32*gauge,.325*gauge],[.235*gauge,.30*gauge],[.16*gauge,.255*gauge],
                [.083*gauge,.127*gauge],[0.,0.]])
        else:
            inset = .29*gauge
            crown_z = crown_height(gem,centre+(edge-inset)*outward)
            height = z-cut
            # The thick heel rolls over the girdle. The inner half is a single
            # polished talon whose underside follows the facet all the way to its point.
            t = [0,.43,.63,.79,1.]
            curve = CubicHermiteSpline(t,
                [[radius,cut], [edge+.23*gauge,z-.25*gauge],
                 [edge+.15*gauge,z+.17*gauge], [edge-inset,crown_z+.17*gauge],
                 [edge-reach,end_z-.008]],
                [[(tangent@outward)*height*1.7,height*1.7],
                 [.20*gauge,1.98*gauge],[-1.40*gauge,1.35*gauge],
                 [-2.66*gauge,.36*gauge],[-2.50*gauge,.08*gauge]])
            # Keep full stock through the elbow. Only the last part narrows on the stone.
            section = PchipInterpolator([0,.33,.50,.63,.79,.91,1.],
                [radii, [.50*finish,.52*finish], [.49*finish,.52*finish],
                 [.38*finish,.49*finish], [.22*finish,.335*finish], [.096*finish,.16*finish], [0.,0.]])
        previous_loop = rim
        for u in np.linspace(0,1,49 if shape=='heart' else 41)[1:-1]:
            if shape=='heart':
                r,dr = shaft_r(u),shaft_r(u,1)
                if u<=.74:
                    h,dh = heel_h(u),heel_h(u,1)
                else:
                    # Follow this particular lobe or point facet to its end.
                    # This keeps the thin tip visible on steep heart facets and
                    # embeds its underside along the entire on-stone bearing.
                    r_prev,r_next = shaft_r(u-.0001),shaft_r(u+.0001)
                    slope = (crown_height(gem,centre+r_next*outward) -
                             crown_height(gem,centre+r_prev*outward))/(r_next-r_prev)
                    h = crown_height(gem,centre+r*outward)+.09*gauge*(1-u)/.26
                    dh = slope*dr - .09*gauge/.26
            else:
                r,h = curve(u)
                dr,dh = curve(u,1)
            angle = np.arctan2(-dr,dh) * min(1.,u/.30)
            up = np.r_[outward*np.cos(angle),np.sin(angle)]
            sx,sy = section(u)
            blend = min(1.,u/.33)
            blend = blend**2*(3-2*blend)
            contour = (1-blend)*unit+blend*circle
            loop = (np.r_[centre+outward*r,h]+(contour[:,0]*sx)[:,None]*up
                    +(contour[:,1]*sy)[:,None]*np.r_[across,0])
            if previous_loop is rim:
                new_faces.extend(join_prong_rims(previous_loop,loop))
            else:
                for a,b,c,d in zip(previous_loop,np.roll(previous_loop,-1,axis=0),np.roll(loop,-1,axis=0),loop):
                    new_faces.extend(([a,b,c],[a,c,d]))
            previous_loop = loop
        tip = np.r_[tip_xy,end_z + (.001 if shape=='heart' else -.008)]
        new_faces.extend([a,b,tip] for a,b in zip(previous_loop,np.roll(previous_loop,-1,axis=0)))
    surface = np.concatenate([mount[faces[~on_prong]],lower,new_faces])
    vertices, index = np.unique(surface.reshape(-1,3).round(5),axis=0,return_inverse=True)
    return vertices,index.reshape(-1,3)


def build(shape, take, target, src):
    vertices,faces,shank,rail=source(src)
    # Retain each mounting's original gallery, including the heart-shaped rail.
    girdle = vertices[rail]
    dims=girdle.max(0)-girdle.min(0)
    centre=(girdle.max(0)+girdle.min(0))[:2]/2
    z=float(girdle[:,2].max()+.15*dims[0])
    factor=np.ones(2)
    if target==400: factor[:]=(4/3)**(1/3)
    if shape=='radiant' and target==150: factor[:]=[5.5/6,7.5/8]
    if shape=='cushion':
        side = CUSHION_SIDES[f'{target/100:g}']
        factor = side / dims[:2]
    mount=vertices.copy()
    # Adjust only the basket above its attachment, not the ring body.
    high=np.clip((mount[:,2]-9.2)/max(z-9.2,.01),0,1)*(~shank)
    mount[:,:2]+=(mount[:,:2]-centre)*(factor-1)*high[:,None]
    mount[:,2]+=np.maximum(mount[:,2]-9.3,0)*(np.sqrt(np.prod(factor))-1)*high
    casting = mount.copy() if shape=='cushion' else mount
    if shape=='cushion':
        offset = mount[:,:2] - centre
        # Preserve the original four feet at the shank, then round the basket and rail together.
        blend = np.clip((mount[:,2]-9.25)/2.4,0,1)*(~shank)
        mount[:,:2] += (cushion_outline(offset)-offset)*blend[:,None]
    centre=centre.copy()
    # Seat the girdle directly above the original gallery rail.
    z = mount[rail,2].max() + .05*dims[0]*factor[0]
    if shape=='cushion':
        gem,table = cushion_stone(side, z, centre)
    else:
        gem,table=gemstone(shape,dims[0]*factor[0],dims[1]*factor[1],centre,z,1.)
    # Turn over the free tips along the girdle; base/prong sweep remains the supplied mounting.
    if shape == 'asscher':
        mount, faces = set_asscher_claws(mount, faces, ~shank & ~rail, centre, z, dims[0]*factor[0], target)
    else:
        mount, faces = finish_corner_claws(mount, faces, ~shank & ~rail, centre, z, gem, casting, shape)
    mapped,ids=np.unique(faces.ravel(),return_inverse=True)
    points=mount[mapped]; faces=ids.reshape(-1,3)
    cross,_=normals(points[faces]); n=np.zeros_like(points)
    for col in range(3): np.add.at(n,faces[:,col],cross)
    n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
    _,dn=normals(gem)
    d=np.concatenate([gem,np.repeat(dn[:,None,:],3,axis=1)],axis=2).reshape(-1,6)
    if len(points)>65535:
        raise ValueError(f'{shape} exceeds the DN3D index limit')
    pad=b'\0'*((-len(faces.ravel())*2)%4)
    return struct.pack('<4sIII',b'DN3D',len(points),faces.size,len(d))+np.c_[points,n].astype('<f4').tobytes()+faces.astype('<u2').tobytes()+pad+d.astype('<f4').tobytes()

def main():
    p=argparse.ArgumentParser();p.add_argument('stl_dir',type=Path);p.add_argument('--base',type=Path,default=Path('public/models/solitaires-v1')); p.add_argument('--shapes',nargs='+',choices=SHAPES,default=list(SHAPES)); a=p.parse_args()
    for shape in a.shapes:
        name=SHAPES[shape]
        dest=a.base/shape
        dest.mkdir(parents=True,exist_ok=True)
        for ct in WEIGHTS:
            exact=a.stl_dir/f'nhan9434 {name} {ct/100:g}ct.stl'
            take=ct if exact.exists() else 300 if ct==400 else 200
            src=a.stl_dir/f'nhan9434 {name} {take/100:g}ct.stl'
            (dest/f'{ct}.bin').write_bytes(build(shape,take,ct,src))
            print(shape,ct,'mounting',src.name)
if __name__=='__main__': main()
