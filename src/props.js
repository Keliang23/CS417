import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const V = (x,y,z) => new THREE.Vector3(x,y,z)
const { PI, cos, sin, exp, abs, pow } = Math
const finish = (color, roughness=.45, metalness=0, options={}) =>
  new THREE.MeshStandardMaterial({color, roughness, metalness, ...options})

function mesh(parent, geometry, material, x=0,y=0,z=0) {
  const part = new THREE.Mesh(geometry,material)
  part.position.set(x,y,z)
  parent.add(part)
  return part
}

function product(model, name) {
  const bounds = new THREE.Box3().setFromObject(model,true)
  const size = bounds.getSize(V())
  const root = new THREE.Group()
  model.position.sub(bounds.getCenter(V()))
  const normalized=new THREE.Group()
  normalized.add(model)
  root.add(normalized)
  root.name = name
  normalized.scale.setScalar(1/Math.max(size.x,size.y,size.z))
  root.updateMatrixWorld(true)
  return root
}

function revolve(parent, profile, material, n=48) {
  return mesh(parent,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),n),material)
}

function cord(parent, points, radius, material, closed=false, segments=40) {
  return mesh(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,closed),segments,radius,6,closed),material)
}

// Tiny deterministic tiles for the cork pores, yarn and wood grain.
function tile(mode, repeat=1) {
  const n=128, bytes=new Uint8Array(n*n*4)
  let seed=42671
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n)
    let a
    if(mode==='yarn'){
      const warp=cos(x*PI/2), weft=cos(y*PI/2)
      a=178 + 114*(random()-.5) + 31*(warp+weft) + 16*cos((x+y)*PI/4)
    }else if(mode==='oak'){
      a=206+21*sin(PI*x/2+2*sin(y*PI/64))+12*cos(x*PI/8)+30*(random()-.5)
    }else{
      a=211+85*(random()-.5)-(random()<.06 ? 130 : 0)
    }
    bytes.set([Math.min(255,a),Math.min(255,a),Math.min(255,a),255],i*4)
  }
  const texture=new THREE.DataTexture(bytes,n,n)
  texture.generateMipmaps=true
  texture.magFilter=THREE.LinearFilter
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.repeat.set(repeat,repeat)
  texture.needsUpdate=true
  return texture
}

function usbDrive() {
  const drive=new THREE.Group()
  const caseShape=new THREE.Shape()
  caseShape.moveTo(-.83,-.44).lineTo(.94,-.44)
    .quadraticCurveTo(1.08,-.44,1.08,-.3).lineTo(1.08,.3)
    .quadraticCurveTo(1.08,.44,.94,.44).lineTo(-.83,.44)
    .quadraticCurveTo(-1.13,.44,-1.13,.14).lineTo(-1.13,-.14)
    .quadraticCurveTo(-1.13,-.44,-.83,-.44)
  const hole=new THREE.Path()
  hole.absarc(-.86,0,.192,0,2*PI,true)
  caseShape.holes.push(hole)
  const gold=finish(0xfba20a,.42,.32,{envMapIntensity:.55})
  const orange=finish(0xe98700,.32,.42)
  for(const side of [-1,1]){
    const shell=mesh(drive,new THREE.ExtrudeGeometry(caseShape,{
      depth:.071, bevelThickness:.062, bevelSize:.058, bevelSegments:4,curveSegments:9
    }),side>0 ? gold : orange,0,0,.063*side)
    if(side<0) shell.rotation.x=PI
  }
  const chrome=finish(0xbdbbc0,.39,.57,{envMapIntensity:.54})
  const dark=finish(0x2c1a13,.55,.1)
  mesh(drive,new RoundedBoxGeometry(.73,.75,.216,1,.02),dark,1.48,0,0)
  const plug=new THREE.Shape()
  plug.moveTo(1.1,-.389).lineTo(1.85,-.389).lineTo(1.85,.389).lineTo(1.1,.389).closePath()
  for(const y of [-.174,.174]){
    const slot=new THREE.Path()
    slot.moveTo(1.378,y-.078).lineTo(1.378,y+.078).lineTo(1.53,y+.078).lineTo(1.53,y-.078).closePath()
    plug.holes.push(slot)
  }
  mesh(drive,new THREE.ExtrudeGeometry(plug,{depth:.016,bevelSize:.006,bevelThickness:.005,bevelSegments:2}),chrome,0,0,.117)
  mesh(drive,new RoundedBoxGeometry(.76,.78,.036,1,.012),chrome,1.48,0,-.118)
  for(const y of [-.38,.38]) mesh(drive,new THREE.BoxGeometry(.75,.018,.243),chrome,1.475,y,0)
  const silver=finish(0xbeb9b9,.16,.94)
  const ring=new THREE.Group()
  for(const offset of [-.032,.032]){
    const loop=mesh(ring,new THREE.TorusGeometry(.466,.033,9,56),silver,0,0,offset)
    loop.scale.y=.93
  }
  ring.rotation.set(1.17,.02,.12,'ZYX')
  ring.position.set(-1.33,-.047,.008)
  drive.add(ring)
  drive.rotation.set(-.47,.24,.47,'ZYX')
  const root=product(drive,'USB')
  root.userData.ring=ring
  return root
}

