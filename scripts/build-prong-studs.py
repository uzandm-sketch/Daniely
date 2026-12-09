"""Build two-gallery stud display meshes in mm, using the existing faceted stones and bearing fitter."""
import argparse
import gzip
import importlib.util
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline, CubicHermiteSpline
from scipy.spatial import ConvexHull, cKDTree

folder = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("pendant", folder / "build-pendant-models.py")
cad = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cad)
weights = (100,150,200,250,300)
basket_cuts = ("oval","pear","marquise","princess","emerald","radiant","cushion","asscher","heart")
theta = np.linspace(0, 2*np.pi, 24, endpoint=False)


def sweep(path, radius, width=None):
    """A capped tube, or a flattened round-edged ribbon when width is supplied."""
    path = np.asarray(path)
    tangent = cad.unit(np.gradient(path, axis=0))
    seed = np.eye(3)[np.argmin(abs(tangent).max(axis=0))]
    side = cad.unit(np.cross(tangent, seed))
    normal = np.cross(tangent, side)
    radii = np.broadcast_to(radius, len(path))
    widths = radii if width is None else np.broadcast_to(width,len(path))
    rows = (path[:,None,:] + (radii[:,None] * np.cos(theta))[:,:,None] * side[:,None,:]
            + (widths[:,None] * np.sin(theta))[:,:,None] * normal[:,None,:])
    grid = np.arange(len(path)*len(theta)).reshape(len(path),-1)
    b = np.roll(grid,-1,axis=1)
    wall = np.stack([grid[:-1],b[:-1],b[1:],grid[:-1],b[1:],grid[1:]],axis=-1).reshape(-1,3)
    pts = np.vstack([rows.reshape(-1,3),path[0],path[-1]])
    ends = [np.column_stack([b[0],grid[0],np.full(len(theta),len(pts)-2)]),
            np.column_stack([grid[-1],b[-1],np.full(len(theta),len(pts)-1)])]
    return pts, np.vstack([wall,*ends])


def butterfly(base_z):
    """The two curved spring leaves grip a smooth post behind the contact plate."""
    plate_z = base_z - 6.0
    around = np.column_stack([np.cos(theta),np.sin(theta)])
    profile = [(.44,-.13),(2.05,-.13),(2.22,-.02),(2.19,.09),(2.04,.16),(.44,.16)]
    plate = cad.periodic_surface([cad.circle_row(around,np.full(len(theta),r),plate_z+z) for r,z in profile])
    scroll = np.array([[1.92,-.01],[2.29,-.28],[2.48,-.93],[2.37,-1.60],
                       [1.90,-2.04],[1.21,-2.07],[.65,-1.72],[.45,-1.21],[.40,-.88]])
    curve = CubicSpline(np.arange(len(scroll)),scroll)(np.linspace(0,len(scroll)-1,80))
    parts = [plate]
    for sign in (-1,1):
        coords = np.column_stack([sign*curve[:,0],np.zeros(len(curve)),plate_z+curve[:,1]])
        parts.append(sweep(coords,.12,.58))
    z = base_z+np.array([-9.5,-9.48,-9.44,-9.35,-9.23,-8.75,-8.71,-8.65,-8.48,-8.4,-8.36,-8.,-5.,-2.,0,.08])
    radius = PchipInterpolator([-9.5,-9.44,-9.23,-8.75,-8.65,-8.48,-8.36,0,.08],
                               [.025,.21,.42,.42,.34,.34,.42,.42,.42])(z-base_z)
    parts.append(sweep(np.column_stack([np.zeros_like(z),np.zeros_like(z),z]), radius))
    return parts


@lru_cache
def master(cut,weight):
    return cad.stone(cut,weight)


def fitted_stone(cut,weight):
    if weight in cad.WEIGHTS:
        return master(cut,weight)
    if weight < 100:
        return master(cut,100)*np.cbrt(weight/100)
    low = max(w for w in cad.WEIGHTS if w < weight)
    high = min(w for w in cad.WEIGHTS if w > weight)
    alpha = (np.cbrt(weight)-np.cbrt(low))/(np.cbrt(high)-np.cbrt(low))
    a,b = master(cut,low),master(cut,high)
    dims_a = np.ptp(a,axis=(0,1))
    dims_b = np.ptp(b,axis=(0,1))
    return a * ((1-alpha)+alpha*dims_b/dims_a)


