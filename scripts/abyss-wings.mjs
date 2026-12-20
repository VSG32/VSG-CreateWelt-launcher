// Design coordinates are in skin pixels. Each pair of fans folds around the hinge
// at the top of a solid shoulder strut, independently of the inner joint.
import fs from 'node:fs';
import sharp from 'sharp';

const root = new URL('../src/renderer/src/assets/cosmetics/', import.meta.url);
const palette = {
  '.': '17112f', '#': '241843', x: '392061', a: '572eaa', b: '855beb', c: 'b888ff',
  d: 'd1b3ff', e: 'ffecff', t: '44dcf3', u: 'c3ffff', l: '52669c', m: '293555', y: '8463ea'
};
const rows = [
  '..#xaaaabbbbccde', '..#xxaaabbbcccdt', '.##xxaaaabbbccdt', '.##xxaabaabccddt',
  '.##xxaaabbbccdyc', '.##xaxaaabbbccyc', '.##xxaxaabbbccyb', '.##xaxxaaaabccyb',
  '.##xaxxaaaabccyb', '.##xxxaxaaabbcyb', '.##xxxxxaaabbcyb', '.##xxxxxaaabbbcc',
  '.##xxxxxxaaabbcc', '.##xxxxxxaaabbcc', '.##xxxxxxaaabbcc', '.##xxaxxxaaabbcc',
  '.##xxaaxxaaaabcc', '.##xxabaaxaaabcc', '.##xxabaaaxaaabc', '.##xxabaaxxaaabc',
  '.##xxxbaaxxaaaab', '.##xxabaaaxaaaab', '.##xxaaaaxxaaabb', '.##xxxaaaxxaaabc',
  '.##xxxxxxxaaabbc', '.##xxxxxxaaaabbc', '.###xxxxaaaabbcc', '.####xxxaaabbbcc',
  '.####xxxaaabbbcc', '.####xxxaaabbbcc', '.####xxxaaaabbcc', '.####xxxaaaabbcc'
];
const pixels = Buffer.alloc(64 * 64 * 4);
function put(x,y,c) {
  pixels.writeUInt32BE(parseInt(palette[c]+'ff',16), (64*y+x)*4);
}
for (const [k,c] of Object.keys(palette).entries()) put(k, 40, c);
for (let y=0;y<32;y++) for (let x=0;x<16;x++) {
  put(x,y,rows[y][x]);
  put(x+16,y,rows[y][x]==='t'?'d':rows[y][x]==='c'?'y':rows[y][x]);
}
const tile = c => ({uv:[Object.keys(palette).indexOf(c),40], uv_size:[1,1]});
const rect = (u,v,w,h) => ({ uv:[u,v], uv_size:[w,h] });
const bones=[{name:'body',pivot:[0,24,0]}];
for (const side of [-1,1]) {
  const name=side<0?'right':'left';
  const base={name:'shoulder_'+name, parent:'body',pivot:[side*1.7,20.5,2.7],rotation:[0,-side*24,0],cubes:[]};
  const fan={name:'fan_'+name,parent:base.name,pivot:[side*10,24,3.8],rotation:[0,side*9,0],cubes:[]};
  bones.push(base,fan);
  function block(bone,x,y,z,width,height,depth,tilt,front,back,edge,cap) {
    const pos=[side*x,y,z];
    const origin=[pos[0]-width/2,y-height/2,z-depth/2];
    const uv={north:front,south:back,east:tile(edge),west:tile(edge),up:tile(cap),down:tile('#')};
    const round=n=>+n.toFixed(4);
    bone.cubes.push({origin:origin.map(round),size:[width,height,depth].map(round),pivot:pos.map(round),rotation:[0,0,round(side*tilt)],uv});
  }
  function gem(bone,x,y,z,size,depth,c,border) {
    block(bone,x,y,z,size,size,depth,45,tile(c),tile(c),border,border);
  }
  // Armoured yoke and the two collars of the hinge.
  block(base,5.9,22.2,3.5,9.7,2.4,1.55,-22,tile('m'),tile('m'),'#','l');
  block(base,5.9,22.65,3.55,9.6,.6,1.75,-22,tile('y'),tile('y'),'a','c');
  block(base,6.1,21.65,3.6,8.5,.4,1.86,-22,tile('t'),tile('t'),'a','l');
  gem(base,2.6,20.8,3.6,2.9,2.1,'x','b');
  gem(base,2.6,20.8,3.6,1.55,2.35,'c','a');
  // Long cut crystals. Their tips step down in width towards the ends.
  function blade(x,y,tx,ty,width,z,index) {
    const dx=tx-x,dy=ty-y;
    const length=Math.hypot(dx,dy),angle=Math.atan2(dx,dy)*180/Math.PI;
    const bands=[[0,.27,.92],[.27,.62,1],[.62,.8,.75],[.8,.92,.44],[.92,1,.21]];
    for (const [lo,hi,factor] of bands) {
      const t=(lo+hi)/2, u=(index%2)*16;
      const v=Math.round((1-hi)*32),h=Math.max(1,Math.round((hi-lo)*32));
      const face=rect(side>0?u:u+16,v,side*16,h);
      const reverse=rect(side>0?u+16:u,v,-side*16,h);
      block(fan,x+dx*t,y+dy*t,z,width*factor,length*(hi-lo)+.03,.82*factor+.23,angle,face,reverse,lo>=.8?'c':'x',lo>=.8?'d':'b');
    }
  }
  // The blade bases overlap under the jewelled hinge. Tips splay up and out.
  blade(10,24,28,37,4.1,3.8,0);
  blade(11,24,31,31,5.3,4.23,1);
  blade(11,24,30,24,5.6,4.66,2);
  blade(11,23,27,18,5.5,5.09,3);
  blade(10,23,23,13,5.1,5.52,4);
  blade(9,22,18,9,4.6,5.95,5);
  blade(9,22,12,8,3.4,6.38,6);
  // Raised shoulder guard, front and rear glints.
  block(fan,12,23.5,4.8,6.6,6,3.7,35,tile('x'),tile('x'),'#','b');
  gem(fan,10.5,23.7,4.8,6,4.15,'b','x');
  gem(fan,10.5,23.7,4.8,5.1,4.45,'#','a');
  gem(fan,10.5,23.7,4.8,3.3,4.8,'l','x');
  gem(fan,10.5,23.7,4.8,2.5,5.1,'t','b');
  gem(fan,10.5,23.7,4.8,1.4,5.35,'u','t');
}
fs.writeFileSync(new URL('wings_violet.png',root),await sharp(pixels,{raw:{width:64,height:64,channels:4}}).png().toBuffer());
const source={format_version:'1.12.0','minecraft:geometry':[{description:{identifier:'geometry.wings_violet',texture_width:64,texture_height:64},bones}]};
fs.writeFileSync(new URL('wings_violet.geo.json',root),JSON.stringify(source)+'\n');