// The two analytic studio reflections and grazing-angle tint keep the glass
// transparent even when rendering onto a canvas with no scene background.
function glassMaterial(back=false) {
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:back?THREE.BackSide:THREE.FrontSide,
    uniforms:{strength:{value:back?.52:1}},
    vertexShader:`
      varying vec3 N;
      void main(){
        N=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 N;
      uniform float strength;
      void main(){
        vec3 n=normalize(N);
        float facing=abs(n.z);
        float edge=pow(1.-facing,2.);
        float rim=1.-smoothstep(.01,.12,abs(facing-.31));
        float box=(1.-smoothstep(.112,.121,abs(n.x+.53-.22*n.y)))*
          smoothstep(-.39,.59,n.y)*(1.-smoothstep(.72,.79,n.y));
        float strip=(1.-smoothstep(.015,.055,abs(n.x-.83+.12*n.y)))*
          smoothstep(-.66,.32,n.y);
        float shine=clamp(box+strip+rim*.85,0.,1.);
        vec3 color=mix(vec3(.32,.23,.45),vec3(.065,.012,.16),smoothstep(.0,.58,edge));
        color=mix(color,vec3(1.,.98,1.),shine);
        gl_FragColor=vec4(color,strength*clamp(.06+1.24*edge+.84*shine,0.,.96));
        #include <colorspace_fragment>
      }`
  })
}