def contour_offset(points, radial_directions):
    """True parallel offset of a convex plan contour, including the pointed ends."""
    planes = ConvexHull(points).equations
    dots = planes[:,:2] @ radial_directions.T
    valid = dots > 1e-8
    def offset(distance):
        return np.min(np.divide(-planes[:,2,None]+distance, dots,
                      out=np.full_like(dots,np.inf), where=valid), axis=0)
    return offset


def heart_contour_offset(points, rays):
    """Offset the two lobes and the cleft without bridging the cleft."""
    loop = np.vstack([points, points[0]])
    arc_length = np.r_[0., np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))]
    sample_count = int(np.ceil(arc_length[-1] / .005))
    stations = np.linspace(0, arc_length[-1], sample_count, endpoint=False)
    samples = np.column_stack([np.interp(stations, arc_length, loop[:, i]) for i in range(2)])
    boundary = cKDTree(samples)
    edges = np.stack([loop[:-1], loop[1:]], axis=1)
    outer = cad.bearing.radii(edges, rays)

    @lru_cache
    def inset(distance):
        if distance == 0:
            return outer
        if distance > 0:
            raise ValueError("Heart galleries require inward offsets")
        lower, upper = np.zeros_like(outer), outer.copy()
        for _ in range(16):
            middle = (lower + upper) * .5
            inside = boundary.query(middle[:, None] * rays)[0] >= -distance
            lower = np.where(inside, middle, lower)
            upper = np.where(inside, upper, middle)
        return .5 * (lower + upper)
    return inset


def basket_bands(tri, outline, gauge, cut=None):
    # The polished upper rail is almost vertical outside, with the bearing
    # relieved on the inside to match horizontal sections of this pavilion.
    rays = cad.RAYS[::8]
    parallel_offset = heart_contour_offset if cut=="heart" else contour_offset
    upper_offset = parallel_offset(cad.RAYS*outline[:,None], rays)
    tall, wide = .84*gauge, .67*gauge
    # Start near the girdle, then move down just enough to retain full metal
    # at the centre of the rail. Fit the lip locally at the highest facets.
    top = -.20*gauge
    while np.any(cad.bearing.radii(cad.section(tri,top-tall*.52),rays)+.012 >
                 upper_offset(-.075-wide)):
        top -= .025
        if top < -1.8*gauge:
            raise ValueError("Could not fit the upper bearing within the silhouette")
    # Section traverses the bottom, outside, top lip, and inner bearing.
    # Rounded corners catch a continuous highlight along both gallery edges.
    section = [(0.18,0),(.82,0),(.94,.035),(1,.12),(1,.50),(1,.85),
               (.965,.94),(.88,.99),(.78,1),(.21,1),(.11,.985),
               (.04,.94),(0,.86),(0,.70),(0,.50),(0,.33),(0,.13),(.045,.05)]
    upper=[]
    for across,level in section:
        z=top-(1-level)*tall
        outside=-.075-(1-level)*.055*gauge
        desired=upper_offset(outside-wide+across*wide)
        pavilion=cad.bearing.radii(cad.section(tri,z),rays)+.012
        outer=upper_offset(outside)
        # At the top, feather the inner face into the stone bearing; throughout
        # the lower rail the thickness remains the specified stock section.
        fitted=pavilion+across*(outer-pavilion)
        upper.append(cad.circle_row(rays,np.maximum(desired,fitted),z))
    upper=cad.periodic_surface(upper)

    # Register the outside of the two bands about the same centre. Use the
    # actual upper mid-section, including the fitted pear tip, as the template.
    upper_plan = upper[0].reshape(-1,len(rays),3)[section.index((1,.50)),:,:2]
    centre = (upper_plan.max(0)+upper_plan.min(0))*.5
    lower_plan = centre + .90*(upper_plan-centre)
    lower_offset = parallel_offset(lower_plan,rays)
    anchor_radii = lower_offset(-.15*gauge)
    foot_outline = np.interp(cad.ANGLES,cad.ANGLES[::8],anchor_radii,period=2*np.pi)
    base = tri[:,:,2].min()-.67*gauge
    lower_height, lower_width = .76*gauge, .84*gauge
    foot=[cad.circle_row(rays,lower_offset((across-1)*lower_width),
                          base+(level-.5)*lower_height) for across,level in section]
    return upper,cad.periodic_surface(foot),foot_outline,base


