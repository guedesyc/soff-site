const select = selector => document.querySelector(selector)
const intro = select('#intro')
const catalog = select('main')
const canvas = select('canvas')
// WebGL2 quando o aparelho oferece; senão, o Canvas 2D original.
const gpu = typeof createParticles === 'function' ? createParticles(canvas, logoPixels) : null
const ctx = gpu ? null : canvas.getContext('2d')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let start = null
let frame

function resize() {
  if (gpu) return gpu.resize()
  const ratio = Math.min(devicePixelRatio, 2)
  canvas.width = canvas.clientWidth * ratio
  canvas.height = canvas.clientHeight * ratio
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
}
window.addEventListener('resize', resize)
resize()

function noise(index) {
  const value = Math.sin(index * 52.31) * 49321
  return value - Math.floor(value)
}
const particles = logoPixels.map((pixel, index) => ({
  x: (pixel % 455 - 227.5) / 455,
  y: (Math.floor(pixel / 455) - 125) / 455,
  phase: noise(index) * 6.28,
  reach: noise(index + 101),
  delay: noise(index + 501) * .38
}))

function mist(t, bottle) {
  if (t < .09 || t > 1.45) return
  const originX = bottle.left + bottle.width * .537
  const originY = bottle.top + bottle.height * .194
  ctx.fillStyle = '#edf3ff'
  ctx.globalAlpha = .38 * Math.min(1, (1.45 - t) * 1.6)
  for (const p of particles) {
    const age = t - .09 - p.delay
    if (age < 0) continue
    const radius = bottle.width * (.12 + .65 * p.reach) * (1 - Math.exp(-age * 3))
    const angle = -.15 + Math.sin(p.phase) * (.1 + age * .55)
    const x = originX + radius * Math.cos(angle)
    const y = originY + radius * Math.sin(angle) + 26 * age * age
    ctx.fillRect(x, y, 1.2, 1.2)
  }
}

function draw(now) {
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  const bottle = select('#bottle').getBoundingClientRect()
  const scale = select('#reveal').clientWidth
  const t = start === null ? 0 : (now - start) / 1000
  if (gpu) {
    gpu.render(introState(now, t, w, h, bottle, scale))
    return advance(t)
  }
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#cad3e0'
  for (const p of particles.slice(0, 260)) {
    const x = w * p.reach
    const y = h * (.5 + .26 * Math.sin(p.phase + now / 9000))
    ctx.globalAlpha = .32 + .29 * Math.sin(now / 850 + p.delay * 80)
    ctx.fillRect(x, y, 1.5, 1.5)
  }
  if (start !== null) {
    mist(t, bottle)
    ctx.fillStyle = t > 1.8 ? '#f8fbff' : '#c5cfdf'
    ctx.globalAlpha = Math.min(.93, Math.max(0, (2.85 - t) * 2))
    for (const p of particles) {
      const progress = Math.min(1, (t - .35 - p.delay) / 1.8)
      if (progress < 0) continue
      const spread = Math.sin(Math.PI * Math.sqrt(progress)) * p.reach
      const ease = progress * progress * (3 - 2 * progress)
      const angle = p.phase + progress * 1.9
      const x = w / 2 + bottle.width * .036 * (1 - ease)
        + p.x * scale * ease + Math.cos(angle) * spread * w * .55
      const y = (bottle.top + bottle.height * .194) * (1 - ease)
        + (h / 2 + p.y * scale) * ease + Math.sin(angle) * spread * h * .36
      const size = 1 + p.reach * 1.3
      ctx.fillRect(x, y, size, size)
    }
  }
  advance(t)
}

// Roteiro da intro (segundos desde o toque): logo nítido, zoom, branco, catálogo.
function advance(t) {
  if (start !== null) {
    if (t > 2.15) intro.classList.add('formed')
    if (t > 3) intro.classList.add('zoom')
    if (t > 4.02) intro.classList.add('white')
    if (t > 4.75) return openCatalog()
  }
  frame = requestAnimationFrame(draw)
}