function elixir() {
  const bottle=new THREE.Group()
  const profile=[[0,-.995],[.205,-.995]]
  for(let i=0;i<=21;i++){
    const a=-1.32+i*2.41/21
    profile.push([cos(a),sin(a)])
  }
  profile.push([.413,.922],[.395,.97],[.395,1.18],[.5,1.185],[.532,1.207],
    [.54,1.27],[.527,1.332],[.5,1.35],[.36,1.35],[.331,1.325],[.33,1.18],[.337,.97])
  const glass=revolve(bottle,profile,glassMaterial())
  const back=mesh(bottle,glass.geometry,glassMaterial(true))
  back.renderOrder=1
  glass.renderOrder=2
  const liquidProfile=[[0,-.907]]
  for(let i=0;i<=19;i++){
    const a=-1.45+i*1.745/19
    liquidProfile.push([.92*cos(a),.92*sin(a)])
  }
  liquidProfile.push([.87,.293],[.834,.27],[.76,.262],[0,.262])
  const fluid=new THREE.ShaderMaterial({
    uniforms:{glow:{value:1}},
    vertexShader:`
      varying vec3 N,P;
      void main(){
        N=normalMatrix*normal; P=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 N,P;
      uniform float glow;
      void main(){
        vec3 n=normalize(N);
        float r=length(P.xz);
        float caustic=pow(max(.0,-n.y+.25*n.x),4.);
        float edge=pow(1.-max(0.,n.z),2.);
        vec3 body=mix(vec3(.08,.0002,.225),vec3(.55,.003,1.),smoothstep(.17,1.,-P.y));
        body+=vec3(1.,.28,1.)*caustic*glow+vec3(.62,.07,.94)*edge+vec3(1.,.42,.9)*pow(max(0.,dot(n,vec3(.5,-.75,.43))),18.);
        vec3 top=vec3(.35,.021,.66)+vec3(.33,.1,.44)*cos(31.*r+.85*sin(8.*P.x))*.15;
        top+=vec3(.58,.16,.5)*(exp(-6.*r)+smoothstep(.77,.89,r));
        gl_FragColor=vec4(mix(body,top,smoothstep(.255,.264,P.y)),1.);
        #include <colorspace_fragment>
      }`
  })
  revolve(bottle,liquidProfile,fluid)
  const corkTile=tile('cork')
  const cork=finish(0xe6984d,.9,0,{map:corkTile,bumpMap:corkTile,bumpScale:.015})
  revolve(bottle,[[0,.975],[.253,.975],[.274,1],[.32,1.33],[.367,1.357],[.396,1.606],[.382,1.64],[0,1.64]],cork,32)
  const sprout=new THREE.Group()
  sprout.position.y=1.63
  bottle.add(sprout)
  const vein=finish(0x77961a,.7)
  const leafMat=finish(0xffffff,.62,0,{vertexColors:true,side:THREE.DoubleSide})
  for(const side of [-1,1]){
    const midrib=[]
    const leaf=new THREE.PlaneGeometry(1,1,10,20)
    const colors=[]
    for(let j=0;j<=20;j++){
      const t=j/20, w=pow(sin(PI*t),.73)
      const center=side>0 ? V(.76*t,1.13*t+.09*sin(PI*t),.05*sin(PI*t)) :
        V(-.89*t,.407*t+.168*sin(PI*t),.06*t)
      midrib.push(center.clone().add(V(0,0,.015)))
      for(let i=0;i<=10;i++){
        const q=i/5-1, d=w*q*(side>0?.322:.178)
        leaf.attributes.position.setXYZ(j*11+i,center.x+.68*d,center.y-side*.72*d,center.z-w*.11*abs(q)+.18*d)
        const c=new THREE.Color(0x365500).lerp(new THREE.Color(0xabcc17),.72*t+.23*abs(q))
        colors.push(c.r,c.g,c.b)
      }
    }
    leaf.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    leaf.computeVertexNormals()
    mesh(sprout,leaf,leafMat)
    cord(sprout,midrib,.012,vein,false,20)
    cord(sprout,midrib.slice(0,5),.041,vein,false,6)
  }
  bottle.rotation.set(.21,.04,-.226,'ZXY')
  const root=product(bottle,'Potion')
  root.userData.sprout=sprout
  root.userData.glow=fluid.uniforms.glow
  return root
}