def loft(grid, start, end):
    """Cap a succession of closed counter-clockwise horizontal sections."""
    rows, sides = grid.shape[:2]
    ids = np.arange(rows*sides).reshape(rows,sides)
    next_side = np.roll(ids, -1, axis=1)
    faces = np.stack([ids[:-1],next_side[:-1],next_side[1:],
                      ids[:-1],next_side[1:],ids[1:]],axis=-1).reshape(-1,3)
    vertices = np.vstack([grid.reshape(-1,3), start, end])
    caps = [np.column_stack([next_side[0],ids[0],np.full(sides,len(vertices)-2)]),
            np.column_stack([ids[-1],next_side[-1],np.full(sides,len(vertices)-1)])]
    return vertices, np.vstack([faces,*caps])


def straight_upright(upper, foot, base, angle, end_z, end_radius, gauge):
    """Keep the exposed stem straight. Only the crown-side end turns into a claw."""
    rows = upper[0].reshape(-1,256,3)
    mid = .5*(rows[:,0,2].min()+rows[:,0,2].max())
    ray = np.array([np.cos(angle),np.sin(angle)])
    _,outer = cad.bearing_limits(rows, np.array([[*ray,mid]]))
    rail_radius = outer[0]-.15*gauge
    root = cad.radius(foot,angle)
    slope = (rail_radius-root)/(mid-base)
    straight_z = np.linspace(base,mid,22)
    top_z = np.linspace(mid,end_z,11)[1:]
    bend = CubicHermiteSpline([mid,end_z],[rail_radius,end_radius],[slope,0.])
    radius = np.r_[root+slope*(straight_z-base),bend(top_z)]
    z = np.r_[straight_z,top_z]
    transition = np.clip((z-mid)/(end_z-mid),0,1)
    transition *= transition*(3-2*transition)
    return radius,z,transition


def shoulder_claw(tri, contour, upper, foot, base, angle, gauge):
    ray = np.array([np.cos(angle),np.sin(angle)])
    across = np.array([-ray[1],ray[0]])
    edge = cad.radius(contour,angle)
    shaft = edge+.115*gauge
    r0,z0,blend = straight_upright(upper,foot,base,angle,.11*gauge,shaft+.01*gauge,gauge)
    reach = .62*gauge
    z_tip = cad.crown_height(tri,ray,edge-reach)+.013
    t=np.linspace(0,1,28)[1:]; u=1-t
    r1=u**3*r0[-1] + 3*u*u*t*(shaft+.015*gauge) + 3*u*t*t*(edge-.31*gauge) + t**3*(edge-reach)
    z1=u**3*z0[-1] + 3*u*u*t*(z0[-1]+.40*gauge) + 3*u*t*t*(z_tip+.14*gauge) + t**3*z_tip
    r,z=np.r_[r0,r1],np.r_[z0,z1]
    slope = cad.unit(np.stack([np.gradient(r),np.gradient(z)],axis=1))
    # A smooth almond-shaped polished nose; one terminal point shared by all faces.
    width=np.r_[.47-.065*blend, .405*np.sqrt(1-t)*(.99+.07*np.sin(np.pi*t))]*gauge
    thick=np.r_[.46-.085*blend, .375*(1-t)**.70]*gauge
    dr = thick[:-1,None]*np.cos(theta)
    radial=r[:-1,None]+dr*slope[:-1,1,None]
    xy=radial[:,:,None]*ray+(width[:-1,None]*np.sin(theta))[:,:,None]*across
    grid=np.dstack([xy,z[:-1,None]-dr*slope[:-1,0,None]])
    return loft(grid,np.r_[r0[0]*ray,base],np.r_[r[-1]*ray,z[-1]])


