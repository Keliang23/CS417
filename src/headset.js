import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const tau = Math.PI * 2
const vec = (...xyz) => new T.Vector3(...xyz)
const material = (color, roughness, metalness = 0, extra = {}) =>
  new T.MeshStandardMaterial({color, roughness, metalness, ...extra})

// Rings run from the back of the faceplate toward its optical surface.
// A shallow convex sweep across the visor keeps the reflections moving in 3D.
function face(rings, mat) {
  const pos = [], index = [], count = 160
  for (const [k,depth] of rings) {
    for (let i = 0; i < count; i++) {
      const t = tau*i/count
      const s = Math.sin(t), c = Math.cos(t)
      const f = a => a*Math.pow(.025+a*a,-.185)
      const x = f(c)*(1-.028*s), y = f(s)*(1-.086*x*x)
      const bridge = s < 0 ? .31*Math.exp(-x*x*10) : 0
      pos.push(k*1.86*x, k*(y+bridge),depth-k*k*(.46*x*x+.17*y*y))
    }
  }
  for (let r=1; r<rings.length; r++) {
    for (let i=0;i<count;i++) {
      const a=(r-1)*count+i, b=(r-1)*count+(i+1)%count
      index.push(a,b,a+count,b,b+count,a+count)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return new T.Mesh(geo,mat)
}

// A rounded rectangular section swept along a 3D centerline. Tangents define
// the frame, so the headband and crown stay flat rather than twisting like tubes.
function band(points, width, thick, axis, mat, close=false) {
  const curve = new T.CatmullRomCurve3(points.map(p=>vec(...p)),close)
  const pos=[], uv=[], index=[], steps=64, sides=16
  const signPow=a=>Math.sign(a)*Math.pow(Math.abs(a),.4)
  for(let i=0;i<=steps;i++) {
    const f=i/steps, p=curve.getPointAt(f), dir=curve.getTangentAt(f)
    const n=dir.clone().cross(axis).normalize(), w=n.clone().cross(dir).normalize()
    for(let j=0;j<=sides;j++) {
      const t=j*tau/sides
      const q=p.clone().addScaledVector(w,width*signPow(Math.cos(t))).addScaledVector(n,thick*signPow(Math.sin(t)))
      pos.push(...q.toArray())
      uv.push(f*curve.getLength()*1.3,j/sides*width*5)
      if(i && j){
        const b=i*(sides+1)+j, a=b-sides-1
        index.push(a-1,b-1,a,a,b-1,b)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return new T.Mesh(g,mat)
}

function textile(color) {
  const n=128, bytes = new Uint8Array(n*n*4)
  let seed=91
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const stitch = (Math.cos((x+y)*Math.PI/4)+Math.sin((x-y)*Math.PI/2))*12
    const v=198 + stitch + (seed/4294967296-.5)*55
    const i=4*(y*n+x)
    bytes.set([v,v,v,255],i)
  }
  const tex=new T.DataTexture(bytes,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipMapLinearFilter
  tex.needsUpdate=true
  return material(color,.94,0,{map:tex,side:T.DoubleSide})
}

function visor(clock) {
  return new T.ShaderMaterial({
    uniforms:clock,
    vertexShader:`
      varying vec3 p, v, n;
      void main(){
        p=position;
        n=normalMatrix * normal;
        vec4 view=modelViewMatrix*vec4(position,1.);
        v=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec3 p, v, n;
      uniform float uTime,uSpark,uSweep;
      uniform vec3 uTint;
      uniform sampler2D uImage;
      uniform float uView;
      float band(float x, float w) { return exp(-x*x/(w*w)); }
      void main(){
        vec3 N=normalize(n), V=normalize(v);
        vec3 R=reflect(-V,N);
        float fr=pow(1.-max(0.,dot(N,V)),3.);
        vec2 q=p.xy*vec2(.59,1.);
        vec2 uv=q+R.xy*vec2(.35,.36);
        float xt=uv.x+.18*sin(uTime*.52);
        float arc=uv.y-.36*sin(xt*2.18+uTime*.63)-.16*xt+.18;
        float low=uv.y+.39+.38*sin(xt*2.4-uTime*.38);
        vec3 col=vec3(.003,.004,.016)+vec3(.002,.005,.014)*q.y;
        vec3 azure=vec3(.012,.205,1.);
        vec3 violet=vec3(.355,.012,1.);
        vec3 hue=mix(azure,violet,smoothstep(-.55,.45,xt));
        hue=mix(hue,uTint,.56*uSpark);
        float falloff=exp(-1.4*xt*xt);
        col+=hue*falloff*(.20*band(arc,.43)+.22*band(arc,.14)+.17*band(low,.21));
        col+=mix(vec3(.01,.42,1.),vec3(.69,.03,1.),smoothstep(-.6,.45,xt))*
          (.62*band(arc,.016)+.18*band(arc-.045,.047)+.35*band(low,.024))*falloff;
        col+=vec3(.04,.11,.95)*band(uv.x+.89,.24)*smoothstep(-.55,.85,uv.y);
        col+=vec3(.26,.54,1.)*band(uv.x+.91-.13*uv.y,.026)*smoothstep(-.25,.98,uv.y);
        col+=vec3(.38,.024,.78)*band(uv.x-.91,.2)*band(uv.y+.18,.54);
        float ray=arc+.08*sin(xt*2.1+uTime*.46);
        float filaments=pow(.5+.5*sin(108.*ray+sin(xt*9.)*1.8),3.);
        col+=mix(azure,violet,smoothstep(-.17,.58,xt))*band(ray+.035,.22)
          *(.3*filaments+.4*band(ray,.038))*(.66+.32*sin(xt*5.+uTime*.45));
        col+=vec3(0.,.115,.28)*band(low-.07,.14)*(.55+.45*sin(98.*low+xt*3.));
        vec2 sampleUV=vec2(.5,.52)+q*vec2(.477,.49)+R.xy*.024;
        vec3 game=texture2D(uImage,sampleUV).rgb;
        float edge=smoothstep(.61,.96,length(q*vec2(.99,1.)));
        col=mix(col,game*1.38+col*(.055+.21*edge),uView*(1.-.48*edge));
        float rim=smoothstep(.18,.92,fr);
        col+=vec3(.21,.37,.66)*rim;
        float softbox=smoothstep(.3,.85,R.y)*band(R.x+.45,.57);
        col+=vec3(.42,.58,.95)*softbox;
        col+=vec3(.76,.85,1.)*band(R.y-.71,.033)*band(R.x+.58,.4);
        col+=vec3(.82,.88,1.)*band(R.x-.25*R.y+.95,.038)*smoothstep(.1,.55,R.y);
        col+=vec3(.68,.8,1.)*band(q.x-.35*q.y-uSweep,.085)*.26;
        col+=.025*vec3(.28,.51,.95)*(1.-smoothstep(-.92,-.58,q.y));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
}

export function createHeadset(clock) {
  const set=new T.Group()
  const shell=material(0xe1e2e7,.32,.25)
  const satin=material(0xb9bccc,.29,.54)
  const black=material(0x141625,.36,.32)
  const trim=material(0x383949,.17,.78)
  const cushion=material(0x232331,.87)
  const strap=textile(0xf6f2f4)
  const weave=textile(0x353540)
  function part(geo,mat,x,y,z) {
    const m=new T.Mesh(geo,mat)
    m.position.set(x,y,z)
    set.add(m)
    return m
  }
  function box(x,y,z,w,h,d,r,mat) {
    return part(new RoundedBoxGeometry(w,h,d,3,r),mat,x,y,z)
  }
  const fill = (r,z,count=24) => Array.from({length:count},(_,i)=>[r*(1-(i+1)/count),z])
  set.add(
    face([[0,.04],[.83,.04],[.93,.068],[.984,.148],[1,.25],[1,.57],[.993,.65],[.977,.705],[.951,.735],[.92,.742]],shell),
    face([[.999,.35],[1.001,.357],[1.001,.369],[.999,.373]],satin),
    face([[.945,.733],[.932,.762],[.908,.766],[.89,.763]],trim),
    face([[.916,.761],[.902,.779],[.883,.783],[.86,.78]],black),
    face([[.879,.776],[.868,.803],[.85,.823],[.829,.832],...fill(.829,.832,36)],visor(clock)),
    face([[0,-.05],[.7,-.06],[.82,-.093],[.92,-.064],[.954,-.02],[.958,.039],[.94,.112]],cushion),
    face([[.69,-.045],[.734,-.16],[.793,-.23],[.858,-.235],[.91,-.19],[.947,-.1],[.944,.006]],weave)
  )
  for(const side of [-1,1]){
    // The eye cups, adjustment dial, vent and strap mounts remain visible when turned.
    const x=.77*side
    const optical=part(new T.TorusGeometry(.515,.076,10,48),black,x,.04,-.226)
    optical.rotation.y=side*.2
    const lens=part(new T.SphereGeometry(.47,36,16),material(0x293457,.095,.74),x,.04,-.243)
    lens.scale.z=.26
    lens.rotation.y=side*.2
    box(1.845*side,.055,-.27,.152,.45,1.04,.075,shell)
    box(1.91*side,.055,-.66,.065,.438,.13,.03,satin)
    box(1.925*side,.055,-.64,.058,.33,.039,.018,black)
    const vent=box(1.266*side,.848,.066,.49,.058,.094,.027,black)
    vent.rotation.z=-.39*side
    vent.rotation.y=.35*side
    box(side*.87,.948,.13,.42,.079,.145,.038,satin).rotation.z=-side*.10
    box(side*.87,.979,.13,.40,.066,.13,.03,shell).rotation.z=-side*.10
  }
  set.add(
    band([[-1.835,.06,-.45],[-1.84,.08,-1.03],[-1.57,.08,-1.65],[-.99,.06,-2.06],[0,.05,-2.24],[.99,.06,-2.06],[1.57,.08,-1.65],[1.84,.08,-1.03],[1.835,.06,-.45]],.24,.058,vec(0,1,0),strap),
    band([[0,.8,.005],[0,1.29,-.28],[0,1.565,-.93],[0,1.45,-1.57],[0,1.07,-1.99],[0,.61,-2.19],[0,.09,-2.24]],.25,.043,vec(1,0,0),strap),
    band([[-1.22,.05,-1.79],[-.62,.05,-2.01],[0,.05,-2.08],[.62,.05,-2.01],[1.22,.05,-1.79]],.261,.115,vec(0,1,0),weave)
  )
  box(0,.04,-2.246,.57,.49,.158,.07,shell)
  const dial=part(new T.CylinderGeometry(.175,.175,.095,48),satin,0,.04,-2.33)
  dial.rotation.x=Math.PI/2
  part(new T.CylinderGeometry(.148,.148,.06,48),shell,0,.04,-2.37).rotation.x=Math.PI/2
  return set
}
