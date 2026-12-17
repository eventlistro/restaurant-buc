import './style.css'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { MENU } from './menu.js'

gsap.registerPlugin(ScrollTrigger)

/* ── Date client: de verificat cu restaurantul înainte de lansare ── */
const CONFIG = {
  ialocId: '4299',                // widget-ul de rezervări de pe site-ul actual
  phone: '+40745091099',
  // TODO: programul real al locației din București; gol = rândul „Program” nu apare
  hours: '',
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const small = () => innerWidth < 821 && innerHeight > innerWidth

/* ── Scroll lin ── */
let lenis = null
if (!reduce) {
  lenis = new Lenis({ lerp: 0.09, smoothWheel: true })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((t) => lenis.raf(t * 1000))
  gsap.ticker.lagSmoothing(0)
}
const scrollTo = (target) => (lenis ? lenis.scrollTo(target, { offset: -10, duration: 1.4 }) : document.querySelector(target)?.scrollIntoView())

document.querySelectorAll('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')
    if (id.length < 2) return
    e.preventDefault()
    if (a.dataset.menuJump) selectTab(MENU.findIndex((c) => c.cat === a.dataset.menuJump))
    scrollTo(id)
  }),
)

/* ── Secvențele de cadre ── */
const clips = {}
let manifest = null
const manifestReady = fetch('/frames/manifest.json').then((r) => r.json()).then((m) => (manifest = m)).catch(() => null)

function loadClip(id, onProgress) {
  if (clips[id]) return clips[id]
  const clip = (clips[id] = { images: [], count: 0, loaded: 0 })
  manifestReady.then(() => {
    if (!manifest?.[id]) return
    const set = small() ? 'm' : 'd'
    clip.count = manifest[id]
    clip.images = new Array(clip.count).fill(null)
    const url = (i) => `/frames/${id}/${set}/f_${String(i + 1).padStart(4, '0')}.webp`
    // întâi cadre rare, apoi completăm: scrub-ul e folosibil imediat
    const order = []
    const seen = new Set()
    for (const step of [12, 6, 3, 1]) for (let i = 0; i < clip.count; i += step) if (!seen.has(i)) (seen.add(i), order.push(i))
    let cursor = 0
    const worker = async () => {
      while (cursor < order.length) {
        const i = order[cursor++]
        await new Promise((res) => {
          const img = new Image()
          img.decoding = 'async'
          img.onerror = res
          img.src = url(i)
          // decodăm în fundal, ca primul drawImage să nu blocheze scroll-ul
          img.decode().then(() => ((clip.images[i] = img), res()), res)
        })
        clip.loaded++
        onProgress?.()
      }
    }
    Promise.all(Array.from({ length: 4 }, worker))
  })
  return clip
}

function nearestFrame(clip, i) {
  const imgs = clip.images
  if (imgs[i]) return imgs[i]
  for (let d = 1; d < imgs.length; d++) {
    if (imgs[i - d]) return imgs[i - d]
    if (imgs[i + d]) return imgs[i + d]
  }
  return null
}

/* ── Scenele video ── */
// opacitate pentru un text vizibil între a și b; a ≤ 0 = vizibil de la început, b ≥ 1 = rămâne până la final
const fade = (p, a, b, w = 0.07) =>
  Math.max(0, Math.min(1, a <= 0 ? 1 : (p - a) / w, b >= 1 ? 1 : (b - p) / w))

document.querySelectorAll('[data-scene]').forEach((section, index) => {
  const id = section.dataset.scene
  const canvas = section.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const cues = [...section.querySelectorAll('.cue')].map((el) => ({ el, a: +el.dataset.in, b: +el.dataset.out }))
  const hint = section.querySelector('[data-hint]')
  let progress = 0
  let clip = null
  let raf = 0
  let shown = null // ultimul cadru desenat: nu redesenăm dacă nu s-a schimbat
  let lastW = 0
  let lastH = 0

  const size = () => {
    // pânza nu are nevoie de mai mulți pixeli decât au cadrele (1600 desktop, 720 mobil)
    const cw = canvas.clientWidth
    const ch = canvas.clientHeight
    const dpr = Math.min(devicePixelRatio || 1, 1.6, Math.max(1, (small() ? 720 : 1600) / cw))
    const w = Math.round(cw * dpr)
    const h = Math.round(ch * dpr)
    if (w === lastW && h === lastH) return
    canvas.width = lastW = w
    canvas.height = lastH = h
    shown = null
    draw()
  }

  function draw() {
    raf = 0
    const w = canvas.width
    const h = canvas.height
    const img = clip?.count ? nearestFrame(clip, Math.round(progress * (clip.count - 1))) : null
    if (img === shown && img) return
    shown = img
    if (!img) {
      ctx.fillStyle = '#14050f'
      ctx.fillRect(0, 0, w, h)
      return
    }
    const r = Math.max(w / img.width, h / img.height)
    const dw = img.width * r
    const dh = img.height * r
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  const schedule = () => raf || (raf = requestAnimationFrame(draw))
  const cueState = new Map()

  const start = () => {
    if (!clip) clip = loadClip(id, schedule)
  }
  if (index === 0) start()
  else new IntersectionObserver(([e], io) => e.isIntersecting && (start(), io.disconnect()), { rootMargin: '150% 0px' }).observe(section)

  const render = () => {
    // zoom-ul lent se face pe GPU, nu prin redesenare
    canvas.style.transform = `scale(${(1.02 + progress * 0.04).toFixed(4)})`
    for (const c of cues) {
      const o = Math.round(fade(progress, c.a, c.b) * 100) / 100
      if (cueState.get(c) === o) continue
      cueState.set(c, o)
      c.el.style.opacity = o
      c.el.style.visibility = o > 0.01 ? 'visible' : 'hidden'
      if (!c.el.classList.contains('cue--side') || small()) c.el.style.translate = `0 ${(1 - o) * 18}px`
    }
    if (hint) hint.style.opacity = progress < 0.02 ? 1 : 0
    schedule()
  }

  ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => ((progress = self.progress), render()),
    onRefresh: (self) => ((progress = self.progress), render()),
  })
  addEventListener('resize', size)
  size()
  render()
})

