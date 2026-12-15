import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { frond, sedge } from '../tasmania/forest.js';
import { gust, wheelMarks } from '../tasmania/vegetation.js';
import { height, line, offset, span, metres, width, forest, lakeEdge, coast, nearest, channel, end } from './route.js';

const { abs, sin, cos, PI }=Math;
const up=new T.Vector3(0,1,0);
const point=(x,y,s)=>new T.Vector3(x,y,-s);
const color=hex=>new T.Color(hex);

// Build in short sections. Only nearby sections need to draw or cast shadows.
function scatter(group,[geometry,material],count,shadow=true){
  const mesh=new T.InstancedMesh(geometry,material,count);
  mesh.receiveShadow=true;
  mesh.castShadow=shadow;
  mesh.count=0;
  group.add(mesh);
  const transform=new T.Object3D();
  return (p,w,h,d,tint,rotation)=>{
    if(mesh.count>=count) throw Error('Fraser Island scenery batch full');
    transform.position.copy(p);
    transform.scale.set(w,h,d);
    if(rotation.isQuaternion) transform.quaternion.copy(rotation);
    else transform.rotation.copy(rotation);
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count,transform.matrix);
    mesh.setColorAt(mesh.count++,tint);
  };
}
export function rainforest(scene,obstacles,canopy,barkMap,light){
  const rnd=stream(32972),pick=items=>items[Math.floor(rnd()*items.length)];
  const treeGeo=new T.CylinderGeometry(.66,1,1,8);
  const bark=[treeGeo,new T.MeshLambertMaterial({map:barkMap()})];
  const crown=[new T.PlaneGeometry(),new T.MeshLambertMaterial({
    map:canopy(),alphaTest:.32,side:T.DoubleSide
  })];
  const palm=frond(), tussock=sedge();
  // Only dense clusters of leaves cast solid shadows. Overlapping twig tips
  // otherwise seal off every opening when viewed from a low sun angle.
  const canopyShadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:crown[1].map,alphaTest:.95,side:T.DoubleSide});
  const litter=[new T.CircleGeometry(1,5).rotateX(-PI/2),new T.MeshLambertMaterial({side:T.DoubleSide})];
  for(const pair of [bark,crown,palm,tussock,litter]) light(pair[1]);
  const patches=[],grass=wheelMarks();
  const rot=(a,p=0,z=0)=>new T.Euler(p,a,z,'YXZ');
  const turn=()=>rnd()*2*PI;
  const side=()=>rnd()<.5?-1:1;
  for(let lo=-96;lo<end+130;lo+=48){
    const group=new T.Group();
    group.visible=lo<116;
    scene.add(group);
    patches.push({lo,group});
    const wood=scatter(group,bark,1950),leaf=scatter(group,crown,2050);
    const fern=scatter(group,palm,1840),tuft=scatter(group,tussock,900,false);
    const fallen=scatter(group,litter,700,false);
    group.children[1].customDepthMaterial=canopyShadow;
    const place=()=>lo+48*rnd();
    const branch=(a,b,r,tint)=>{
      const dir=b.clone().sub(a),h=dir.length();
      wood(a.clone().lerp(b,.5),r,h+.035,r,tint,new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
    };
    const anchor=(x,s,r,foot,knee,fork)=>{
      const tie=foot.clone().lerp(knee,Math.min(1,1.31/(knee.y-foot.y)));
      obstacles.push({tree:true,x,s,r,foot,knee,fork,tie});
    };
    function tree(x,s,h,r){
      const y=height(x,s),near=abs(offset(x,s))<13;
      const foot=point(x,y-.59,s),knee=point(x+rnd()*.56-.28,y+h*.32,s+rnd()*.56-.28);
      const fork=point(x+rnd()*2-1,y+h*.71,s+rnd()*2-1);
      const tint=color(pick([0x827159,0x66533c,0x9f9178,0x74634f,0x534231]));
      branch(foot,knee,r,tint);
      branch(knee,fork,r*.69,tint);
      if(near){
        anchor(x,s,r,foot,knee,fork);
        // Flared buttress roots and thin lianas hang off the mature trees.
        for(let j=0;j<6;j++){
          const theta=j*1.047+x, reach=r*(1.45+1.4*rnd());
          const u=x+reach*cos(theta),v=s+reach*sin(theta);
          branch(point(u,height(u,v)-.35,v),point(x,y+r*(2.35+rnd()*3),s),r*.55,tint);
        }
        if(rnd()<.6) {
          const hook=point(x+1.25*cos(s),y+h*.47,s+1.25*sin(s));
          const vine=color(0x42572a);
          branch(fork,hook,.044,vine);
          branch(hook,point(hook.x+.14,y+.8+rnd()*4,-hook.z),.027,vine);
        }
      }
      const green=color(pick([0x76a044,0x51783b,0x315b32,0x68904b,0x34562e]));
      for(let j=0;j<(near?6:3);j++){
        const a=j*2.4+x,l=h*(.14+.17*rnd());
        const joint=fork.clone().add(point(cos(a)*l, h*(.08+rnd()*.22),sin(a)*l));
        branch(fork,joint,r*.35,tint);
        const w=h*(near?.44:.56);
        leaf(joint,w,w*.8,1,green,rot(a,.45*rnd(),rnd()-.5));
        leaf(joint,w,w*.88,1,green,rot(a+1.6,-.86-rnd()*.62));
      }
      if(near && h>10){
        for(let j=0;j<3;j++){
          const a=j*2.4+s;
          const tip=knee.clone().add(point(2.4*cos(a),j*1.21,2.4*sin(a)));
          branch(knee,tip,.077,tint);
          leaf(tip,4.6,3.2,1,green,rot(a,-.54));
          leaf(tip,4.1,3.8,1,green,rot(a+1.88,-1.1));
        }
      }
    }
    function dry(x,s){
      if(s<106&&lakeEdge(x,s)<4.3) return false;
      if(s>950&&coast(s)-x<21) return false;
      const c=nearest(s);
      return abs(channel(x,s,c))>c.width+1;
    }
    const sand=lo>560&&lo<950;
    if(!sand){
      for(let j=0;j<137;j++){
        const s=place(),m=metres(s),f=forest(m);
        const u=side()*(j<19?3.45+3.62*rnd():7+55*rnd());
        const x=line(s)+u*span(s);
        if(u>10&&f>.1&&sin((s-x*1.22)*.25)>.1)continue;
        if(!dry(x,s)||m>595&&m<1080||m>=1080&&u>-29)continue;
        if(m<65 && u>0 && x<36) continue;
        if(m>537&&m<610&&abs(u)<(m-537)*.88)continue;
        const h=(9+rnd()*11)*(.72+.53*f);
        tree(x,s,h,(.18+.35*rnd())*(.7+f*.49));
      }
    }
    for(let i=0;i<(sand?145:835);i++){
      const s=place(),m=metres(s),f=forest(m),dir=side();
      const d=width(m)-.28+11*rnd()**2,u=dir*d;
      const x=line(s)+u*span(s),y=height(x,s);
      if(!dry(x,s)) continue;
      if(m>558&&abs(sin(s*.17+x*.87)+.57*sin(.31*s))<1.16)continue;
      if(m>1050 && (dir>0||d<9)) continue;
      if(m<61&&dir>0)continue;
      if(f>.16&&i<157&&d>2.28){
        const big=i<17&&d>3.4;
        const h=big?2.1+rnd()*5:.08+.55*rnd();
        const size=big?1.3+rnd()*1.4:.43+rnd()*.76;
        const base=point(x,y-.19,s),head=point(x+sin(s)*h*.094,y+h,s+.11*h*cos(x));
        if(big){
          const knee=base.clone().lerp(head,.52);
          branch(base,head,.124,color(0x8d7654));
          anchor(x,s,.11,base,knee,head);
        }
        const a=turn();
        for(let j=0;j<(big?12:7);j++){
          const shade=color(pick([0x80b940,0x529442,0x94bd50,0x387242,0x65a14b]));
          const w=size*(.74+rnd()*.56);
          fern(head,1.62*w,w,w,shade,rot(a+j*2.4,rnd()*.89-.64,.26*rnd()));
        }
      }else{
        const w=.42+rnd()**2*1.21;
        const shade=color(pick(f>.23?[0x51832d,0x83a43a,0x4d7336,0x7b8b33]:[0xb7ab58,0xb1b44b,0xd2b867,0x7f8932]));
        tuft(point(x,y-.06,s),w,w,w,shade,rot(turn()));
      }
    }
    if(!sand)for(let i=0;i<690;i++){
      const s=place(),m=metres(s),u=side()*(width(m)-.14+1.56*(rnd()-.5)+.85*rnd());
      const x=line(s)+u*span(s);
      if(forest(m)<.16||!dry(x,s))continue;
      const w=.03+.13*rnd();
      fallen(point(x,height(x,s)+.016,s),w,1,.35*w,color(pick([0x704a22,0xb27b37,0x443523,0xabb042])),rot(turn(),.21*rnd()));
    }
    // A second, lower canopy behind the trunks keeps the horizon under cover.
    const cover=stream(281+lo);
    if(!sand) for(let j=0;j<176;j++){
      const s=lo+48*cover(),m=metres(s),side=j%2?1:-1;
      const x=line(s)+side*(9+37*cover());
      if(forest(m)<.28 || !dry(x,s))continue;
      const w=3+8*cover(),y=height(x,s);
      leaf(point(x,y+w*.23,s),w,w*.84,1,color(j%3?0x446f39:0x63903c),rot(cover()*6.28,-.21));
    }
    // Low, continuous woodland fringes the lake and the foredunes. Keep
    // the ocean side clear all the way to the horizon.
    if(lo<96 || lo>490)for(let j=0;j<365;j++){
      const s=lo+48*cover(),m=metres(s),lake=m<96,beach=m>1000;
      let x;
      if(lake) {
        const side=j%2?1:-1;
        const dx=Math.sqrt(Math.max(0,1-((s-13)/58)**2))*71;
        x=69+side*(dx+cover()*15);
        if(x<line(s)+4 || lakeEdge(x,s)<4.6)continue;
      }else if(beach){
        x=coast(s)-26-5.1*sin(.12*s)-cover()*43;
        if(x>line(s)-7.7)continue;
      }else{
        x=line(s)+(j%2?1:-1)*(58+12*sin(s*.099)+cover()*34);
        if(m<553)continue;
      }
      const w=(4.5+cover()*6)*(lake?1.23:beach?.84:.54);
      const y=height(x,s)+w*(.14+.27*cover());
      const tint=color([0x374e2b,0x536b32,0x727e3a,0x456234,0x6c8441][j%5]);
      leaf(point(x,y,s),w*1.35,w,1,tint,rot(cover()*6.28,-.28));
    }
    for(const mesh of [...group.children]){
      if(!mesh.count)group.remove(mesh);
      else if(mesh.material===tussock[1])grass.add(mesh);
    }
  }
  return (t,c)=>{
    gust.value.set(t,.2);
    grass.press(t,c);
    const reach=c.s<82?161:c.s>520?215:108;
    for(const {lo,group} of patches) group.visible=lo<c.s+reach&&lo+48>c.s-reach;
  };
}