const reveal = select('#reveal')
function introState(now, t, w, h, bottle, scale) {
  let zoom = 1
  if (intro.classList.contains('zoom')) {
    const matrix = getComputedStyle(reveal).transform
    zoom = matrix.startsWith('matrix(') ? parseFloat(matrix.slice(7)) || 1 : 1
  }
  const height = reveal.clientHeight
  return {
    now,
    t: start === null ? -1 : t,
    nozzle: [bottle.left + bottle.width * .537, bottle.top + bottle.height * .194],
    unit: bottle.width / 600,
    logoCenter: [w / 2, h / 2],
    logoScale: scale,
    // Mesmo ponto do logo para onde vai a câmera (transform-origin 61.6% 44%).
    zoomCenter: [w / 2 + (.616 - .5) * scale, h / 2 + (.44 - .5) * height],
    zoom,
    zoomFade: Math.min(1, Math.max(0, (zoom - 1.3) / 4.5))
  }
}
function openCatalog() {
  cancelAnimationFrame(frame)
  intro.hidden = true
  catalog.hidden = false
  select('h1').focus({preventScroll:true})
  window.scrollTo(0, 0)
}
function activate() {
  if (reduced.matches) return openCatalog()
  if (start !== null) return
  start = performance.now()
  intro.classList.add('playing')
}
select('#bottle').onclick = select('#spray').onclick = activate
select('#skip').onclick = openCatalog
select('#replay').onclick = () => {
  catalog.hidden = true
  intro.hidden = false
  intro.className = ''
  start = null
  resize()
  select('#spray').focus({preventScroll:true})
  if (!reduced.matches) frame = requestAnimationFrame(draw)
}
if (!reduced.matches) frame = requestAnimationFrame(draw)
reduced.onchange = () => {
  cancelAnimationFrame(frame)
  if (intro.hidden) return
  if (reduced.matches && start !== null) openCatalog()
  else if (!reduced.matches) frame = requestAnimationFrame(draw)
}

const detail = select('#detail')
const search = select('input')
const grid = select('#products')
const more = select('#more')
let category = 'Todos'
let matches = []
let shown = 0

function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

// Chave de comparação de marcas: "Dolce&Gabbana" e "Dolce & Gabbana" são a mesma marca.
const brandKey = text => normalize(text).replace(/[^a-z0-9]/g, '')

// Favoritos e vistos recentemente ficam no próprio aparelho (localStorage), sem conta.
const store = {
  get(name) { try { return JSON.parse(localStorage.getItem('soff:' + name)) || [] } catch { return [] } },
  set(name, value) { try { localStorage.setItem('soff:' + name, JSON.stringify(value)) } catch {} }
}
let favorites = store.get('favoritos')
let viewed = store.get('vistos')
const heart = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.3s-7.6-4.6-9.2-9.4C1.7 7.6 3.9 4.4 7.2 4.4c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.3 0 5.5 3.2 4.4 6.5-1.6 4.8-9.2 9.4-9.2 9.4Z"/></svg>'
function favoriteButton(item) {
  const button = element('button', '')
  button.className = 'fav'
  button.dataset.id = item.id
  button.innerHTML = heart
  paintFavorite(button)
  button.onclick = event => {
    event.preventDefault()
    event.stopPropagation()
    const saved = favorites.includes(item.id)
    favorites = saved ? favorites.filter(id => id !== item.id) : [item.id, ...favorites]
    store.set('favoritos', favorites)
    for (const other of document.querySelectorAll('.fav[data-id="' + item.id + '"]')) paintFavorite(other)
    updateFavoriteCount()
    if (category === 'Favoritos' && !results.hidden && !search.value.trim()) filter()
  }
  return button
}
function paintFavorite(button) {
  const saved = favorites.includes(button.dataset.id)
  const item = perfumes.find(p => p.id === button.dataset.id)
  button.setAttribute('aria-pressed', saved)
  button.setAttribute('aria-label', (saved ? 'Remover dos favoritos: ' : 'Salvar nos favoritos: ') + displayName(item))
}
function updateFavoriteCount() {
  const count = favorites.filter(id => perfumes.some(p => p.id === id)).length
  const link = select('#favs')
  link.querySelector('span').textContent = count || ''
  link.setAttribute('aria-label', 'Favoritos' + (count ? ', ' + count + (count === 1 ? ' perfume' : ' perfumes') : ''))
}

