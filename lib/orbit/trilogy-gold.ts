// Studio colour curves matched to the Daniely solitaire.
const calibration={"levels": [0, 12, 28, 45, 65, 90, 115, 140, 165, 190, 211, 227, 240, 249, 255], "colours": {"yellow": [[0, 0, 0], [20, 11, 0], [38, 27, 8], [60, 43, 15], [83, 63, 30], [111, 88, 50], [139, 112, 72], [165, 137, 94], [191, 162, 119], [216, 187, 145], [234, 208, 170], [247, 225, 190], [254, 239, 214], [254, 248, 233], [255, 255, 255]], "white": [[0, 0, 0], [13, 13, 12], [28, 28, 28], [45, 45, 44], [65, 65, 65], [91, 90, 90], [115, 115, 114], [141, 140, 140], [165, 165, 164], [191, 190, 189], [212, 212, 211], [226, 226, 226], [240, 240, 239], [248, 248, 248], [255, 255, 255]], "rose": [[0, 0, 0], [20, 10, 5], [42, 25, 17], [64, 41, 30], [88, 60, 48], [117, 84, 70], [146, 108, 93], [174, 132, 116], [202, 157, 141], [228, 182, 166], [245, 204, 190], [252, 221, 210], [254, 237, 231], [254, 246, 242], [255, 255, 255]]}};
function colourRamp(anchors:number[][]){
 const levels=calibration.levels;
 let segment=0;
 return Array.from({length:256},(_,level)=>{
  while(level>levels[segment+1])segment++;
  const t=(level-levels[segment])/(levels[segment+1]-levels[segment]);
  return anchors[segment].map((value,c)=>Math.round(value+(anchors[segment+1][c]-value)*t));
 });
}
export const trilogyGold={
 yellow:colourRamp(calibration.colours.yellow),
 white:colourRamp(calibration.colours.white),
 rose:colourRamp(calibration.colours.rose),
};
export const trilogyGoldPalette=Uint8Array.from([trilogyGold.yellow,trilogyGold.white,trilogyGold.rose].flat(2));
