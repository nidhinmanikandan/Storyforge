export function createId(prefix = 'layer') {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${uuid}`
}

export function baseLayer(layer) {
  return {
    id: createId(),
    name: 'Layer',
    type: 'shape',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    ...layer,
  }
}

export function findLayer(layers, id) {
  return layers.find((layer) => layer.id === id) || null
}

export function patchLayer(layers, id, patch) {
  return layers.map((layer) => {
    if (layer.id !== id) return layer
    return typeof patch === 'function' ? patch(layer) : { ...layer, ...patch }
  })
}

export function duplicateLayer(layer, offset = 24) {
  return {
    ...layer,
    id: createId(),
    name: `${layer.name} copy`,
    x: layer.x + offset,
    y: layer.y + offset,
    visible: true,
  }
}

export function createImageLayer(asset, position) {
  const width = 360
  const height = 360
  return baseLayer({
    name: asset?.name || 'Image',
    type: 'image',
    src: asset?.src || '',
    assetId: asset?.id || null,
    x: position?.x ?? (1080 - width) / 2,
    y: position?.y ?? (1920 - height) / 2,
    width,
    height,
    aspectLocked: true,
    preserveAspectRatio: 'xMidYMid meet',
  })
}

const shapeDefaults = {
  rect: { width: 360, height: 240, fill: '#8DA77D', stroke: 'transparent', strokeWidth: 0, radius: 0 },
  circle: { width: 300, height: 300, fill: '#8DA77D', stroke: 'transparent', strokeWidth: 0 },
  triangle: { width: 320, height: 280, fill: '#8DA77D', stroke: 'transparent', strokeWidth: 0 },
  line: { width: 360, height: 24, fill: 'transparent', stroke: '#263B29', strokeWidth: 8 },
}

export function createShapeLayer(shape, position) {
  const defaults = shapeDefaults[shape] || shapeDefaults.rect
  const width = defaults.width
  const height = defaults.height
  return baseLayer({
    name: shape.charAt(0).toUpperCase() + shape.slice(1),
    type: 'shape',
    shape,
    x: position?.x ?? (1080 - width) / 2,
    y: position?.y ?? (1920 - height) / 2,
    ...defaults,
  })
}

export function createTextLayer(position) {
  return baseLayer({
    name: 'Text',
    type: 'text',
    text: 'Your text here',
    x: position?.x ?? 140,
    y: position?.y ?? 900,
    width: 800,
    height: 180,
    fontFamily: 'Inter, sans-serif',
    fontSize: 64,
    fontWeight: 600,
    color: '#263B29',
    textAlign: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    autoFit: true,
  })
}

export function arrangeLayer(layers, id, action) {
  if (!layers.some((layer) => layer.id === id)) return layers
  const next = [...layers]
  const index = next.findIndex((layer) => layer.id === id)

  if (action === 'front') {
    const [layer] = next.splice(index, 1)
    return [...next, layer]
  }
  if (action === 'back') {
    const [layer] = next.splice(index, 1)
    return [layer, ...next]
  }
  if (action === 'forward' && index < next.length - 1) {
    ;[next[index], next[index + 1]] = [next[index + 1], next[index]]
    return next
  }
  if (action === 'backward' && index > 0) {
    ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
    return next
  }
  return layers
}

export function reorderLayer(layers, sourceId, targetId) {
  if (sourceId === targetId) return layers
  const visual = [...layers].reverse()
  const from = visual.findIndex((layer) => layer.id === sourceId)
  const to = visual.findIndex((layer) => layer.id === targetId)
  if (from < 0 || to < 0) return layers
  const [moved] = visual.splice(from, 1)
  visual.splice(to, 0, moved)
  return visual.reverse()
}

export function moveLayer(layers, id, dx, dy) {
  return patchLayer(layers, id, (layer) => ({
    ...layer,
    x: Math.round(layer.x + dx),
    y: Math.round(layer.y + dy),
  }))
}

export function isTypingTarget(target) {
  if (!target) return false
  const tag = target.tagName?.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable === true
}
