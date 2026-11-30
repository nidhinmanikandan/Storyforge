import { useCallback, useEffect, useRef } from 'react'
import { clientToDocument, pointerAngle, rotatePoint } from '../utils/canvasCoordinates'

const MIN_SIZE = 20

function capturePointer(event) {
  try {
    event.currentTarget?.setPointerCapture?.(event.pointerId)
    return event.currentTarget
  } catch {
    return null
  }
}

function releasePointer(element, pointerId) {
  try {
    element?.releasePointerCapture?.(pointerId)
  } catch {
    // Pointer capture may already be released by the browser.
  }
}

export default function useCanvasInteraction({
  design,
  selectedId,
  selectedLayer,
  beginGesture,
  commitGesture,
  setSelectedId,
  beginTextEdit,
  updateLayer,
  updateText,
  finishTextEdit,
  canvasRef,
}) {
  const gestureRef = useRef(null)
  const listenersRef = useRef({ move: null, up: null, cancel: null })

  const getPoint = useCallback(
    (event) => clientToDocument(event.clientX, event.clientY, canvasRef.current),
    [canvasRef],
  )

  const handlePointerMove = useCallback(
    (event) => {
      const gesture = gestureRef.current
      if (!gesture || event.pointerId !== gesture.pointerId) return
      event.preventDefault()

      const point = getPoint(event)
      const layer = gesture.startLayer

      if (gesture.mode === 'move') {
        const dx = point.x - gesture.startPoint.x
        const dy = point.y - gesture.startPoint.y
        updateLayer(
          gesture.id,
          {
            x: Math.round(layer.x + dx),
            y: Math.round(layer.y + dy),
          },
          { transient: true },
        )
        return
      }

      if (gesture.mode === 'rotate') {
        let angle = pointerAngle(gesture.center, point) - gesture.angleOffset
        if (event.shiftKey) angle = Math.round(angle / 15) * 15
        angle = ((Math.round(angle) % 360) + 360) % 360
        updateLayer(gesture.id, { rotation: angle }, { transient: true })
        return
      }

      if (gesture.mode === 'resize') {
        const localStart = rotatePoint(gesture.startPoint, gesture.center, -layer.rotation)
        const localPoint = rotatePoint(point, gesture.center, -layer.rotation)
        const dx = localPoint.x - localStart.x
        const dy = localPoint.y - localStart.y
        const handle = gesture.handle || ''
        const horizontal = handle.includes('w') ? -1 : handle.includes('e') ? 1 : 0
        const vertical = handle.includes('n') ? -1 : handle.includes('s') ? 1 : 0

        let width = horizontal ? layer.width + horizontal * dx : layer.width
        let height = vertical ? layer.height + vertical * dy : layer.height

        if (horizontal && vertical && layer.aspectLocked) {
          const ratio = Math.max(width / layer.width, height / layer.height)
          width = layer.width * ratio
          height = layer.height * ratio
        }

        width = Math.max(MIN_SIZE, width)
        height = Math.max(MIN_SIZE, height)

        const localShift = {
          x: (horizontal * (width - layer.width)) / 2,
          y: (vertical * (height - layer.height)) / 2,
        }
        const shiftedCenter = rotatePoint(
          {
            x: gesture.center.x + localShift.x,
            y: gesture.center.y + localShift.y,
          },
          gesture.center,
          layer.rotation,
        )

        updateLayer(
          gesture.id,
          {
            x: Math.round(shiftedCenter.x - width / 2),
            y: Math.round(shiftedCenter.y - height / 2),
            width: Math.round(width),
            height: Math.round(height),
          },
          { transient: true },
        )
      }
    },
    [getPoint, updateLayer],
  )

  const handlePointerUp = useCallback(
    (event) => {
      const gesture = gestureRef.current
      if (!gesture || event.pointerId !== gesture.pointerId) return

      const listeners = listenersRef.current
      if (listeners.move) window.removeEventListener('pointermove', listeners.move)
      if (listeners.up) window.removeEventListener('pointerup', listeners.up)
      if (listeners.cancel) window.removeEventListener('pointercancel', listeners.cancel)
      listenersRef.current = { move: null, up: null, cancel: null }
      releasePointer(gesture.element, gesture.pointerId)
      gestureRef.current = null
      commitGesture()
    },
    [commitGesture],
  )

  const startGesture = useCallback(
    (event, mode, layer, handle = null) => {
      if (!layer || layer.locked) return
      event.stopPropagation()
      event.preventDefault()

      const element = capturePointer(event)
      const startPoint = getPoint(event)
      const center = {
        x: layer.x + layer.width / 2,
        y: layer.y + layer.height / 2,
      }

      beginGesture(design)
      gestureRef.current = {
        id: layer.id,
        mode,
        handle,
        pointerId: event.pointerId,
        element,
        startLayer: { ...layer },
        startPoint,
        center,
        angleOffset:
          mode === 'rotate' ? pointerAngle(center, startPoint) - (layer.rotation || 0) : 0,
      }

      listenersRef.current = {
        move: handlePointerMove,
        up: handlePointerUp,
        cancel: handlePointerUp,
      }
      window.addEventListener('pointermove', handlePointerMove)
      window.addEventListener('pointerup', handlePointerUp)
      window.addEventListener('pointercancel', handlePointerUp)
    },
    [beginGesture, design, getPoint, handlePointerMove, handlePointerUp],
  )

  const onLayerPointerDown = useCallback(
    (event, layer) => {
      if (!layer || layer.locked) return
      if (selectedId !== layer.id) setSelectedId(layer.id)
      startGesture(event, 'move', layer)
    },
    [selectedId, setSelectedId, startGesture],
  )

  const onHandlePointerDown = useCallback(
    (event, handle) => {
      if (!selectedLayer) return
      startGesture(event, handle === 'rotate' ? 'rotate' : 'resize', selectedLayer, handle)
    },
    [selectedLayer, startGesture],
  )

  const onLayerDoubleClick = useCallback(
    (event, layer) => {
      if (!layer || layer.locked || layer.type !== 'text') return
      event.stopPropagation()
      beginTextEdit(layer.id)
    },
    [beginTextEdit],
  )

  useEffect(
    () => () => {
      const gesture = gestureRef.current
      const listeners = listenersRef.current
      if (listeners.move) window.removeEventListener('pointermove', listeners.move)
      if (listeners.up) window.removeEventListener('pointerup', listeners.up)
      if (listeners.cancel) window.removeEventListener('pointercancel', listeners.cancel)
      if (gesture) releasePointer(gesture.element, gesture.pointerId)
      gestureRef.current = null
      listenersRef.current = { move: null, up: null, cancel: null }
    },
    [],
  )

  return {
    onLayerPointerDown,
    onHandlePointerDown,
    onLayerDoubleClick,
    onTextChange: updateText,
    onTextFinish: finishTextEdit,
  }
}
