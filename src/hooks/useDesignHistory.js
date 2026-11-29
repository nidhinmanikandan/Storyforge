import { useState } from 'react'

export default function useDesignHistory(initialDesign) {
  const [history, setHistory] = useState({
    past: [],
    present: initialDesign,
    future: [],
  })

  function updateDesign(changes) {
    setHistory((current) => {
      const patch =
        typeof changes === 'function' ? changes(current.present) : changes

      const next = {
        ...current.present,
        ...patch,
      }

      if (JSON.stringify(next) === JSON.stringify(current.present)) {
        return current
      }

      return {
        past: [...current.past, current.present].slice(-100),
        present: next,
        future: [],
      }
    })
  }

  function undo() {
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
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  }
}