function element(tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

// Nomes como vêm da loja ("Ch - Good Girl Edp", "Perfume Explorer ... Masculino") viram nomes de vitrine.
// Só reformata: tira a sigla da marca (que aparece numa linha própria), "Perfume", o gênero repetido
// e escreve a concentração por extenso. Nada é inventado.
const brandNames = { 'Paco Rabanne': 'Rabanne', 'Antônio Banderas': 'Banderas', 'Jean Paul Gaulttier': 'Jean Paul Gaultier' }
const concentrations = { edp: 'Eau de Parfum', edt: 'Eau de Toilette', edc: 'Eau de Cologne' }
function brandOf(item) {
  const brand = details[item.id]?.brand || ''
  return brandNames[brand] || brand
}
function displayName(item) {
  let name = item.name
    .replace(/^[A-Za-z&]{1,5} - /, '')
    .replace(/^Perfume\s+/i, '')
    .replace(/\s+(Feminino|Masculino|Unissex)\b/gi, '')
    .replace(/\b(Edp|Edt|Edc)\b/gi, word => concentrations[word.toLowerCase()])
    .replace(/\s{2,}/g, ' ')
    .trim()
  // A marca já aparece acima do nome. Ela sai do nome, a não ser quando faz parte dele
  // ("Jimmy Choo Man", "Moncler Pour Femme", "Carolina Herrera Eau de Toilette").
  const brand = brandOf(item)
  if (brand && normalize(name).startsWith(normalize(brand) + ' ')) {
    const rest = name.slice(brand.length).trim()
    if (!/^(eau de|parfum|extrait|elixir|man|men|for|pour|woman|women|femme|homme|him|her|intense)\b/i.test(rest)) name = rest
  }
  return name
}
// Kits, refis e complementares (loção, body mist...) ficam depois dos perfumes avulsos.
const extrasPattern = /\+|\bkit\b|refil|body mist|hair mist|lo[cç][aã]o|desodorante|shower gel|gel de banho|sabonete|creme|after shave|body lotion/i
function isExtra(item) {
  return extrasPattern.test(item.name)
}
function parseMoney(text) {
  return Number(String(text).replace(/[^\d,]/g, '').replace(',', '.')) || 0
}

function productView(item) {
  const content = document.createDocumentFragment()
  const frame = element('span', item.missing ? 'Foto indisponível' : '')
  frame.className = item.missing ? 'photo empty' : 'photo'
  if (!item.missing) {
    const image = element('img', '')
    image.src = 'perfumes/' + item.id + '.webp'
    image.alt = ''
    image.loading = 'lazy'
    image.decoding = 'async'
    frame.append(image)
  }
  const offer = offerFor(item)
  if (offer.off) {
    const badge = element('span', '−' + offer.off + '%')
    badge.className = 'off'
    badge.setAttribute('aria-label', offer.off + '% de desconto')
    frame.append(badge)
  }
  content.append(frame, element('small', brandOf(item) || item.types.join(' · ')), element('h3', displayName(item)))
  const price = element('p', '')
  price.className = 'price'
  if (offer.old) price.append(element('del', offer.old))
  price.append(element('strong', offer.label))
  content.append(price)
  if (!inStock(item)) content.append(element('em', 'Indisponível no momento'))
  return content
}

// Sem variantes identificadas, o produto usa os dados originais e conta como disponível.
function inStock(item) {
  const variants = details[item.id]?.variants || []
  return !variants.length || variants.some(v => v.available)
}

// Menor preço entre os volumes disponíveis; nunca anuncia uma opção esgotada.
function offerFor(item) {
  const variants = details[item.id]?.variants || []
  const available = variants.filter(v => v.available)
  if (!available.length) {
    const old = variants.length ? '' : item.old
    return { label: (item.from ? 'A partir de ' : '') + item.price, old, value: parseMoney(item.price),
      off: old ? percentOff(parseMoney(old), parseMoney(item.price)) : 0 }
  }
  const best = available.reduce((a, b) => b.price < a.price ? b : a)
  const from = available.length > 1
  return {
    label: (from ? 'A partir de ' : '') + money.format(best.price),
    old: best.old > best.price ? money.format(best.old) : '',
    value: best.price,
    off: percentOff(best.old, best.price)
  }
}

// Desconto real entre o preço anterior e o atual; abaixo de 5% não vale selo.
function percentOff(old, price) {
  if (!(old > price)) return 0
  const off = Math.round((1 - price / old) * 100)
  return off >= 5 ? off : 0
}

const showcase = select('#showcase')
const results = select('#results')
const collections = [
  { type:'Feminino', brand:'Carolina Herrera', name:'Good Girl Blush', edition:'Eau de Parfum',
    ids:['13819','15765','13815','15387','15601'] },
  { type:'Masculino', brand:'Rabanne', name:'1 Million Elixir', edition:'Parfum Intense',
    ids:['14471','15259','15616','14673','15561'] },
  // CK One (14036) esgotado em todos os volumes na última importação: destaque passa ao CK Be.
  { type:'Unissex', brand:'Calvin Klein', name:'CK Be', edition:'Eau de Toilette',
    ids:['14837','14661','15193','14797','15332'] }
]

function cardFor(item) {
  const tile = element('div', '')
  tile.className = 'tile'
  const card = element('a', '')
  card.className = 'card'
  card.href = '#perfume/' + item.id
  card.append(productView(item))
  tile.append(card, favoriteButton(item))
  return tile
}

// Relevância: perfume avulso disponível com foto → kits e complementares → esgotados → sem foto.
// A ordem da loja oficial é mantida dentro de cada grupo (sort estável).
function rank(item) {
  if (item.missing) return 3
  if (!inStock(item)) return 2
  return isExtra(item) ? 1 : 0
}
for (const item of perfumes) if (item.missing && typeof gallery !== 'undefined' && gallery[item.id]) item.missing = false
perfumes.sort((a, b) => rank(a) - rank(b))

const sorting = element('select', '')
sorting.id = 'sort'
sorting.setAttribute('aria-label', 'Ordenar produtos')
for (const [value, label] of [['relevance', 'Mais relevantes'], ['low', 'Menor preço'], ['high', 'Maior preço'], ['name', 'Nome (A–Z)']]) {
  const option = element('option', label)
  option.value = value
  sorting.append(option)
}
function sortMatches() {
  const mode = sorting.value
  if (mode === 'relevance') return
  const available = item => rank(item) < 2 ? 0 : 1
  const compare = {
    low: (a, b) => offerFor(a).value - offerFor(b).value,
    high: (a, b) => offerFor(b).value - offerFor(a).value,
    name: (a, b) => displayName(a).localeCompare(displayName(b), 'pt-BR')
  }[mode]
  matches.sort((a, b) => available(a) - available(b) || compare(a, b))
}
function showMore() {
  const batch = matches.slice(shown, shown + 24)
  grid.append(...batch.map(cardFor))
  shown += batch.length
  more.hidden = shown >= matches.length
}

// Faixas de preço pelo menor preço disponível do produto.
const priceRanges = [
  ['', 'Qualquer preço', () => true],
  ['ate300', 'Até R$ 300', v => v <= 300],
  ['300a600', 'R$ 300 a R$ 600', v => v > 300 && v <= 600],
  ['600a1000', 'R$ 600 a R$ 1.000', v => v > 600 && v <= 1000],
  ['mais1000', 'Acima de R$ 1.000', v => v > 1000]
]
let brandFilter = ''
let priceFilter = ''
function inCategory(item) {
  if (category === 'Favoritos') return favorites.includes(item.id)
  return category === 'Todos' || item.types.includes(category.toLowerCase())
}
function listHash() {
  return category === 'Favoritos' ? '#favoritos' : brandFilter && category === 'Todos' ? '#marca/' + brandFilter : ''
}
function filter() {
  const terms = normalize(search.value.trim()).split(/\s+/)
  const fitsPrice = priceRanges.find(([value]) => value === priceFilter)[2]
  matches = perfumes.filter(item => {
    if (!inCategory(item)) return false
    if (brandFilter && brandKey(brandOf(item)) !== brandFilter) return false
    if (priceFilter && !fitsPrice(offerFor(item).value)) return false
    const text = normalize(brandOf(item) + ' ' + (details[item.id]?.brand || '') + ' ' + item.name + ' ' +
      displayName(item) + ' ' + item.types.join(' ') + ' ' + item.url.replaceAll('-', ' '))
    return terms.every(term => text.includes(term))
  })
  if (category === 'Favoritos' && sorting.value === 'relevance') matches.sort((a, b) => favorites.indexOf(a.id) - favorites.indexOf(b.id))
  else sortMatches()
  for (const button of document.querySelectorAll('#filters .types button')) {
    button.setAttribute('aria-pressed', button.textContent === category)
  }
  fillBrandOptions()
  priceSelect.value = priceFilter
  clearButton.hidden = !brandFilter && !priceFilter
  // O endereço acompanha a página: marca e favoritos podem ser abertos por link.
  if (detail.hidden && location.hash !== listHash()) history.replaceState(null, '', listHash() || location.pathname + location.search)
  const brandName = brandFilter && brandList.find(name => brandKey(name) === brandFilter)
  select('#results h2').textContent = search.value.trim() ? 'Resultados da busca' : brandName && category === 'Todos' ? brandName : category
  const empty = category === 'Favoritos' && !favorites.length
    ? 'Você ainda não salvou nenhum perfume. Toque no coração de um perfume para guardá-lo aqui.'
    : 'Nenhum resultado. Tente outro nome, marca ou faixa de preço.'
  select('[role=status]').textContent = matches.length ? matches.length + (matches.length === 1 ? ' produto' : ' produtos') : empty
  grid.replaceChildren()
  shown = 0
  showMore()
}

function browse(type) {
  closeProduct()
  category = type
  showcase.hidden = true
  results.hidden = false
  filter()
  window.scrollTo(0, 0)
  if (document.activeElement !== search) select('#results h2').focus({preventScroll:true})
}

function returnTo(id) {
  closeProduct()
  search.value = ''
  results.hidden = true
  showcase.hidden = false
  brandFilter = ''
  priceFilter = ''
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  renderViewed()
  const section = document.getElementById(id)
  if (section) section.scrollIntoView()
  else window.scrollTo(0, 0)
}

const brandList = [...new Set(perfumes.map(brandOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
const typeButtons = element('div', '')
typeButtons.className = 'types'
for (const type of ['Todos', 'Feminino', 'Masculino', 'Unissex']) {
  const button = element('button', type)
  button.onclick = () => browse(type)
  typeButtons.append(button)
}
const brandSelect = element('select', '')
brandSelect.setAttribute('aria-label', 'Filtrar por marca')
const priceSelect = element('select', '')
priceSelect.setAttribute('aria-label', 'Filtrar por preço')
for (const [value, label] of priceRanges) {
  const option = element('option', label)
  option.value = value
  priceSelect.append(option)
}
const clearButton = element('button', 'Limpar filtros')
clearButton.className = 'clear'
const selects = element('div', '')
selects.className = 'selects'
selects.append(brandSelect, priceSelect, sorting, clearButton)
select('#filters').append(typeButtons, selects)
// Só oferece marcas que têm produtos na categoria e faixa escolhidas, com a contagem.
function fillBrandOptions() {
  const fitsPrice = priceRanges.find(([value]) => value === priceFilter)[2]
  const counts = new Map()
  for (const item of perfumes) {
    if (!inCategory(item) || (priceFilter && !fitsPrice(offerFor(item).value))) continue
    const brand = brandOf(item)
    if (brand) counts.set(brand, (counts.get(brand) || 0) + 1)
  }
  const all = element('option', 'Todas as marcas')
  all.value = ''
  const options = brandList.filter(name => counts.has(name) || brandKey(name) === brandFilter).map(name => {
    const option = element('option', name + ' (' + (counts.get(name) || 0) + ')')
    option.value = brandKey(name)
    return option
  })
  brandSelect.replaceChildren(all, ...options)
  brandSelect.value = brandFilter
}
sorting.onchange = filter
brandSelect.onchange = () => { brandFilter = brandSelect.value; filter() }
priceSelect.onchange = () => { priceFilter = priceSelect.value; filter() }
clearButton.onclick = () => { brandFilter = ''; priceFilter = ''; filter() }

function openBrand(key) {
  brandFilter = key
  priceFilter = ''
  search.value = ''
  browse('Todos')
}

function collection({ type, brand, name, edition, ids }) {
  const section = element('section', '')
  section.id = type.toLowerCase()
  const [hero, ...picked] = ids.map(id => perfumes.find(p => p.id === id))
  // Mantém a curadoria, mas a vitrine só mostra perfumes avulsos disponíveis:
  // esgotados, kits e complementares dão lugar ao próximo perfume da mesma categoria.
  const fits = item => item && !item.missing && inStock(item) && !isExtra(item)
  const others = picked.filter(fits)
  for (const item of perfumes) {
    if (others.length >= 4) break
    if (item !== hero && !others.includes(item) && item.types.includes(type.toLowerCase()) && fits(item)) others.push(item)
  }
  const offer = offerFor(hero)
  section.innerHTML = `
    <div class="heading"><h2>${type}</h2><button>Ver tudo <span aria-hidden="true">→</span></button></div>
    <div class="feature">
      <div class="scene"><img src="perfumes/${hero.id}.webp" alt="${brand} ${name}" decoding="async"></div>
      <div class="copy">
        <span>${brand}</span><h3>${name}</h3><p>${edition}</p>
        <strong>${offer.old ? `<del>${offer.old}</del>` : ''}${offer.label}</strong>
        <a href="#perfume/${hero.id}">Ver perfume →</a>
      </div>
    </div>
    <div class="grid"></div>`
  section.querySelector('button').onclick = () => browse(type)
  section.querySelector('.grid').append(...others.map(cardFor))
  return section
}

const strip = element('section', '')
strip.id = 'marcas'
strip.innerHTML = '<div class="heading"><h2>Marcas</h2><button id="pause">Pausar Ⅱ</button></div><div class="rail"></div>'
const rail = strip.querySelector('.rail')
const pause = strip.querySelector('button')
let paused = reduced.matches
let hovering = false
function setPause(value) {
  paused = value
  pause.textContent = paused ? 'Reproduzir ▷' : 'Pausar Ⅱ'
}
setPause(paused)
pause.onclick = () => setPause(!paused)
reduced.addEventListener('change', () => setPause(reduced.matches))
rail.onmouseenter = () => hovering = true
rail.onmouseleave = () => hovering = false
rail.onpointerdown = () => setPause(true)
rail.onfocusin = () => setPause(true)
for (let copy = 0; copy < 2; copy++) {
  for (const brand of brands.filter(b => brandList.some(name => brandKey(name) === brandKey(b.name)))) {
    const link = element('a', brand.name)
    link.href = '#marca/' + brandKey(brand.name)
    if (copy) {
      link.tabIndex = -1
      link.setAttribute('aria-hidden','true')
    }
    rail.append(link)
  }
}
let previous = 0
let remainder = 0
function slide(now) {
  if (!paused && !hovering && rail.clientWidth) {
    const distance = Math.min(now - previous, 60) * .045 + remainder
    const next = (rail.scrollLeft + distance) % (rail.scrollWidth / 2)
    rail.scrollLeft = next
    remainder = next - rail.scrollLeft
  }
  previous = now
  requestAnimationFrame(slide)
}
const money = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})
const [women, men, shared] = collections.map(collection)
const recent = element('section', '')
recent.id = 'vistos'
recent.innerHTML = '<div class="heading"><h2>Vistos recentemente</h2></div><div class="grid"></div>'
function renderViewed() {
  const items = viewed.map(id => perfumes.find(p => p.id === id)).filter(Boolean).slice(0, 4)
  recent.hidden = !items.length
  recent.querySelector('.grid').replaceChildren(...items.map(cardFor))
}
showcase.append(women, strip, men, shared, recent)
renderViewed()
updateFavoriteCount()
requestAnimationFrame(slide)
for (const link of document.querySelectorAll('nav a, footer a[data-go]')) {
  link.onclick = event => {
    event.preventDefault()
    returnTo(link.hash.slice(1))
  }
}
select('#home').onclick = () => returnTo()
select('#back').onclick = () => returnTo(brandFilter && category === 'Todos' ? 'marcas' : category.toLowerCase())
more.onclick = showMore
search.oninput = () => search.value.trim() ? browse('Todos') : returnTo()


let previousSection = showcase
let previousScroll = 0

// Barra de compra do celular: aparece quando o botão principal sai da tela.
let dockWatcher = null
function watchDock() {
  dockWatcher?.disconnect()
  const dock = select('.dock')
  dockWatcher = new IntersectionObserver(([entry]) => {
    dock.classList.toggle('show', !entry.isIntersecting && entry.boundingClientRect.top < 0)
  })
  dockWatcher.observe(select('.info .buy'))
}

function closeProduct() {
  if (detail.hidden) return
  dockWatcher?.disconnect()
  detail.hidden = true
  previousSection.hidden = false
  document.title = 'Soff Perfumes — Catálogo'
  const hash = previousSection === results ? listHash() : ''
  if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search)
  window.scrollTo(0, previousScroll)
}

// Compra pelo WhatsApp da Soff, com a mensagem já escrita: perfume, volume, preço e link da página.
const WHATSAPP = '5571999583586'
function setBuy(item, size, price, available) {
  const perfume = [brandOf(item), displayName(item)].filter(Boolean).join(' ') + (size ? ' (' + size + ')' : '')
  const value = price.replace(/^A partir/, 'a partir')
  const message = available
    ? `Olá! Quero comprar: ${perfume} — ${value}. Vi no site: ${location.href}`
    : `Olá! Quero saber quando este produto volta a ficar disponível: ${perfume}. Vi no site: ${location.href}`
  const href = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(message)
  for (const button of document.querySelectorAll('#detail .buy')) {
    button.href = href
    button.target = '_blank'
    button.rel = 'noopener'
  }
  select('.info .buy').textContent = available ? 'Comprar pelo WhatsApp' : 'Consultar disponibilidade'
  select('.dock a').textContent = available ? 'Comprar' : 'Consultar'
}

function renderPrice(item, variants) {
  const options = select('#sizes')
  const priceBox = select('#price')
  function choose(variant) {
    for (const button of options.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', button.value === variant.size)
    }
    priceBox.replaceChildren()
    const off = percentOff(variant.old, variant.price)
    if (variant.old > variant.price) priceBox.append(element('del', money.format(variant.old)))
    const current = element('strong', money.format(variant.price))
    if (off) current.append(element('span', '−' + off + '%'))
    priceBox.append(current)
    if (!variant.available) priceBox.append(element('p', 'Indisponível neste volume'))
    else if (item.id === '15765') priceBox.append(element('p', '10x de ' + money.format(variant.price / 10) + ' sem juros'))
    const size = variant.size.replace(/(\d)ml/i, '$1 ml')
    setBuy(item, size, money.format(variant.price), variant.available)
    select('.dock span').textContent = size
    select('.dock strong').textContent = money.format(variant.price)
  }
  if (!variants.length) {
    options.hidden = true
    const offer = offerFor(item)
    if (offer.old) priceBox.append(element('del', offer.old))
    const current = element('strong', offer.label)
    if (offer.off) current.append(element('span', '−' + offer.off + '%'))
    priceBox.append(current)
    setBuy(item, '', offer.label, inStock(item))
    select('.dock span').textContent = brandOf(item)
    select('.dock strong').textContent = offer.label
    return
  }
  const byVolume = [...variants].sort((a,b) => parseInt(a.size,10) - parseInt(b.size,10))
  for (const variant of byVolume) {
    const button = element('button', variant.size.replace(/(\d)ml/i, '$1 ml'))
    button.value = variant.size
    if (!variant.available) {
      button.classList.add('unavailable')
      button.setAttribute('aria-label', button.textContent + ' indisponível')
    }
    button.onclick = () => choose(variant)
    options.append(button)
  }
  choose(variants.find(v => v.available) || variants[0])
}

// Galeria do produto: fotos da loja oficial (perfumes/galeria), deslizáveis, com miniaturas,
// lupa no desktop e tela cheia ao tocar.
function photosOf(item) {
  if (item.id === '15765') return ['perfumes/elixir-2.webp']
  const count = typeof gallery !== 'undefined' ? gallery[item.id] || 0 : 0
  if (count) return Array.from({ length: count }, (_, i) => 'perfumes/galeria/' + item.id + '-' + (i + 1) + '.webp')
  return item.missing ? [] : ['perfumes/' + item.id + '.webp']
}
const finePointer = matchMedia('(hover: hover) and (pointer: fine)')
function renderGallery(item, title) {
  const box = select('.gallery')
  const photos = photosOf(item)
  const frame = productView(item).firstChild
  if (!photos.length) return box.append(frame)
  frame.querySelector('img')?.remove()
  frame.classList.add('stage')
  const track = element('div', '')
  track.className = 'track'
  photos.forEach((src, index) => {
    const slide = element('button', '')
    slide.className = 'slide'
    slide.setAttribute('aria-label', 'Ampliar foto ' + (index + 1) + ' de ' + photos.length)
    const image = element('img', '')
    image.src = src
    image.alt = index ? '' : title
    image.decoding = 'async'
    if (index) image.loading = 'lazy'
    else image.fetchPriority = 'high'
    slide.append(image)
    slide.onclick = () => openZoom(photos, index, title)
    if (finePointer.matches) {
      slide.onpointermove = event => {
        const r = slide.getBoundingClientRect()
        image.style.transformOrigin = ((event.clientX - r.left) / r.width * 100) + '% ' + ((event.clientY - r.top) / r.height * 100) + '%'
        slide.classList.add('magnify')
      }
      slide.onpointerleave = () => slide.classList.remove('magnify')
    }
    track.append(slide)
  })
  frame.prepend(track)
  box.append(frame)
  if (photos.length < 2) return
  const thumbs = element('div', '')
  thumbs.className = 'thumbs'
  thumbs.setAttribute('aria-label', 'Fotos do produto')
  photos.forEach((src, index) => {
    const thumb = element('button', '')
    thumb.setAttribute('aria-label', 'Ver foto ' + (index + 1))
    const image = element('img', '')
    image.src = src
    image.alt = ''
    image.loading = 'lazy'
    thumb.append(image)
    thumb.onclick = () => track.scrollTo({ left: index * track.clientWidth, behavior: reduced.matches ? 'auto' : 'smooth' })
    thumbs.append(thumb)
  })
  const dots = element('div', '')
  dots.className = 'dots'
  dots.setAttribute('aria-hidden', 'true')
  dots.append(...photos.map(() => element('i', '')))
  frame.append(dots)
  const mark = () => {
    const current = Math.round(track.scrollLeft / track.clientWidth)
    thumbs.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-current', i === current))
    dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === current))
  }
  track.onscroll = mark
  mark()
  box.append(thumbs)
}
const zoom = element('dialog', '')
zoom.className = 'zoom'
zoom.innerHTML = '<div class="track"></div><button class="close" aria-label="Fechar">✕</button><button class="prev" aria-label="Foto anterior">←</button><button class="next" aria-label="Próxima foto">→</button>'
document.body.append(zoom)
const zoomTrack = zoom.querySelector('.track')
const zoomStep = direction => zoomTrack.scrollBy({ left: direction * zoomTrack.clientWidth, behavior: reduced.matches ? 'auto' : 'smooth' })
zoom.querySelector('.close').onclick = () => zoom.close()
zoom.querySelector('.prev').onclick = () => zoomStep(-1)
zoom.querySelector('.next').onclick = () => zoomStep(1)
zoom.onclick = event => { if (event.target === zoom || event.target.classList.contains('frame')) zoom.close() }
zoom.onkeydown = event => {
  if (event.key === 'ArrowRight') zoomStep(1)
  if (event.key === 'ArrowLeft') zoomStep(-1)
}
function openZoom(photos, index, title) {
  zoomTrack.replaceChildren(...photos.map((src, i) => {
    const frame = element('div', '')
    frame.className = 'frame'
    const image = element('img', '')
    image.src = src
    image.alt = title + (photos.length > 1 ? ' — foto ' + (i + 1) + ' de ' + photos.length : '')
    frame.append(image)
    return frame
  }))
  zoom.classList.toggle('single', photos.length < 2)
  zoom.showModal()
  zoomTrack.scrollLeft = index * zoomTrack.clientWidth
}

