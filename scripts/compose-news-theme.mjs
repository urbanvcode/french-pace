// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Original FrenchPrep journal signature. No recordings, samples or external generation.
// Re-run with `node scripts/compose-news-theme.mjs` to reproduce the bundled WAV files.
import fs from "node:fs";
import path from "node:path";
const rate=32000, tau=Math.PI*2;
const hz=midi=>440*2**((midi-69)/12);
function render(seconds, compose, loop=false){
  const count=Math.round(rate*seconds), left=new Float32Array(count),right=new Float32Array(count);
  function note(at,duration,midi,volume,pan=0,pad=false){
    const f=hz(midi),start=Math.floor(at*rate),n=Math.ceil(duration*rate);
    for(let i=0;i<n;i++){
      const t=i/rate;
      const attack=1-Math.exp(-t/(pad?0.22:0.012));
      const release=Math.min(1,(duration-t)/(pad?0.6:0.16));
      const env=attack*Math.max(0,release)*(pad?0.7:Math.exp(-t*2.8));
      const v=(Math.sin(tau*f*t)+0.22*Math.sin(tau*f*2*t)*Math.exp(-t*2)+0.06*Math.sin(tau*f*3*t))*env*volume;
      const index=loop?(start+i)%count:start+i;
      if(index<0||index>=count)continue;
      left[index]+=v*Math.sqrt((1-pan)/2);right[index]+=v*Math.sqrt((1+pan)/2);
    }
  }
  compose(note);
  // A short, quiet stereo room gives the keyboard a soft broadcast texture.
  for(const [delay,gain] of [[0.113,0.12],[0.237,0.08],[0.379,0.045]]){
    const d=Math.floor(delay*rate);
    for(let i=count-1;i>=0;i--){const j=loop?(i-d+count)%count:i-d;if(j>=0){left[i]+=right[j]*gain;right[i]+=left[j]*gain;}}
  }
  if(loop){
    const fade=Math.round(rate*0.03);
    for(let i=0;i<fade;i++){const w=.5-.5*Math.cos(Math.PI*i/fade);left[i]*=w;right[i]*=w;left[count-1-i]*=w;right[count-1-i]*=w;}
  }else for(let i=0;i<count;i++){const fade=Math.min(1,i/(rate*.015),(count-1-i)/(rate*.5));left[i]*=fade;right[i]*=fade;}
  let peak=0;for(let i=0;i<count;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  const scale=0.65/Math.max(.01,peak), data=Buffer.alloc(44+count*4);
  data.write("RIFF");data.writeUInt32LE(data.length-8,4);data.write("WAVEfmt ",8);data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(2,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*4,28);data.writeUInt16LE(4,32);data.writeUInt16LE(16,34);data.write("data",36);data.writeUInt32LE(count*4,40);
  for(let i=0;i<count;i++){data.writeInt16LE(Math.round(Math.max(-1,Math.min(1,left[i]*scale))*32767),44+i*4);data.writeInt16LE(Math.round(Math.max(-1,Math.min(1,right[i]*scale))*32767),46+i*4);}
  return data;
}
const opening=render(3.8,n=>{[48,55,62,64].forEach((p,i)=>n(0,3.8,p,.08,(i-1.5)*.35,true));[72,76,79,83].forEach((p,i)=>n(.2+i*.42,2,p,.24,(i-1.5)*.24));n(1.8,1.8,60,.15,0);});
const ending=render(4.8,n=>{[48,55,60,64].forEach((p,i)=>n(0,4.8,p,.08,(i-1.5)*.35,true));[83,79,76,72].forEach((p,i)=>n(.1+i*.38,2.6,p,.2,(i-1.5)*-.24));});
const bed=render(24,n=>{const chords=[[45,52,59,60,64],[41,48,55,57,64],[48,55,59,62,64],[43,50,57,60,62]];for(let bar=0;bar<8;bar++){const chord=chords[bar%4];chord.forEach((p,i)=>n(bar*3,3.7,p,.026,(i-2)*.35,true));for(let beat=0;beat<4;beat++)n(bar*3+beat*.75,1.6,chord[(bar+beat)%chord.length]+12,.025,beat%2?.35:-.35);}},true);
const transition=render(.8,n=>{n(0,.6,76,.13,-.25);n(.12,.65,79,.11,.25);});
const out=path.resolve("public/audio/news/journal-v1");fs.mkdirSync(out,{recursive:true});
for(const [name,data] of Object.entries({opening,ending,bed,transition})){fs.writeFileSync(path.join(out,`${name}.wav`),data);console.log(`${name}: ${((data.length-44)/(rate*4)).toFixed(1)}s`);}
