const dialog = document.querySelector('dialog')
const [closeButton, previous, next] = dialog.querySelectorAll('button')
const preview = dialog.querySelector('img')
let active

function select(gallery, position) {
  const { links, stage, caption } = gallery
  gallery.index = (position + links.length) % links.length
  const link = links[gallery.index]
  links.forEach(item => item.removeAttribute('aria-current'))
  link.setAttribute('aria-current', 'true')
  stage.href = link.href
  const img = stage.querySelector('img')
  img.src = link.href
  img.alt = link.querySelector('img').alt
  caption.textContent = link.dataset.caption
  if (dialog.open) {
    preview.src = link.href
    preview.alt = img.alt
    dialog.querySelector('strong').textContent = gallery.name + ' · ' + (gallery.index + 1) + ' / ' + links.length
    dialog.querySelector('p').textContent = caption.textContent
  }
}

function step(direction) { select(active, active.index + direction) }

document.querySelectorAll('figure').forEach(figure => {
  const gallery = {
    name: figure.closest('article').querySelector('h2').textContent,
    stage: figure.querySelector('.stage'),
    links: [...figure.querySelectorAll('.strip a')],
    caption: figure.querySelector('figcaption'),
    index: 0
  }
  gallery.links.forEach((link, i) => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      event.preventDefault()
      select(gallery, i)
    })
    link.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return
      event.preventDefault()
      select(gallery, i + (event.key === 'ArrowLeft' ? -1 : 1))
      gallery.links[gallery.index].focus()
    })
  })
  gallery.stage.addEventListener('click', event => {
    if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    active = gallery
    dialog.showModal()
    select(gallery, gallery.index)
  })
})

closeButton.onclick = () => dialog.close()
previous.onclick = () => step(-1)
next.onclick = () => step(1)
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close() })
dialog.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') step(1)
  if (event.key === 'ArrowLeft') step(-1)
})
let start
preview.addEventListener('touchstart', event => { start = event.touches.length === 1 ? event.touches[0] : null }, { passive:true })
preview.addEventListener('touchend', event => {
  if (!start) return
  const dx = event.changedTouches[0].clientX - start.clientX
  const dy = event.changedTouches[0].clientY - start.clientY
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1)
  start = null
}, { passive:true })