// Project a subdivided box to a soft p-norm surface. Shared boundary
// normals let the weave keep independent UVs on all six faces.
function upholstered(parent, fabric, dimensions, steps, exponent, deform) {
  const geo=new THREE.BoxGeometry(2,2,2,...steps)
  const {position,uv}=geo.attributes
  const colors=[], edges=new Map()
  for(let i=0;i<position.count;i++){
    const p=V().fromBufferAttribute(position,i)
    const key=p.toArray().join(',')
    if(!edges.has(key)) edges.set(key,[])
    edges.get(key).push(i)
    const f=Math.floor(i/((steps[1]+1)*(steps[2]+1)*2))===0
    const top=!f && i<2*(steps[1]+steps[0]+2)*(steps[2]+1)
    uv.setXY(i,uv.getX(i)*(f?dimensions[2]:dimensions[0]),uv.getY(i)*(top?dimensions[2]:dimensions[1]))
    p.multiplyScalar(pow(pow(abs(p.x),exponent)+pow(abs(p.y),exponent)+pow(abs(p.z),exponent),-1/exponent))
    const shade=deform(p)
    position.setXYZ(i,p.x,p.y,p.z)
    colors.push(shade,shade*shade,shade*shade)
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const normals=geo.attributes.normal
  for(const group of edges.values()){
    if(group.length<2) continue
    const n=V()
    for(const i of group) n.add(V().fromBufferAttribute(normals,i))
    n.normalize()
    for(const i of group) normals.setXYZ(i,n.x,n.y,n.z)
  }
  return mesh(parent,geo,fabric)
}

function armchair() {
  const chair=new THREE.Group()
  const weave=tile('yarn',1.65)
  const fabric=finish(0xf96d15,.92,0,{map:weave,bumpMap:weave,bumpScale:.019,vertexColors:true})
  const piping=finish(0xc4490f,.95)
  const base=finish(0x703718,.73)
  const wood=finish(0x9b5631,.52,0,{map:tile('oak')})
  mesh(chair,new RoundedBoxGeometry(1.31,.115,1.21,2,.055),base,0,.514,.015)
  for(const x of [-1,1]) for(const z of [-1,1]){
    const foot=revolve(chair,[[0,0],[.034,0],[.043,.018],[.086,.49],[.085,.57],[0,.57]],wood,16)
    foot.position.set(x*.704,0,z*.666)
    foot.quaternion.setFromUnitVectors(V(0,1,0),V(-x*.122,.51,-z*.159).normalize())
  }
  upholstered(chair,fabric,[1.62,.26,1.48],[18,6,14],5,p=>{
    const light=.8-.17*p.y
    p.set(.777*p.x,.637+.133*p.y,.733*p.z)
    return light
  })
  const depression=(x,y)=>exp(-((abs(x)-.25)**2+(y-1.615)**2)*71)
  upholstered(chair,fabric,[1.55,1.49,.418],[40,36,8],3.9,p=>{
    const x=.776*p.x, y=1.371+.718*p.y
    const tuck=depression(x,y)
    const shade=(1-.31*tuck)*Math.min(1,.28+Math.max(0,y-1.01)*3)*(1-.24*abs(p.x)**4)
    p.set(x,y,-.552-.3*(y-1.36)+.217*p.z+.178*p.x*p.x-(p.z>0?.099*tuck:0))
    return shade
  })
  const button=finish(0xfe7416,.84,0,{map:weave})
  for(const s of [-1,1]){
    const stud=mesh(chair,new THREE.SphereGeometry(.056,16,10),button,s*.25,1.634,-.452)
    stud.scale.z=.65
    const arm=(x,y,z)=>V(s*(.69+.166*x+.06*y+.045*Math.min(y,0)),.964+.412*y+.015*z*z-.036*z-.023*x,z*.754-.044*y-.045)
    upholstered(chair,fabric,[.29,.81,1.5],[10,14,20],3.82,p=>{
      const ao=1-.42*Math.max(-p.x,0)*Math.max(0,.65-p.y)
      p.copy(arm(p.x,p.y,p.z))
      return ao
    })
    const seam=[]
    for(let i=0;i<72;i++){
      const a=PI*i/36
      const f=pow((1-.55**3.82)/(pow(abs(sin(a)),3.82)+pow(abs(cos(a)),3.82)),1/3.82)
      seam.push(arm(.55,f*sin(a),f*cos(a)))
    }
    cord(chair,seam,.005,piping,true,80)
  }
  upholstered(chair,fabric,[1.25,.47,1.19],[22,12,18],3.48,p=>{
    const shade=(1-.44*abs(p.x)**5)*(1-.6*Math.max(0,-p.y)**3)*(1-.22*Math.max(0,-p.z))
    p.set(.645*p.x,.913+.242*p.y-.028*p.z*p.z,.184+.606*p.z)
    return shade
  })
  const welt=[]
  for(let i=0;i<72;i++){
    const a=PI*i/36
    const f=pow(pow(abs(sin(a)),3.48)+pow(abs(cos(a)),3.48),-1/3.48)
    welt.push(V(.645*f*cos(a),.918-.028*(f*sin(a))**2,.184+.606*f*sin(a)))
  }
  cord(chair,welt,.004,piping,true,84)
  chair.rotation.set(.181,-.58,0,'XYZ')
  return product(chair,'Armchair')
}

export function createProps() {
  return [usbDrive(),elixir(),armchair()]
}
