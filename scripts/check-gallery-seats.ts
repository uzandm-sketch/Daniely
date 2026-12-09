// Validate the meshes used by the 360° viewer. All distances are model millimetres.
// The catalogue staging uses Z as depth on rings and -Y on the pendants.
import { readFileSync } from "node:fs";
import { readMounting, type Mounting } from "../lib/orbit/model";
import { composeRing } from "../lib/ring-studio/compose";
import { products, solitairePendantCut } from "../lib/catalog";
import { mountingDirectory } from "../lib/solitaire-crowns";
import { composeCreation } from "../lib/ring-studio/creator";
type Segment = [
    number,
    number,
    number,
    number
];
function segments(vertices: Float32Array, indices: Mounting["indices"] | undefined, z: number, pendant: boolean): Segment[] {
    const result: Segment[] = [];
    const h = pendant ? 1 : 2, y = pendant ? 2 : 1, sign = pendant ? -1 : 1;
    for (let i = 0; i < (indices?.length ?? vertices.length / 6); i += 3) {
        const points: number[] = [];
        for (let j = 0; j < 3; j++) {
            const k = i + j, l = i + (j + 1) % 3, a = 6 * (indices?.[k] ?? k), b = 6 * (indices?.[l] ?? l);
            const za = sign * vertices[a + h], zb = sign * vertices[b + h];
            if ((za > z) === (zb > z))
                continue;
            const t = (z - za) / (zb - za);
            points.push(vertices[a] + t * (vertices[b] - vertices[a]), vertices[a + y] + t * (vertices[b + y] - vertices[a + y]));
        }
        if (points.length === 4)
            result.push(points as Segment);
    }
    return result;
}
function girdle(verts: Float32Array, pendant: boolean) {
    const depths = new Map<number, Map<string, [
        number,
        number
    ]>>(), sign = pendant ? -1 : 1;
    for (let i = 0; i < verts.length; i += 6) {
        const h = Math.round(sign * verts[i + (pendant ? 1 : 2)] * 1000) / 1000;
        const pts = depths.get(h) ?? new Map();
        const x = verts[i], y = verts[i + (pendant ? 2 : 1)];
        pts.set(x + "," + y, [x, y]);
        depths.set(h, pts);
    }
    const levels = [...depths].map(([depth, pts]) => {
        const list = [...pts.values()].sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
        const area = list.reduce((s, p, i) => { const q = list[(i + 1) % list.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0) / 2;
        return { depth, area };
    });
    const max = Math.max(...levels.map(v => v.area));
    return Math.min(...levels.filter(v => v.area >= max * .997 && v.area > 0).map(v => v.depth));
}
function hits(segs: Segment[], x: number, y: number) {
    const result = [];
    for (const [ax, ay, bx, by] of segs) {
        const dx = bx - ax, dy = by - ay, den = x * dy - y * dx;
        if (Math.abs(den) < 1e-12)
            continue;
        const t = (ax * y - ay * x) / den, r = (ax * dy - ay * dx) / den;
        if (t >= -.000001 && t <= 1.000001 && r > 0)
            result.push(r);
    }
    return result;
}
const results: {
    label: string;
    worst: number;
    clearance: number;
}[] = [];
function culetClearance(m: Mounting, gem: Float32Array, pendant: boolean) {
    const vertical = pendant ? 1 : 2, horizontal = pendant ? 2 : 1, sign = pendant ? -1 : 1;
    let lowest = Infinity, x = 0, y = 0, n = 0;
    for (let k = 0; k < gem.length; k += 6)
        lowest = Math.min(lowest, gem[k + vertical] * sign);
    for (let k = 0; k < gem.length; k += 6)
        if (gem[k + vertical] * sign <= lowest + .00001) {
            x += gem[k];
            y += gem[k + horizontal];
            n++;
        }
    x /= n;
    y /= n;
    let closest = -Infinity;
    for (let i = 0; i < m.indices.length; i += 3) {
        const a = m.indices[i] * 6, b = m.indices[i + 1] * 6, c = m.indices[i + 2] * 6, v = m.metal;
        const dx = v[b] - v[a], dy = v[b + horizontal] - v[a + horizontal], ex = v[c] - v[a], ey = v[c + horizontal] - v[a + horizontal];
        const det = dx * ey - dy * ex;
        if (Math.abs(det) < 1e-10)
            continue;
        const u = ((x - v[a]) * ey - (y - v[a + horizontal]) * ex) / det, t = (dx * (y - v[a + horizontal]) - dy * (x - v[a])) / det;
        if (u < 0 || t < 0 || u + t > 1)
            continue;
        const z = sign * (v[a + vertical] + u * (v[b + vertical] - v[a + vertical]) + t * (v[c + vertical] - v[a + vertical]));
        closest = Math.max(closest, z);
    }
    return lowest - closest;
}
function hiddenHaloBearingHeight(diamond: Float32Array, centreLength: number) {
    // The first table vertex of each 64-facet brilliant lies on its optical
    // axis. On the hidden gallery that axis is horizontal, even on a curved rail.
    for (let i = centreLength; i < diamond.length; i += 64 * 18)
        if (Math.abs(diamond[i + 5]) < .0001)
            return diamond[i + 2] + .12;
    throw new Error("Hidden halo has no side-facing brilliant.");
}
function audit(label: string, m: Mounting, n: number, pendant = false, hiddenHalo = false) {
    const gem = m.diamond.subarray(0, n), lower = girdle(gem, pendant);
    const clearance = culetClearance(m, gem, pendant);
    // Sample through the fitted bearing. On a hidden halo it is recessed behind the melee.
    const z = hiddenHalo ? hiddenHaloBearingHeight(m.diamond, n) : lower - .11;
    const gs = segments(gem, undefined, z, pendant), ms = segments(m.metal, m.indices, z, pendant);
    const gaps = [];
    for (let i = 0; i < 180; i++) {
        const a = (i + .321) * Math.PI / 90, x = Math.cos(a), y = Math.sin(a);
        const r = Math.max(...hits(gs, x, y));
        const metal = hits(ms, x, y).sort((a, b) => a - b);
        // A girdle directly passing through a claw/bearing is also supported here.
        let d = Math.min(...metal.map(v => Math.abs(v - r)));
        if (metal.filter(v => v > r).length % 2 === 1)
            d = 0;
        gaps.push(d);
    }
    results.push({ label, worst: Math.max(...gaps), clearance });
}
const bases = new Map<string, Mounting>();
for (const p of products)
    for (const ct of p.ct) {
        const pendant = solitairePendantCut(p.id);
        const filename = 'public' + (pendant ? '/models/pendant-' + pendant : mountingDirectory(p.cut, p.id, ct)) + '/' + ct * 100 + '.bin';
        if (!bases.has(filename)) {
            const b = readFileSync(filename);
            bases.set(filename, readMounting(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer));
        }
        const base = bases.get(filename)!;
        const model = pendant || p.category === 'plain' ? base : composeRing(base, p.id, ct);
        audit(p.id + ' ' + ct, model, base.diamond.length, Boolean(pendant), p.category === 'hiddenhalo');
    }
const count = results.length;
for (const [key, base] of bases) {
    if (key.includes('pendant') || key.includes('/balanced/') || key.includes('/cao-9434/'))
        continue;
    const cut = key.split('/').at(-2)!, ct = parseInt(key.split('/').at(-1)!) / 100;
    for (const head of ["plain", "hiddenhalo", "halo", "doublehalo", "bezelring"] as const) {
        const model = composeCreation(base, { cut, ct, size: ct >= 3 ? 65 : 45, head, calibre: 1.5, left: 3, right: 4, bordered: true });
        audit('creator ' + cut + ' ' + ct + ' ' + head, model, base.diamond.length, false, head === 'hiddenhalo');
    }
}
const failed = results.filter(({ worst, clearance }) => !Number.isFinite(worst) || worst > .065 || !(clearance >= .12));
console.log(`Checked ${count} catalogue variants and ${results.length - count} configurator variants.`);
if (failed.length) {
    console.table(failed);
    throw new Error("Inspect the centre bearing and culet of the listed render meshes.");
}
