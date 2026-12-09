// The model compiler can wrap an LZMA1 stream inside the existing gzip
// envelope. All original mesh bytes, including float and index data, survive.
import {gunzipSync} from "fflate";

function probabilities(size: number) {
  return new Uint16Array(size).fill(1024);
}

class RangeReader {
  private range = 0xffffffff;
  private code = 0;
  private offset = 0;
  private bytes: Uint8Array;
  constructor(bytes: Uint8Array) {
    this.bytes=bytes;
    if (bytes.length < 5 || bytes[0] !== 0) throw Error("Invalid model range stream");
    for (let i=0;i<5;i++) this.code = ((this.code << 8) | bytes[this.offset++]) >>> 0;
  }
  private normalize() {
    if (this.range >= 0x1000000) return;
    if (this.offset >= this.bytes.length) throw Error("Incomplete model range stream");
    this.range = (this.range << 8) >>> 0;
    this.code = ((this.code << 8) | this.bytes[this.offset++]) >>> 0;
  }
  bit(probs: Uint16Array, index: number) {
    const p = probs[index], bound = (this.range >>> 11) * p;
    const value = Number(this.code >= bound);
    if (value === 0) {
      this.range = bound;
      probs[index] = p + ((2048-p) >>> 5);
    } else {
      this.range -= bound;
      this.code -= bound;
      probs[index] = p - (p >>> 5);
    }
    this.normalize();
    return value;
  }
  tree(probs: Uint16Array, start: number, bits: number, reverse = false) {
    let node = 1, value = 0;
    for (let i=0; i<bits; i++) {
      const bit = this.bit(probs,start+node);
      node = (node << 1) + bit;
      value = reverse ? value + (bit << i) : value*2 + bit;
    }
    return value;
  }
  direct(bits: number) {
    let value = 0;
    for (let i=0;i<bits;i++) {
      this.range >>>= 1;
      const bit = Number(this.code >= this.range);
      if (bit) this.code -= this.range;
      value = value * 2 + bit;
      this.normalize();
    }
    return value;
  }
}

class MatchLengths {
  private choice = probabilities(2);
  private low = probabilities(32);
  private mid = probabilities(32);
  private high = probabilities(256);
  read(reader: RangeReader, position: number) {
    if (!reader.bit(this.choice,0)) return 2 + reader.tree(this.low,position*8,3);
    if (!reader.bit(this.choice,1)) return 10 + reader.tree(this.mid,position*8,3);
    return 18 + reader.tree(this.high,0,8);
  }
}

const crcTable = Uint32Array.from({length:256},(_,value)=>{
  for (let bit=0;bit<8;bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value >>> 0;
});

export function inflateModelDelivery(packed: Uint8Array): Uint8Array {
  const input = gunzipSync(packed);
  if (input.length<4 || input[0]!==68 || input[1]!==78 || input[2]!==76 || input[3]!==90) return input;
  if (input.length<18) throw Error("Incomplete compressed model header");
  const header = new DataView(input.buffer,input.byteOffset,input.byteLength);
  const size = header.getUint32(4,true), expectedCrc=header.getUint32(8,true), delta=input[12];
  if (size>64*1024**2 || ![0,1,2,4].includes(delta)) throw Error("Invalid studio model size or filter");
  const out = new Uint8Array(size);
  const reader = new RangeReader(input.subarray(13));
  const isMatch = probabilities(12*4), shortRep=probabilities(12*4);
  const isRep = probabilities(12), g0=probabilities(12), g1=probabilities(12), g2=probabilities(12);
  const literals=probabilities(8*0x300), slots=probabilities(4*64), distances=probabilities(114), align=probabilities(16);
  const lengths=new MatchLengths(), repeats=new MatchLengths();
  let pos=0,state=0,d0=0,d1=0,d2=0,d3=0;
  while (pos<size) {
    const ps=pos&3, context=state*4+ps;
    if (!reader.bit(isMatch,context)) {
      const base=((pos ? out[pos-1] : 0) >>> 5)*0x300;
      let node=1;
      if (state>=7) {
        let match=out[pos-d0-1];
        do {
          const bit=(match>>>7)&1;
          match<<=1;
          const value=reader.bit(literals,base+((1+bit)<<8)+node);
          node=(node<<1)+value;
          if (value!==bit) break;
        } while (node<256);
      }
      while (node<256) node=(node<<1)+reader.bit(literals,base+node);
      out[pos++]=node-256;
      state=state<4?0:state<10?state-3:state-6;
      continue;
    }
    let length;
    if (reader.bit(isRep,state)) {
      if (!reader.bit(g0,state)) {
        if (!reader.bit(shortRep,context)) {
          if (d0>=pos) throw Error("Invalid repeated model byte");
          out[pos]=out[pos-d0-1];pos++;
          state=state<7?9:11;
          continue;
        }
      } else {
        let distance;
        if (!reader.bit(g1,state)) distance=d1;
        else {
          if (!reader.bit(g2,state)) distance=d2;
          else {distance=d3;d3=d2;}
          d2=d1;
        }
        d1=d0;d0=distance;
      }
      length=repeats.read(reader,ps);
      state=state<7?8:11;
    } else {
      d3=d2;d2=d1;d1=d0;
      length=lengths.read(reader,ps);
      state=state<7?7:10;
      const slot=reader.tree(slots,Math.min(length-2,3)*64,6);
      if (slot<4) d0=slot;
      else {
        const bits=(slot>>>1)-1;
        const base=(2+(slot&1))*2**bits;
        d0=base+(slot<14 ? reader.tree(distances,base-slot-1,bits,true) :
          reader.direct(bits-4)*16+reader.tree(align,0,4,true));
      }
    }
    if (d0>=pos || length>size-pos) throw Error("Invalid model copy range");
    for (let i=0;i<length;i++,pos++) out[pos]=out[pos-d0-1];
  }
  let crc=0xffffffff;
  for (let i=0;i<size;i++) {
    if (delta && i>=delta) out[i]+=out[i-delta];
    crc=(crc>>>8)^crcTable[(crc^out[i])&255];
  }
  if (((~crc)>>>0)!==expectedCrc) throw Error("Model delivery checksum mismatch");
  return out;
}
