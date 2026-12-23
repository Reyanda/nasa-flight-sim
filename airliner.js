import * as T from 'three'

// Local axes: nose -Z, starboard +X, height +Y. Dimensions in metres.
export function airliner(group,skin=group,gear=group){
 const white=0xf5f6f5,alloy=0xb4bdc6,green=0x006545,dark=0x15202b
 const parts=new Map(),shellParts=new Map(),wheels=new Map()
 let batch=parts
 function add(g,color,x=0,y=0,z=0){
  g.translate(x,y,z)
  const shape=g.index?g.toNonIndexed():g
  if(!batch.has(color))batch.set(color,{position:[],normal:[]})
  const target=batch.get(color)
  for(const k of ['position','normal'])target[k].push(...shape.attributes[k].array)
 }
 function loft(rows,color){
  const vertices=[],faces=[],n=rows[0].length
  rows.forEach((row,j)=>row.forEach((point,i)=>{
   vertices.push(...point)
   if(j){const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;faces.push(a,b,b+n,a,b+n,a+n)}
  }))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(faces);g.computeVertexNormals();add(g,color)
 }
 function shell(stations,color,x=0,y=0){
  loft(stations.map(([z,r,h=r,cy=0])=>Array.from({length:48},(_,i)=>{
   const a=i*Math.PI/24
   return [x+r*Math.cos(a),y+cy+h*Math.sin(a),z]
  })),color)
 }
 function rod(a,b,r,color){
  const A=new T.Vector3(...a),B=new T.Vector3(...b),axis=B.clone().sub(A)
  const g=new T.CylinderGeometry(r,r,axis.length(),12)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
  add(g,color,...A.lerp(B,.5).toArray())
 }
 function oval(x,y,z,w,h,d,color,angle=0){
  add(new T.SphereGeometry(1,16,10).scale(w,h,d).rotateY(angle),color,x,y,z)
 }
 batch=shellParts
 shell([[-19,.01,.01,-.45],[-18.9,.43,.36,-.44],[-18.55,.87,.7,-.4],[-18,1.21,.95,-.34],[-17.3,1.51,1.17,-.27],[-16.4,1.72,1.54,-.11],[-15.45,1.88,1.8],[-14.2,1.96,1.96],[-12,1.98,2],[9,1.98,2],[11,1.92,1.93,.06],[13,1.67,1.66,.27],[15,1.24,1.2,.56],[17,.76,.76,.88],[18.8,.37,.37,1.08],[19,.31,.31,1.08]],white)
 shell([[19,.32],[19.16,.3],[19.16,.22],[19,.21]],alloy,0,1.08)
 oval(0,1.08,19.01,.235,.235,.04,dark)
 batch=parts
 oval(0,-1.15,1,2.55,1.1,6.8,0xe0e4e6)
 // Each section has a rounded leading edge and a thin trailing edge.
 function foil(sections,side,color,fin=false){
  loft(sections.map(([span,y,front,chord,thickness])=>Array.from({length:40},(_,i)=>{
   const a=i*Math.PI/20,u=(1-Math.cos(a))/2
   const v=thickness*Math.sin(a)*(1-.72*u)
   return fin?[v,span,front+u*chord]:[side*span,y+v,front+u*chord]
  })),color)
 }
 foil([[1.48,0,9.3,7.6,.38],[2.3,0,11.8,5.6,.34],[3,0,12.65,4.9,.29],[7.75,0,16,2.15,.095],[7.83,0,16.08,2,.005]],1,green,true)
 for(const side of [-1,1]){
  const s=side
  batch=shellParts
  for(let i=0;i<34;i++){
   const z=-12.3+i*.72
   if(i===16||i===17)continue
   oval(s*(1.96-Math.max(0,z-9)*.04),.31,z,.047,.19,.135,dark)
  }
  oval(s*.64,.69,-17.22,.73,.32,.13,dark,s*.33)
  oval(s*1.37,.73,-16.48,.15,.31,.63,dark,-s*.29)
  for(const z of [-13.45,10.95]){
   const X=s*(z<0?1.97:1.92)
   for(const edge of [-.42,.42])for(let j=0;j<8;j++){
    const p=k=>[X*Math.sqrt(1-((k*.25-1)/2)**2),k*.25-1,z+edge]
    rod(p(j),p(j+1),.022,alloy)
   }
   for(const y of [-1,1])rod([X*.866,y,z-.42],[X*.866,y,z+.42],.022,alloy)
  }
  batch=parts
  foil([[1,-.76,-4.5,9.5,.72],[5,-.58,-2.4,7.1,.5],[9,-.22,-.3,5.5,.35],[16.7,.65,4.55,1.62,.12],[17,.74,4.77,1.43,.08]],s,0xd7dfe5)
  foil([[17,.74,4.77,1.43,.08],[17.36,.97,5,1.28,.085],[17.55,1.5,5.32,1.08,.06],[17.92,3.05,6.3,.48,.015],[17.93,3.07,6.32,.44,.001]],s,green)
  foil([[.5,.88,12.4,5.3,.28],[6.7,1.94,16.38,1.4,.09],[6.83,1.97,16.61,1.13,.012]],s,0xd8e0e6)
  rod([s*2,-.68,-3.89],[s*9,-.22,-.25],.07,alloy)
  rod([s*9,-.22,-.25],[s*16.72,.65,4.59],.045,alloy)
  rod([s*2,-.35,3.5],[s*9,-.01,4.12],.024,0x727e88)
  rod([s*9,-.01,4.12],[s*16.5,.73,5.77],.02,0x727e88)
  for(const x of [4.4,8.4,12.4])oval(s*x,-1.28+x*.112,3.6+x*.105,.145,.21,1.12,alloy)
  for(const sign of [-1,1])rod([s*.28,3.1,13.1],[s*.15,5.88,17.82],.065,white)
  const ex=s*6.35,ey=-1.92
  oval(ex,-.97,-1.9,.29,.95,2.15,alloy)
  shell([[-5.15,1.19],[-4.98,1.31],[-4.5,1.38],[-3.5,1.4],[-2.1,1.27],[-1.4,1.11],[-1.4,1.02]],white,ex,ey)
  shell([[-4.9,1.33],[-5.16,1.25],[-5.21,1.13],[-5.08,1.06],[-4.7,1.04]],alloy,ex,ey)
  shell([[-4.72,1.07],[-4.68,.01]],dark,ex,ey)
  for(let i=0;i<20;i++){
   const a=i*Math.PI/10
   rod([ex+.25*Math.cos(a),ey+.25*Math.sin(a),-4.74],[ex+Math.cos(a+.32),ey+Math.sin(a+.32),-4.75],.045,0x607080)
  }
  oval(ex,ey,-4.76,.26,.26,.24,alloy)
  shell([[-1.55,1.04],[-1.37,1.06],[-1.32,.73],[-.6,.65],[-.5,.56],[-.5,.01]],0x39434b,ex,ey)
  oval(ex,ey,-.52,.31,.31,.48,alloy)
  batch=wheels
  for(const [x,z,r,spacing] of [[s*3.52,2,.56,.31],[s*.19,-13.6,.36,0]]){
   const y=-3.85+r
   rod([x,-.9,z],[x,y,z],.115,alloy)
   rod([x*.62,-1.16,z-.95],[x,y+.35,z],.078,alloy)
   for(const off of spacing?[-spacing,spacing]:[0]){
    add(new T.CylinderGeometry(r,r,.35,28).rotateZ(Math.PI/2),0x171b20,x+off,y,z)
    add(new T.CylinderGeometry(r*.53,r*.53,.38,24).rotateZ(Math.PI/2),alloy,x+off,y,z)
   }
  }
  batch=parts
  oval(s*17.25,.94,5.14,.11,.1,.15,s>0?0x00ff88:0xff3020)
 }
 for(const [target,batches] of [[group,parts],[skin,shellParts],[gear,wheels]])for(const [color,data] of batches){
  const g=new T.BufferGeometry()
  for(const k of ['position','normal'])g.setAttribute(k,new T.Float32BufferAttribute(data[k],3))
  const isAlloy=color===alloy,isDark=color===dark||color===0x171b20
  const material=isAlloy
   ?new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.24,metalness:.86})
   :new T.MeshPhysicalMaterial({color,side:T.DoubleSide,roughness:isDark?.18:.28,metalness:isDark?.25:.08,clearcoat:isDark?.65:.78,clearcoatRoughness:.16})
  target.add(new T.Mesh(g,material))
 }
}
