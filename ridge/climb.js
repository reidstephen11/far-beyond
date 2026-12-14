// Metres along the ridge, dip across the trail, scoured side, exposed height,
// distance to the buried end. Bands overlap in the upper staircase.
import { ramp } from '../playground/course.js';
const {sin,cos,abs,max,min,exp}=Math;
const bell=x=>exp(-x*x);
export const beds=[
 [216, .31,-1.2,.37,3.5], [222.6,.27,-.66,.58,4.7], [225.3,.44,-1.5,.29,2.2],
 [234,-.39,1.21,.53,4.2],[240.7,-.23,.65,.42,3.1],
 [258,-.56,1.08,.57,6.2],[261.5,-.34,.23,.31,3.2],
 [271,.26,-1.14,.64,4.7],[278.6,.39,-1.54,.51,4.4],
 [287.5,.27,.84,.48,3.5],[290,-.25,1.42,.36,2.8],
 [308,.46,-1.23,.52,5.1],[315.6,-.58,.74,.44,3.8],[318.2,-.32,1.31,.56,3.4],
 [328.5,.48,-1.15,.68,5.5],[335.2,.34,-.05,.38,3.9],
 [353,-.47,1.04,.54,4.2],[357.4,-.34,.58,.4,4.5],[365,.35,-1.26,.63,4.7],
 [371,.49,-.86,.43,2.9],[374,.22,-.19,.34,3.4],
 [381.8,-.24,1.27,.66,5.2],[385,-.37,.35,.36,2.9],
];
// Limit work per sample. The same bands determine elevation, exposed stone
// colour and tyre grip. The steep nose tails off gradually under the clay.
const near=Array.from({length:200},(_,i)=>beds.filter(([s])=>s>=i+189&&s<=i+206));
export function seam(a,s,rock=false){
 if(s<210||s>=400||abs(a)>6) return 0;
 let value=0;
 for(const [station,slant,high,h,len] of near[Math.floor(s)-200]){
 const u=s-station-slant*a-.105*sin(a*3.2+station)-.057*cos(6.5*a-station);
 if(u< -1.4||u>len+.6)continue;
 const hard=ramp(.12,1.06,Math.sign(high)*a+.31+.095*sin(5*a));
 const worn=.06*cos(3.24*a+station)+.035*sin(7*a+1.2*s);
 const width=.83-.57*hard+.11*cos(a*3+station);
 const fade=1-ramp(.26*len,len+worn*6,u);
 if(rock) value=max(value,ramp(-.22,.08,u)*fade*(.71+.27*hard+worn));
 else value+=(h*(.29+.71*hard)+worn)*ramp(-.09,width,u)*fade
 -(.044+.093*hard)*bell((u+.34)*2.6);
 }
 return value*(1-ramp(3.3,5.9,abs(a)));
}
export function erosion(a,s){
 if(abs(a)>6||s<=210||s>=392)return 0;
 const w=ramp(210,216,s)*(1-ramp(386,392,s))*(1-ramp(2.3,5.4,abs(a)));
 const channels=a+.34*sin(.4*s)+.12*sin(1.22*s);
 const left=bell((channels+.84)*2.28),right=bell((channels-.78)*2.61);
 const gulch=ramp(298,309,s)*(1-ramp(336,344,s));
 const lean=.058*sin(s*.32)+.102*ramp(254,260,s)*(1-ramp(275,283,s))-.108*gulch;
 return w*(min(2,max(-2,a))*lean+.047*sin(2*a+s)*cos(4.9*a-.59*s)
 +.028*cos(8*a+2*s)+.063*bell(channels*2.4)
 -left*(.092+(.092+.09*gulch)*sin(s*.97)**2)
 -right*(.085+.145*cos(.56*s)**4+.12*gulch))
 +seam(a,s);
}
// Eased shoulders on each pitch leave room to stop and turn between them.
export function rise(s){
 let y=0;
 for(const [lo,hi,grade] of pitches){
 const t=min(hi-lo,max(0,s-lo));
 const l=hi-lo;
 y+=grade*(t<4?t*t/8:t>l-4?l-4-(l-t)**2/8:t-2);
 }
 return y;
}
const pitches=[[210,248,.232],[252,296,.269],[301,342,.243],[346,391,.286]];
