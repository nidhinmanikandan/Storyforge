export const DOCUMENT_WIDTH = 1080
export const DOCUMENT_HEIGHT = 1920

function contentBox(element) {
  const rect = element?.getBoundingClientRect()
  if (!rect) return null
  return {
    left: rect.left + (element.clientLeft || 0),
    top: rect.top + (element.clientTop || 0),
    width: element.clientWidth || rect.width,
    height: element.clientHeight || rect.height,
  }
}

export function getCanvasScale(element) {
  const box = contentBox(element)
  if (!box || !box.width) return 1
  return box.width / DOCUMENT_WIDTH
}

export function clientToDocument(clientX, clientY, element) {
  const box = contentBox(element)
  if (!box || !box.width || !box.height) return { x: 0, y: 0 }
  return {
    x: ((clientX - box.left) / box.width) * DOCUMENT_WIDTH,
    y: ((clientY - box.top) / box.height) * DOCUMENT_HEIGHT,
  }
}

export function rotatePoint(point, center, degrees) {
  const radians = (degrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const dx = point.x - center.x
  const dy = point.y - center.y
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  }
}

export function pointerAngle(center, point) {
  return (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI
}