/* ── Manifestul se aprinde cuvânt cu cuvânt ── */
const words = document.querySelector('[data-words]')
if (words) {
  words.innerHTML = words.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ')
  const spans = words.querySelectorAll('.w')
  if (!reduce)
    ScrollTrigger.create({
      trigger: words,
      start: 'top 80%',
      end: 'bottom 45%',
      onUpdate: ({ progress }) => {
        const lit = progress * spans.length * 1.1
        spans.forEach((s, i) => {
          const o = Math.round(Math.min(1, Math.max(0.16, lit - i + 0.16)) * 50) / 50
          if (s._o !== o) s.style.opacity = s._o = o
        })
      },
    })
}

/* ── Distribuția: galerie orizontală pe desktop ── */
const mm = gsap.matchMedia()
mm.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)', () => {
  const track = document.querySelector('[data-track]')
  const pin = document.querySelector('.cast__pin')
  const distance = () => Math.max(0, track.scrollWidth - innerWidth)
  gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    scrollTrigger: { trigger: '.cast', pin, start: 'top top', end: () => `+=${distance()}`, scrub: 0.6, invalidateOnRefresh: true },
  })
})

/* ── Meniul ── */
const tabs = document.querySelector('[data-tabs]')
const panel = document.querySelector('[data-panel]')
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

tabs.innerHTML = MENU.map(
  (c, i) => `<button class="tab" role="tab" id="tab-${i}" aria-controls="menu-panel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(c.cat)}</button>`,
).join('')
panel.id = 'menu-panel'
const tabEls = [...tabs.children]

function selectTab(i, focus = false) {
  if (i < 0) return
  tabEls.forEach((t, j) => {
    t.setAttribute('aria-selected', j === i)
    t.tabIndex = j === i ? 0 : -1
  })
  if (focus) tabEls[i].focus()
  panel.setAttribute('aria-labelledby', `tab-${i}`)
  panel.innerHTML = MENU[i].items
    .map(
      (it) => `<article class="item">
        <div class="item__row"><h3 class="item__name">${esc(it.n)}</h3><span class="item__fill"></span><span class="item__price">${it.p} lei</span></div>
        <p class="item__desc"><span class="item__w">${esc(it.w)}</span>${esc(it.d)}</p>
      </article>`,
    )
    .join('')
  panel.classList.remove('is-swap')
  void panel.offsetWidth
  panel.classList.add('is-swap')
  ScrollTrigger.refresh()
}
tabEls.forEach((t, i) => t.addEventListener('click', () => selectTab(i)))
tabs.addEventListener('keydown', (e) => {
  const cur = tabEls.findIndex((t) => t.getAttribute('aria-selected') === 'true')
  const next = { ArrowRight: cur + 1, ArrowLeft: cur - 1, Home: 0, End: tabEls.length - 1 }[e.key]
  if (next === undefined) return
  e.preventDefault()
  selectTab((next + tabEls.length) % tabEls.length, true)
})
selectTab(0)

/* ── Bara și indicatorul actului ── */
const bar = document.querySelector('[data-bar]')
ScrollTrigger.create({ start: 60, onToggle: (s) => bar.classList.toggle('is-solid', s.isActive) })

const railAct = document.querySelector('[data-rail-act]')
const railTitle = document.querySelector('[data-rail-title]')
document.querySelectorAll('[data-act]').forEach((el) =>
  ScrollTrigger.create({
    trigger: el,
    start: 'top 55%',
    end: 'bottom 55%',
    onToggle: (s) => s.isActive && ((railAct.textContent = el.dataset.act), (railTitle.textContent = el.dataset.title)),
  }),
)

/* ── Rezervări prin ialoc ──
   Widget-ul prinde click-urile pe linkurile „?venueId=…&bookNow=true” și deschide fereastra de rezervare.
   Dacă scriptul nu s-a încărcat încă, linkul reîncarcă pagina cu bookNow, iar widget-ul se deschide singur. */
window.ialocEmbedWidget ??= ((q) => ({
  _q: q,
  init() { this._q.push(['init', arguments]) },
  show() { this._q.push(['show', arguments]) },
  hide() { this._q.push(['hide', arguments]) },
}))([])
window.ialocEmbedWidget.init({ source: 'ialoc-widget-embed', locale: 'ro', embedMode: 'popup', ialocId: CONFIG.ialocId })
const ialocScript = document.createElement('script')
ialocScript.src = 'https://widget.ialoc.ro/embed.js?ver=1.3'
ialocScript.async = true
document.head.appendChild(ialocScript)

const hours = document.querySelector('[data-hours]')
if (CONFIG.hours) hours.textContent = CONFIG.hours
else hours.parentElement.remove()

addEventListener('load', () => ScrollTrigger.refresh())