def tip_guard(tri, contour, upper, foot, base, sign, gauge, rotation=0.):
    # One solid V-chevron guards the end. The lower round upright widens into
    # two wings following the real left/right girdle flanks. Each wing folds
    # over the local crown, leaving the space between the wings open.
    angle = sign*np.pi/2 + rotation
    cosine, sine = np.cos(rotation), np.sin(rotation)
    turn = np.array([[cosine, -sine], [sine, cosine]])
    xy = (cad.RAYS * contour[:,None]) @ turn
    idx = xy[:,1]*sign > .45*cad.radius(contour,angle)
    side = xy[idx]
    side = side[np.argsort(side[:,0])]
    def edge(x):
        return np.interp(x,side[:,0],sign*side[:,1])
    tip=edge(0.)
    bend,z0,blend = straight_upright(upper,foot,base,angle,.035*gauge,tip+.12*gauge,gauge)
    wings = (.48+.15*blend)*gauge
    thickness = (.46-.25*blend)*gauge
    rings = []
    for z, middle, w, thick, v in zip(z0,bend,wings,thickness,blend):
        x=w*np.cos(theta)
        y=middle+v*(edge(x)-tip)+thick*np.sin(theta)
        rings.append(np.column_stack([x,sign*y,np.full(len(x),z)]))
    # Finish with a rounded closed top bridging the crown facet and girdle.
    # The contact line turns down on the actual crown at both flanks.
    end_x=.59*gauge*np.cos(theta)
    end_y=edge(end_x)-.32*gauge+.21*gauge*.38*np.sin(theta)
    end_pts=np.column_stack([end_x,sign*end_y]) @ turn.T
    top=np.array([cad.crown_height(tri,cad.unit(p),np.linalg.norm(p)) for p in end_pts])
    for t in np.linspace(0,1,19)[1:]:
        x=(.63-.04*t)*gauge*np.cos(theta)
        d=gauge*(.12*np.cos(np.pi*t/2)-.32*np.sin(np.pi*t/2))
        y=edge(x)+d+.21*gauge*(1-.62*t)*np.sin(theta)
        z=.035*gauge*(1-t)+(top+.025*gauge)*t+.105*gauge*np.sin(np.pi*t)
        rings.append(np.column_stack([x,sign*y,z]))
    # The cap is concave in plan: span matched flank points on either side
    # of the section rather than filling the V with a radial triangle fan.
    grid=np.asarray(rings)
    grid[:,:,:2]=grid[:,:,:2] @ turn.T
    if sign<0:
        grid=grid[:,::-1]
    v,f=loft(grid,grid[0].mean(axis=0),grid[-1].mean(axis=0))
    sides=grid.shape[1]
    f=f[:-sides]
    order=np.arange(sides) if sign>0 else np.arange(sides)[::-1]
    bridge=[]
    for j in range(sides//2):
        pairs=[j,(j+1)%sides,(-j-1)%sides,(-j)%sides]
        indices=[]
        for k in pairs:
            if int(order[k]) not in indices: indices.append(int(order[k]))
        if sign<0: indices.reverse()
        for p in range(1,len(indices)-1): bridge.append([indices[0],indices[p],indices[p+1]])
    return v[:-1],np.vstack([f,np.array(bridge)+(len(grid)-1)*sides])


def fancy_fittings(base, spine, gauge, upper):
    # A low, flat central bridge solders the straight post to both sides of
    # the foot while leaving the pavilion fully open.
    plan = upper[0].reshape(-1,256,3)[:,:,:2]
    centre=(plan.max(axis=(0,1))+plan.min(axis=(0,1)))*.5
    xy=cad.RAYS*spine[:,None]
    side=xy[xy[:,0]>0]
    side=side[np.argsort(side[:,1])]
    half_width=np.interp(centre[1],side[:,1],side[:,0])-centre[0]
    xx=np.linspace(-half_width,half_width,25)
    bridge=sweep(np.column_stack([xx+centre[0],np.full_like(xx,centre[1]),
                                 np.full_like(xx,base)]),.37*gauge,.30*gauge)
    hardware=butterfly(base)
    # The spring back is stamped from one folded sheet. Its front plate has a
    # narrow waist, rounded shoulders and the same unobstructed centre hole.
    p,faces=hardware[0]
    radius=np.linalg.norm(p[:,:2],axis=1)
    border=np.clip((radius-.50)/1.45,0,1)
    p[:,1] *= 1-border*(.43+.08*np.cos(2*np.arctan2(p[:,1],p[:,0])))
    # Clock the spring around the post so that its leaves are distinguishable
    # in the profile and its narrow waist stays behind the stone from the front.
    a=np.radians(75)
    turn=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]])
    for vertices,_ in hardware:
        vertices[:,:2]=vertices[:,:2]@turn+centre
    return [bridge,*hardware]


