import * as T from 'three'
import { createProps } from './props.js'
import { createHeadset } from './headset.js'

// A tiny studio panorama computed locally, with two broad panels and a rim strip.
function studio() {
  const w=256,h=128, data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const u=x/w, v=y/h
    const panel=(a,b,c,d)=>Math.exp(-(((u-a)/b)**6+((v-c)/d)**6))
    const l=.09+.27*v+.87*panel(.27,.085,.66,.125)+.58*panel(.83,.05,.59,.24)+
      .96*panel(.62,.022,.53,.24)+.57*panel(.48,.25,.91,.08)
    const channel=m=>255*Math.min(1,l*m)
    data.set([channel(.98),channel(.99),channel(1.09),255],(y*w+x)*4)
  }
  const map=new T.DataTexture(data,w,h)
  map.mapping=T.EquirectangularReflectionMapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

const clamp=(x,lo=-1,hi=1)=>Math.min(hi,Math.max(lo,x))
const pi=Math.PI
function sparkle() {
  const geo=new T.BufferGeometry()
  const p=[]
  for(let i=0;i<35;i++){
    const a=2.4*i, r=.39+.15*((i*17%23)/23)
    p.push(r*Math.sin(a),r*Math.cos(a),.18+.14*Math.sin(7*i))
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{t:{value:0}, hue:{value:new T.Color()}, pixel:{value:1}},
    vertexShader:`
      uniform float t,pixel;
      varying float a;
      void main(){
        float seed=fract(position.y*147.32);
        float phase=clamp(t*1.3-.3*seed,0.,1.);
        a=sin(3.14159*phase)*.98;
        vec3 p=position*(1.+.76*(1.-pow(1.-phase,3.)));
        p.y-=.24*phase*phase;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=(4.+seed*14.)*pixel*a;
      }`,
    fragmentShader:`
      uniform vec3 hue;
      varying float a;
      void main(){
        vec2 q=abs(gl_PointCoord*2.-1.);
        float d=length(q);
        float sp=1.-smoothstep(.04,.19,q.x*q.y*9.+d*.14);
        gl_FragColor=vec4(mix(hue,vec3(1.),.65*(1.-smoothstep(.0,.23,d))),a*max(sp,.26*max(0.,1.-d)));
        #include <colorspace_fragment>
      }`
  })
  return new T.Points(geo,material)
}

// A short, tapered path wraps behind the casing and in front of the lens.
// Its depth is tested against the real meshes. A single strip renders the glow.
function orbit(){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{progress:{value:0}},
    vertexShader:`
      varying vec2 xy;
      uniform float progress;
      void main(){
        xy=uv;
        float a=(progress*1.42-.37*(1.-uv.x))*6.283185-1.2;
        float v=(uv.y-.5)*.44;
        vec3 p=vec3(2.47*cos(a),.64*cos(a)+.34*sin(a)+v,2.47*sin(a));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 xy;
      uniform float progress;
      void main(){
        float x=xy.x, y=abs(xy.y-.5);
        float life=smoothstep(0.,.17,progress)*(1.-smoothstep(.69,1.,progress));
        float line=exp(-y*y*840.)+.36*exp(-y*y*34.);
        float glint=exp(-pow((1.-x)*24.,2.)-85.*y*y);
        vec3 tint=mix(vec3(.56,.04,1.),vec3(.008,.5,1.),x);
        gl_FragColor=vec4(tint+glint*.96,life*x*min(1.,line+glint));
        #include <colorspace_fragment>
      }`
  })
  return new T.Mesh(new T.PlaneGeometry(1,1,130,1),material)
}

