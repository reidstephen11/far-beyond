import {chunk,stream} from '../crossing/fracture.js';
import {ground,road} from '../crossing/drive.js';
import {beds} from './climb.js';
// The broken edge always follows the tilt of its parent bed. Build in
// road coordinates so the two ends stay embedded even on a tight bend.
export function scarp(){
 const out=[],rng=stream(491);
 const block=(s,slant,lo,hi,depth,rise,fall,tone,anchor=false)=>{
 const mid=(lo+hi)/2;
 const centre=s+slant*mid;
 const inner = Math.sign(mid)*Math.min(Math.abs(mid),1.78);
 const top=ground(road(centre)+inner,centre)+rise;
 const dip=.06+rng()*.21;
 const cap=(x,t)=>top+dip*(t-centre)+fall*(x-road(t)-mid);
 const lip=(a,d)=>[road(s+slant*a+d)+a,s+slant*a+d];
 const b=(hi-lo)*.19;
 const outline=[lip(lo,-depth*.25),lip(lo+b*rng(),-depth*.48),lip(hi-b*(.5+rng()),-depth*(.4+.22*rng())),lip(hi,-depth*.19),lip(hi-b*rng(),depth*.39),lip(hi-b*1.6,depth*.62),lip(lo+b*rng(),depth*.37)];
 out.push(chunk('break-'+out.length,outline,cap,rng,{anchor,tone}));
 };
 for(const [s,slant,side,h,len] of beds){
 const dir=Math.sign(side), big=h>=.5;
 // Bits of the same outcrop survive either side of the scoured channel.
 function part(a,b,d,t,height,lean=0,anchor=false){
 block(s+t,slant,dir>0?a:-b,dir>0?b:-a,d,height,lean*dir,Math.floor(rng()*4),anchor)
 }
 part(1.83+.42*rng(),4.65,1.6+1.6*rng(),.97,.42+.37*rng(),.34,true);
 part(2.04,3.55,1.53,-.4,.32,.42);
 part(1.91,3.65,1.58,len*.73,.29,.41);
 if(big) {
 part(.61,2.21,1.62,.74,.236,.22);
 part(1.32,2.33,1.22,-.18,.29,.21);
 }else part(1.05,2.37,1.13,.42,.19,.14);
 part(-4.49,-2.22,1.83,.59,.27,-.39);
 part(-2.48,-1.62,1.35,.43,.05,-.12);
 // Thin plates emerge on the worn side. Their broken corners can be
 // climbed separately from the sharp end going into the bank.
 part(-1.35,-.38,1.02,.94,.024,.028);
 part(-.47,.31,1.02,1.08,.04,.039);
 part(-1.07,.21,.82,len*.76,.013,-.05);
 }
 return out;
}