def build(cut, weight):
    tri = fitted_stone(cut,weight)
    xyz = tri.reshape(-1,3)
    r = cad.outline(tri)
    axes = np.ptp(xyz[:,:2],axis=0)/2
    gauge = (np.sqrt(axes.prod()/17.5))**.3
    upper,foot,spine,base=basket_bands(tri,r,gauge,cut)
    assert base+.38*gauge < xyz[:,2].min()
    parts=[upper,foot]
    angles = np.radians(cad.prong_angles(cut, axes))
    if cut=="princess":
        for angle in angles:
            parts.append(tip_guard(tri, r, upper, spine, base, 1, gauge, rotation=angle-np.pi/2))
        angles=[]
    elif cut=="heart":
        parts.append(tip_guard(tri,r,upper,spine,base,-1,gauge))
        angles=angles[:2]
    elif cut in ("pear","marquise"):
        angles=[]
        girdle=cad.RAYS*r[:,None]
        for sign in ((-1,) if cut=="pear" else (-1,1)):
            side=girdle[(girdle[:,0]>0)&(sign*girdle[:,1]>0)]
            y=sign*np.max(sign*side[:,1])*(.51 if cut=="pear" else .47)
            point=side[np.argmin(abs(side[:,1]-y))]
            a=np.arctan2(point[1],point[0])
            angles.extend((a,np.pi-a))
        for sign in ((1,) if cut=="pear" else (-1,1)):
            parts.append(tip_guard(tri,r,upper,spine,base,sign,gauge))
    for angle in angles:
        parts.append(shoulder_claw(tri,r,upper,spine,base,angle,gauge))
    parts.extend(fancy_fittings(base,spine,gauge,upper))
    vs, fs, count = [], [], 0
    # Centre the full mounted stud in the common viewer, with the stone facing the camera.
    def orient(points):
        return cad.orient(points + [0,0,(9.5-base+xyz[:,2].min())/2])*1.63
    for v,f in parts:
        vs.append(np.column_stack([orient(v),cad.orient(cad.normals(v,f))]))
        fs.append(f+count)
        count+=len(v)
    assert count<65536
    gn = cad.unit(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])).repeat(3,axis=0)
    gem = np.column_stack([orient(xyz),cad.orient(gn)])
    data = cad.encode_mounting(np.vstack(vs),np.vstack(fs),gem)
    out = cad.MODELS/"prong-studs"/cut/f"{weight}.bin"
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    return round(float(np.ptp(xyz[:,1])),3)


if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cut", choices=basket_cuts, nargs="+", default=basket_cuts)
    parser.add_argument("--weights", choices=weights, type=int, nargs="+", default=weights)
    args = parser.parse_args()
    lengths = {}
    for name in args.cut:
        lengths[name] = {str(size): build(name, size) for size in args.weights}
        print(name,flush=True)
    path = cad.ROOT / "lib/prong-stud-lengths.json"
    dimensions = json.loads(path.read_text()) if path.exists() else {}
    for name, values in lengths.items():
        dimensions.setdefault(name, {}).update(values)
        dimensions[name] = dict(sorted(dimensions[name].items(), key=lambda pair: int(pair[0])))
    path.write_text(json.dumps(dimensions,indent=2)+"\n")