export async function mount(art,canvas,context) {
  const mobile=matchMedia('(pointer:coarse)').matches
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(15.6,1.5,.5,40)
  camera.position.z=18
  const uniforms={
    uImage:{value:null},uView:{value:0},uTime:{value:1},uSpark:{value:0},uSweep:{value:-2},uTint:{value:new T.Color(0x397bff)}
  }
  const set=createHeadset(uniforms)
  set.position.set(0,-.17,.68)
  const pivot=new T.Group()
  pivot.add(set)
  scene.add(pivot)
  const shots=[...document.querySelectorAll('.cover img')]
  const textures=shots.map(()=>null)
  function preview(i){
    if(i<0 || !shots[i].naturalWidth || location.protocol==='file:') return
    // The preview never exceeds 640px on screen. Downsample once on demand.
    if(!textures[i]){
      const small=document.createElement('canvas')
      small.width=640
      small.height=360
      small.getContext('2d').drawImage(shots[i],0,0,640,360)
      textures[i]=new T.CanvasTexture(small)
      textures[i].colorSpace=T.SRGBColorSpace
    }
    if(uniforms.uImage.value!==textures[i])uniforms.uView.value=0
    uniforms.uImage.value=textures[i]
  }
  const props=createProps()
  const places=[[-2.17,1.5,.45,1.76],[2.10,1.17,.26,1.78],[2.02,-.97,.82,2.04]]
  const colors=[0xff9c17,0xb748ff,0xff5922].map(v=>new T.Color(v))
  const burst=sparkle()
  const trail=orbit()
  trail.frustumCulled=false
  scene.add(...props,burst,trail)
  const lights=[[0xfffbf6,2.05,-3,6,4],[0xf0f5ff,.60,4,2,3],[0xddeaff,2.3,3,4,-5]]
  scene.add(new T.HemisphereLight(0xfffaff,0xbac5e8,1.26))
  for(const [color,power,x,y,z] of lights){
    const light=new T.DirectionalLight(color,power)
    light.position.set(x,y,z)
    scene.add(light)
  }
  scene.environment=studio()
  scene.environmentIntensity=.57
  let maxRatio=mobile ? 1.65:2
  function size(){
    const w=canvas.clientWidth
    if (!w) return
    const ratio=Math.min(Math.max(1.45,devicePixelRatio),maxRatio,(mobile?800:1360)/w)
    renderer.setSize(Math.round(w*ratio),Math.round(w*ratio/1.5),false)
    burst.material.uniforms.pixel.value=w*ratio/690
  }
  size()
  let tx=0,ty=0,x=0,y=0, yaw=0,goal=0,pitch=0,tilt=0, velocity=0
  let turn=null, tourIndex=0, tourEnd=0, orbitAt=.18
  let selected=-1, particleStart=-5, sweepStart=0,activeTime=0, elapsed=0
  const amounts=[0,0,0]
  const visibility=matchMedia('(prefers-reduced-motion: reduce)')
  const button=art.querySelector('.spin')
  // Start at the poster pose. Only move once the live canvas has replaced it.
  function entrance(delay){
    const t=clamp((elapsed-.19-delay)/1.22,0,1)
    return Math.sin(pi*t)**2*(1-t)*1.75
  }
  function pose(dt,initial=false) {
    const a=1-Math.exp(-dt*9)
    x+=(tx-x)*a
    y+=(ty-y)*a
    if (!drag){
      if(Math.abs(velocity)>.012){
        goal+=dt*velocity
        velocity*=Math.exp(-dt*4.5)
      }
      tilt*=1-a
    }
    if(turn){
      const t=clamp((elapsed-turn.start)/1.18,0,1)
      yaw=turn.from+(turn.to-turn.from)*(.5-.5*Math.cos(pi*t))
      goal=yaw
      if(t===1){
        turn=null
        if(mobile){
          goal=yaw=0
          focus(tourIndex++%3)
          tourEnd=elapsed+2
        }
      }
    } else yaw+=(goal-yaw)*(1-Math.exp(-dt*(drag?27:9)))
    if(tourEnd && elapsed>=tourEnd){tourEnd=0;focus(-1)}
    pitch+=(tilt-pitch)*a
    const rise=initial?0:entrance(0)
    const flying=clamp((elapsed-orbitAt)/1.28,0,1)
    trail.visible=flying>0&&flying<1
    trail.position.set(-.885,-.16,-.17)
    trail.material.uniforms.progress.value=flying
    const float=clamp((activeTime-elapsed)/1.1,0,1)*clamp((elapsed-.18)*3.5,0,1)
    const wave=Math.sin(elapsed*1.78)*float
    pivot.rotation.set(.396+.112*y+pitch+.025*wave+.09*rise-.18*uniforms.uView.value,
      -.55+.31*x+yaw-.39*rise+uniforms.uView.value*(.4-.26*x),-.074+.04*x-.048*rise,'ZXY')
    pivot.position.set(-.965+x*.058,-.16-y*.05+wave*.032,-.25)
    pivot.scale.setScalar(1.042*(1-.042*rise))
    uniforms.uTime.value=1.85+Math.max(0,elapsed-.18)
    uniforms.uView.value+=((selected>=0&&textures[selected]?1:0)-uniforms.uView.value)*a
    uniforms.uSpark.value+=(Number(selected>=0)-uniforms.uSpark.value)*a
    if(selected>=0)uniforms.uTint.value.lerp(colors[selected],a)
    uniforms.uSweep.value=initial?2:clamp((elapsed-sweepStart)*1.12,0,1)*4-2
    for(let i=0;i<3;i++){
      const item=props[i]
      const [px,py,pz,scale]=places[i]
      const h=amounts[i]+=(Number(selected===i)-amounts[i])*a
      const lift=initial?0:entrance(.084*i)
      const anim=elapsed*1.65+i*2
      const zShift=Math.sin(anim)*float
      item.scale.setScalar(scale*(1+.04*lift)*(1+.075*h))
      item.position.set(px*(1+.016*lift)-x*.103,py*(1+.053*lift)+.041*zShift+y*.076+h*.043,pz+h*.58)
      item.rotation.set(.15*y+zShift*.048,.28*x+.13*Math.cos(anim)*float+.66*lift+h*(i===1?.5:-.43),.055*x+.05*zShift+h*(i===1?-.18:.15)+(i-1)*.24*lift)
      if(item.userData.glow)item.userData.glow.value=1+.65*h+.13*zShift
    }
    const t=(elapsed-particleStart)/.82
    burst.visible=t>=0 && t<1
    if(burst.visible)burst.material.uniforms.t.value=t
  }

  let running=false,seen=true,last=0,raf=0,drag=null, slow=0,disposed=false
  function render(now) {
    raf=0
    if(!seen||document.hidden||disposed||visibility.matches||context.isContextLost())return
    const delta=last?(now-last)/1000:.016
    const interacting=turn||drag||Math.abs(goal-yaw)>.01||Math.abs(tx-x)>.012||amounts.some((h,i)=>Math.abs(h-Number(selected===i))>.01)
    if(!interacting && elapsed>1.4 && delta<(mobile?.040:.030)){
      raf=requestAnimationFrame(render)
      return
    }
    if(delta>.05&&elapsed>.3&&elapsed<3.8&&++slow===9){
      maxRatio=1
      size()
    }
    const dt=Math.min(.065,delta)
    last=now
    elapsed+=dt
    pose(dt)
    renderer.render(scene,camera)
    if(!running){
      running=true
      art.classList.add('live')
      button.hidden=false
    }
    if(elapsed<activeTime||interacting||Math.abs(velocity)>.012){
      if(!raf)raf=requestAnimationFrame(render)
    }else last=0
  }
  function wake(secs=3.2){
    activeTime=Math.max(activeTime,elapsed+secs)
    if(!raf&&seen&&!disposed&&!document.hidden)raf=requestAnimationFrame(render)
  }
  function focus(i) {
    if(selected===i)return
    if(i>=0){turn=null;velocity=0;goal=yaw;tourEnd=0}
    selected=i
    if(i>=0){
      preview(i)
      if(!drag)goal=Math.round(goal/(2*pi))*2*pi
      const [cx,cy,cz,s]=places[i]
      burst.position.set(cx,cy,cz+.4)
      burst.scale.setScalar(s)
      burst.material.uniforms.hue.value.copy(colors[i])
      sweepStart=particleStart=elapsed
    }
    wake()
  }

  const listeners=new AbortController()
  function on(el,type,handler){el.addEventListener(type,handler,{signal:listeners.signal})}
  const links=[...art.querySelectorAll('.prop')]
  for (const [i,link] of links.entries()) {
    const card=document.querySelector('.entry[href="'+link.hash+'"]')
    for (const el of [link,card]) {
      on(el,'pointerenter',()=>{if(!drag)focus(i)})
      on(el,'pointerleave',()=>focus(-1))
      on(el,'focus',()=>focus(i))
      on(el,'blur',()=>focus(-1))
    }
  }
  on(document,'pointermove',e=>{
    if(!seen||e.pointerType==='touch'||drag)return
    tx=clamp(2*e.clientX/innerWidth-1)
    ty=clamp(2*e.clientY/innerHeight-1)
    wake(2.7)
  })
  on(document.documentElement,'pointerleave',()=>{tx=ty=0;wake(1.6)})
  function spin(){
    if(turn)return
    focus(-1)
    velocity=0
    tourEnd=0
    const next=Math.round(yaw/(2*pi)+1)*2*pi
    turn={start:elapsed,from:yaw,to:next}
    orbitAt=elapsed
    sweepStart=elapsed+.47
    wake(4.5)
  }
  on(button,'click',spin)
  on(button,'keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    turn=null; tourEnd=0; focus(-1); velocity=0
    goal+=(e.key==='ArrowLeft'?-1:1)*pi/6
    wake()
  })
  on(canvas,'pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return
    turn=null; tourEnd=0; focus(-1)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.timeStamp,d:0}
    canvas.setPointerCapture(e.pointerId)
    velocity=0
    goal=yaw
    art.classList.add('drag')
    wake()
  })
  on(canvas,'pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y
    const scale=pi*2.15/art.clientWidth
    velocity=clamp(1000*dx*scale/Math.max(8,e.timeStamp-drag.last),-5,5)
    goal+=dx*scale
    tilt=clamp(tilt+dy*scale*.56,-.52,.55)
    drag.d+=Math.abs(dx)+Math.abs(dy)
    drag.x=e.clientX;drag.y=e.clientY;drag.last=e.timeStamp
    wake()
  })
  function end(e) {
    if(!drag||drag.id!==e.pointerId)return
    if(e.type==='pointerup'&&drag.d<5)spin()
    if(e.timeStamp-drag.last>90||drag.d<5||e.type==='pointercancel')velocity=0
    drag=null
    art.classList.remove('drag')
    wake()
  }
  for(const evt of ['pointerup','pointercancel','lostpointercapture'])on(canvas,evt,end)
  const resize=new ResizeObserver(()=>{if(canvas.clientWidth){size();wake(1.6)}})
  const view=new IntersectionObserver(([entry])=>{
    seen=entry.isIntersecting
    last=0
    if(seen)wake(2.2)
    else {cancelAnimationFrame(raf);raf=0;tx=ty=0;selected=-1;turn=null;tourEnd=0}
  })
  function dispose(){
    if(disposed)return
    disposed=true
    cancelAnimationFrame(raf)
    listeners.abort()
    view.disconnect();resize.disconnect()
    art.classList.remove('live','drag')
    button.hidden=true
    scene.traverse(obj=>{
      obj.geometry?.dispose()
      obj.material?.map?.dispose()
      obj.material?.dispose()
    })
    for(const map of textures)map?.dispose()
    scene.environment.dispose()
    renderer.dispose()
    canvas.remove()
  }
  on(document,'visibilitychange',()=>{last=0;wake(2)})
  on(canvas,'webglcontextlost',dispose)
  on(visibility,'change',dispose)
  pose(0,true)
  burst.visible=trail.visible=true
  await renderer.compileAsync(scene,camera)
  if(disposed||visibility.matches||context.isContextLost())return dispose()
  resize.observe(art);view.observe(art)
  wake(4.6)
}