function routeProduct() {
  const brandRoute = location.hash.match(/^#marca\/(.+)$/)
  if (brandRoute && brandList.some(name => brandKey(name) === brandRoute[1])) {
    if (!intro.hidden) openCatalog()
    return openBrand(brandRoute[1])
  }
  if (location.hash === '#favoritos') {
    if (!intro.hidden) openCatalog()
    brandFilter = ''
    priceFilter = ''
    search.value = ''
    return browse('Favoritos')
  }
  const item = perfumes.find(p => location.hash === '#perfume/' + p.id)
  if (!item) return closeProduct()
  if (!intro.hidden) openCatalog()
  viewed = [item.id, ...viewed.filter(id => id !== item.id)].slice(0, 12)
  store.set('vistos', viewed)
  if (detail.hidden) {
    previousSection = results.hidden ? showcase : results
    previousScroll = window.scrollY
    previousSection.hidden = true
  }
  detail.hidden = false
  const data = details[item.id] || {variants:[]}
  const name = displayName(item)
  const brand = brandOf(item)
  document.title = (brand ? brand + ' ' : '') + name + ' — Soff Perfumes'
  detail.innerHTML = `
    <button id="leave">← Voltar ao catálogo</button>
    <div class="product">
      <div class="gallery"></div>
      <div class="info">
        <small></small>
        <div class="title"><h2 tabindex="-1"></h2></div>
        <div id="price" aria-live="polite"></div>
        <fieldset id="sizes"><legend>Volume</legend></fieldset>
        <a class="buy">Comprar pelo WhatsApp</a>
        <p>Você fala direto com a Soff pelo WhatsApp para confirmar volume, preço e disponibilidade e finalizar a compra.</p>
      </div>
    </div>
    <h2>Você também pode gostar</h2>
    <div class="grid"></div>
    <div class="dock" aria-hidden="true"><div><span></span><strong></strong></div><a class="buy" tabindex="-1">Comprar</a></div>`
  select('#leave').onclick = closeProduct
  renderGallery(item, (brand ? brand + ' ' : '') + name)
  const label = select('.info small')
  if (brand) {
    const link = element('a', brand)
    link.href = '#marca/' + brandKey(brand)
    label.append(link, item.types.length ? ' · ' : '')
  }
  label.append(item.types.join(' · '))
  select('.info h2').textContent = name
  select('.info .title').append(favoriteButton(item))
  renderPrice(item, data.variants)
  watchDock()
  const related = perfumes.filter(p => p.id !== item.id && !p.missing && inStock(p) &&
    p.types.some(type => item.types.includes(type)))
  const sameBrand = p => Boolean(data.brand && details[p.id]?.brand === data.brand)
  // Mesma marca primeiro; dentro disso, perfumes avulsos antes de kits e complementares.
  related.sort((a,b) => Number(sameBrand(b)) - Number(sameBrand(a)) || Number(isExtra(a)) - Number(isExtra(b)))
  select('#detail .grid').append(...related.slice(0,4).map(cardFor))
  window.scrollTo(0,0)
  select('.info h2').focus({preventScroll:true})
}
window.addEventListener('hashchange', routeProduct)
routeProduct()
