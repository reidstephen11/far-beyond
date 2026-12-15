import {SurfaceId as S} from '../src/data/surfaces.ts';
import {ramp} from '../playground/course.js';
const {abs,cos,sin,exp,max,min}=Math;
export const glass=new URLSearchParams(globalThis.location?.search).get('track')==='glasshouse';
export const band=(s,l,r,f=5)=>ramp(l-f,l,s)*(1-ramp(r,r+f,s));
const bell=x=>exp(-x*x);
const mound=(x,c,w)=>bell((x-c)/w);
export function line(s){
 return 4.7*ramp(19,40,s)-7.35*ramp(41,65,s)+1.25*ramp(66,80,s)+6.8*ramp(78,97,s)-8.35*ramp(101,126,s)+4.45*ramp(125,144,s);
}
// S is northing. Measure 150 m along the undulating centre of the climb.
function grade(s,start,stop,g){
 const t=max(0,min(stop-start,s-start)),n=stop-start;
 return g*(t<4?t*t/8:t>n-4?n-4-(n-t)**2/8:t-2);
}
export const base=s=>2.1+grade(s,15,26,.075)+grade(s,26,60,.239)+grade(s,67,97,.268)+grade(s,104,140,.298);
export const stages=[
 [10,'The cutting','Look for the high shoulder beside the wash. Leave space for the rear axle to follow.'],
 [63,'Stone bend','The big slab rises on the right. Let one front tyre climb at a time and swing back across the worn seam.'],
 [100,'The pinch','Stay high beside the hole. A driver on the shelf can winch the next truck up.']
];
export const stageAt=s=>max(0,stages.findLastIndex(([j])=>s>=j));
export const grid=(s,i)=>[s-(i>=3?7.4:0),[0,-4.45,4.45][i%3]];
// The deep side of the wash migrates across the climb. These are individual
// scour pockets, specified at their mouths rather than a repeating waveform.
const pockets=[
 [30.4,-1.1,2.6,.58,.22,-.16],[35.8,.94,3.4,.7,.42,.085],
 [41.6,-.82,2.35,.69,.63,.22],[44.2,-.35,1.8,.56,.38,.12],
 [49.3,1.18,3.9,.75,.72,-.14],[53.4,.41,2.9,.56,.31,-.11],
 [56.3,-1.07,2.1,.63,.27,-.29],[74.5,1.08,2.3,.77,.32,.24],
 [82.4,-1.31,2.74,.73,.36,-.09],[88.6,-.59,2.1,.61,.31,.26],
 [110.5,.89,3.24,.64,.37,.04],[115.2,-.99,2.36,.77,.56,.23],
 [119.1,-.32,1.7,.52,.35,.17],[124.7,1.07,2.9,.67,.52,-.27],
 [132.4,-.88,1.65,.67,.28,-.21]];
// station, slant, high side, relief, distance to buried end
export const beds=[
 [37.8,.24,-1,.26,2.7],[54.8,-.3,1,.31,2.8],
 [73.7,-.42,1,.33,4.5],[77.6,-.36,1,.62,6.9],[80.1,-.22,1,.24,4.7],
 [85.8,.47,-1,.56,4.2],[91.9,.31,-1,.32,2.9],
 [113.3,-.32,1,.41,3.8],[121.2,.53,-1,.64,5.1],
 [129.1,-.32,1,.58,4.9],[131.8,-.18,1,.36,3.2],[136.4,.32,-1,.46,3.3]];
