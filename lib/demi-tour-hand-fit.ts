// Native coordinates of the 1086 px bare hand. The tile is anchored by
// CSS at (448, 507), with a clockwise roll of 19.824° across the finger.
export const handTileWidth=452;
export const handTileHeight=192;
export const handRenderWidth=736;

export function handPixelsPerMm(size:string){
 return 394*Math.PI/Number(size);
}

// Both finger edges are measured in the rotated tile. A narrow feather
// blends the shoulders into the natural occlusion at each contour.
export function handCoverage(x:number,y:number){
 const u=x+.5-handTileWidth/2;
 const v=y+.5-handTileHeight/2;
 const inside=Math.min(u+186+.23*v,198-.09*v-u);
 return Math.max(0,Math.min(1,inside/7));
}
