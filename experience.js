(() => {
  // Keep real anchors for keyboard access, opening in a new tab and no-JS visits.
  // Normal navigation scrolls without creating a fragment or a history entry.
  const sections = new Map()
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    const section = document.getElementById(link.hash.slice(1))
    if (!section) continue
    sections.set(link.hash, section)
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      section.tabIndex = -1
      section.focus({ preventScroll: true })
      // The stylesheet chooses smooth or reduced motion.
      section.scrollIntoView({ block: 'start' })
    })
  }

  function openSharedSection() {
    const section = sections.get(location.hash)
    if (!section) return
    history.replaceState(history.state, '', location.href.split('#')[0])
    section.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  window.addEventListener('hashchange', openSharedSection)
  openSharedSection()

  const art=document.querySelector('.art')
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const connection=navigator.connection
  let loading=false
  async function start() {
    if(loading || reduce.matches || art.querySelector('canvas') || connection?.saveData ||
      ['slow-2g','2g'].includes(connection?.effectiveType) || !window.WebGL2RenderingContext)return
    const canvas=document.createElement('canvas')
    const context=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'})
    if(!context)return
    loading=true
    try {
      if(!window.StudioXR)await new Promise((resolve,reject)=>{
        const script=document.createElement('script')
        script.src='studio.js'
        script.onload=resolve
        script.onerror=reject
        document.head.append(script)
      })
      if(reduce.matches)return
      canvas.setAttribute('aria-hidden','true')
      art.querySelector('img').after(canvas)
      await window.StudioXR.mount(art,canvas,context)
    }catch{
      art.classList.remove('live')
      canvas.remove()
    }finally{loading=false}
  }
  if(!('IntersectionObserver' in window && 'ResizeObserver' in window))return
  reduce.addEventListener('change',()=>{ if(!reduce.matches)start() })
  const observer=new IntersectionObserver(entries=>{
    if(entries[0].isIntersecting){ observer.disconnect();start() }
  })
  observer.observe(art)

  // Normal links and readable content stay in the document even without WebGL.
  const reveal=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      reveal.unobserve(entry.target)
      if(reduce.matches||entry.target.matches(':target')||entry.target.contains(document.activeElement))continue
      for(const [i,child] of [...entry.target.children].entries()){
        child.animate([{opacity:.55,transform:'translateY(22px)'},{opacity:1,transform:'none'}],
          {duration:520,delay:i*70,easing:'cubic-bezier(.22,.78,.16,1)',fill:'backwards'})
      }
    }
  },{threshold:.08})
  document.querySelectorAll('article').forEach(el=>reveal.observe(el))
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){
    for(const link of document.querySelectorAll('.entry')){
      const cover=link.querySelector('.cover')
      link.addEventListener('pointermove',e=>{
        if(reduce.matches)return
        const r=link.getBoundingClientRect()
        const x=(e.clientX-r.left)/r.width-.5, y=(e.clientY-r.top)/r.height-.5
        cover.style.transform='perspective(920px) rotateX('+(-8*y)+'deg) rotateY('+(10*x)+'deg) translateZ(6px)'
      })
      const reset=()=>cover.style.removeProperty('transform')
      link.addEventListener('pointerleave',reset)
      reduce.addEventListener('change',reset)
    }
  }
})()