export function seam(a,s,colour=false){
 if(abs(a)>6)return 0;
 let value=0;
 for(const [j,d,side,h,len] of beds){
  if(abs(j-s)>10)continue;
  const t=s-j-a*d+.12*sin(2.81*a+j)+.055*cos(5.31*a-j);
  if(t<-1.6||t>len+.65)continue;
  const hard=ramp(-.34,1.22,side*a+.17*cos(3.4*a+j));
  const fade=1-ramp(len*.23,len+.39*sin(j+a*3),t);
  const strength=h*(.22+.78*hard)+.037*sin(a*6.13+s)+.033*cos(3.25*a-j);
  const cap=ramp(-.16,.83-.61*hard+.08*cos(j+4*a),t)*fade;
  value+=colour?cap*(.69+.31*hard):strength*cap-(.035+.093*hard)*mound(t,-.37,.42);
 }
 return value*(1-ramp(3,6,abs(a)));
}
export function wash(a,s){
 const active=band(s,27,57,8)+band(s,70,93)+band(s,108,137);
 const u=a+.19*cos(.36*s)+.096*sin(1.02*s+.52*a);
 let cut=active*(.108*mound(u,-.8,.36)+.12*mound(u,.79,.38)-.07*mound(u,.02,.55));
 for(const [j,x,len,w,d,lean] of pockets){
   if(abs(s-j)<len*3.4)cut+=d*mound(s,j,len)*mound(a,x+lean*(s-j)+.07*cos(1.76*s),w);
 }
 return cut;
}
export const bog=(a,s)=>.45*band(s,32,54,7)*ramp(.17,.68,wash(a,s));
export const waterAt=()=>null;
export function width(s,sign=1){
 const apron=max(band(s,-7,14,12),band(s,54,67,5),band(s,91,103,6),ramp(134,143,s));
 return 2.39+.22*sin(s*.29+sign)+.18*cos(s*.51-sign)+apron*5.12+
 (sign>0?1.63*band(s,36,43,6)+1.18*band(s,114,119,5):1.38*band(s,74,82,7));
}
export function height(x,s){
 const a=x-line(s),d=abs(a),w=width(s,Math.sign(a)),edge=d-w;
 const n=.034*sin(x*1.71+s*.86)+.027*cos(x*3.14-s*1.98)+.019*sin(s*3.9+.47*x)+.013*cos(6.1*x+2.3*s);
 const camber=.048*cos(s*.23)-.103*band(s,41,51)+.13*band(s,74,82)-.143*band(s,110,121);
 const out=ramp(-.44,3.8,edge);
 const apron=max(band(s,-8,14,7),band(s,55,67,5),band(s,92,103,6),ramp(135,143,s));
 const slope=.61+.36*sin(s*.107+x*.35)+.18*cos(s*.48+a*.31);
 const open=ramp(0,5,a)*max(band(s,52,69,14),band(s,90,108,12),ramp(130,144,s));
 const bank=ramp(-.48,1.38,edge)*(.52+.26*cos(s*.56+x*.41)+.12*sin(2.64*x+s))+
    out*(.7+slope)+ramp(1,18,edge)*(3.4+2.7*sin(s*.093+x*.14)+1.45*cos(x*.38-.14*s))+ramp(12,54,edge)*(8+4*cos(.065*s+x*.09));
 const rock=seam(a,s);
 const floor=base(s)+.074*sin(.5*s+.24*x)+n*(1+2.4*out)+
 (.25+.75*(1-apron))*camber*min(2.8,max(-2.8,a))+
 .029*sin(6.8*a+s)*sin(.87*s-1.71*a)*(1-apron);
 return floor+rock-wash(a,s)+(1-open)*bank-open*ramp(0,14,edge)*(7+1.54*slope)
    +ramp(-.2,1.4,edge)*.86*band(s,37,51)*(a<0?1:0)
    +ramp(2,18,edge)*.6*sin(s*.45+x*.9)-ramp(151,179,s)*15;
}
export function surface(x,s){
 const a=x-line(s);
 if(abs(a)>width(s,Math.sign(a))+.34)return S.Grass;
 if(seam(a,s,true)>.22||band(s,78,81,2)>.1&&a>.44)return S.Rock;
 if(bog(a,s)>.29)return S.Mud;
 return wash(a,s)>.094||band(s,28,51)>.48?S.Clay:S.Dirt;
}
const length=[0];
for(let i=1;i<=1560;i++){
 const p=10+(i-1)/10,s=p+.1;
 length.push(length[i-1]+Math.hypot(.1,line(s)-line(p),height(line(s),s)-height(line(p),p)));
}
export const summit=10+length.findIndex(n=>n>=150)/10;
export const metres=s=>min(150,Math.floor(length[max(0,min(1560,Math.round((s-10)*10)))]));
