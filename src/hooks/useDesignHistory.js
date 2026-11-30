import { useRef, useState } from 'react'

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export default function useDesignHistory(initialDesign) {
  const [history, setHistory] = useState({
    past: [],
    present: initialDesign,
    future: [],
  })
  const gestureBase = useRef(null)

  function updateDesign(changes, { transient = false } = {}) {
    setHistory((current) => {
      const patch = typeof changes === 'function' ? changes(current.present) : changes
      const next = { ...current.present, ...patch }

      if (equal(next, current.present)) return current

      if (transient && gestureBase.current) {
        return { ...current, present: next, future: [] }
      }

      return {
        past: [...current.past, current.present].slice(-100),
        present: next,
        future: [],
      }
    })
  }

  function beginGesture(baseDesign) {
    if (!gestureBase.current) gestureBase.current = baseDesign
  }

  function commitGesture() {
    const base = gestureBase.current
    gestureBase.current = null
    if (!base) return

    setHistory((current) => {
      if (equal(current.present, base)) return current
      return {
        past: [...current.past, base].slice(-100),
        present: current.present,
        future: [],
      }
    })
  }

  function cancelGesture() {
    const base = gestureBase.current
    gestureBase.current = null
    if (!base) return null
    setHistory((current) => ({ ...current, present: base }))
    return base
  }

  function undo() {
    gestureBase.current = null
    setHistory((current) => {
      if (!current.past.length) return current
      return {
        past: current.past.slice(0, -1),
        present: current.past.at(-1),
        future: [current.present, ...current.future],
      }
    })
  }

  function redo() {
    gestureBase.current = null
    setHistory((current) => {
      if (!current.future.length) return current
      return {
        past: [...current.past, current.present],
        present: current.future[0],
        future: current.future.slice(1),
      }
    })
  }

  return {
    design: history.present,
    updateDesign,
    beginGesture,
    commitGesture,
    cancelGesture,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  }
}
