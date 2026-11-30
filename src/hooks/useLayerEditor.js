import { useCallback, useState } from 'react'
import { applyLayoutToLayers, applyPaletteToLayers } from '../data/defaultLayers'
import { getContentRole } from '../data/contentRoles'
import {
  arrangeLayer,
  createImageLayer,
  createShapeLayer,
  createTextLayer,
  duplicateLayer,
  findLayer,
  moveLayer,
  patchLayer,
  reorderLayer,
} from '../utils/layerUtils'

export default function useLayerEditor({
  design,
  updateDesign,
  beginGesture,
  commitGesture,
  cancelGesture,
}) {
  const [selectedId, setSelectedId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const layers = design.layers || []
  const selectedLayer = findLayer(layers, selectedId)

  const addLayer = useCallback(
    (layer) => {
      updateDesign((current) => ({
        layers: [...(current.layers || []), layer],
      }))
      setSelectedId(layer.id)
      return layer
    },
    [updateDesign],
  )

  const addAssetLayer = useCallback(
    (asset, position) => {
      let placement = position
      if (!placement) {
        const imageCount = (design.layers || []).filter((layer) => layer.type === 'image').length
        const offset = (imageCount % 5) * 28 - 56
        placement = { x: 360 + offset, y: 780 + offset }
      }
      return addLayer(createImageLayer(asset, placement))
    },
    [addLayer, design.layers],
  )

  const addShapeLayer = useCallback(
    (shape, position) => addLayer(createShapeLayer(shape, position)),
    [addLayer],
  )

  const addTextLayer = useCallback(
    (position) => addLayer(createTextLayer(position)),
    [addLayer],
  )

  const updateLayer = useCallback(
    (id, patch, options) =>
      updateDesign(
        (current) => ({ layers: patchLayer(current.layers || [], id, patch) }),
        options,
      ),
    [updateDesign],
  )

  const updateSelectedLayer = useCallback(
    (patch, options) => {
      if (!selectedId) return
      updateLayer(selectedId, patch, options)
    },
    [selectedId, updateLayer],
  )

  const deleteLayer = useCallback(
    (id) => {
      const layer = findLayer(design.layers || [], id)
      if (!layer || layer.locked) return
      updateDesign((current) => ({
        layers: (current.layers || []).filter((item) => item.id !== id),
      }))
      if (selectedId === id) setSelectedId(null)
      if (editingId === id) setEditingId(null)
    },
    [design.layers, editingId, selectedId, updateDesign],
  )

  const duplicate = useCallback(
    (id) => {
      const layer = findLayer(design.layers || [], id)
      if (!layer || layer.locked) return null
      const copy = duplicateLayer(layer)
      addLayer(copy)
      return copy
    },
    [addLayer, design.layers],
  )

  const arrange = useCallback(
    (id, action) => {
      if (!id) return
      updateDesign((current) => ({
        layers: arrangeLayer(current.layers || [], id, action),
      }))
    },
    [updateDesign],
  )

  const reorder = useCallback(
    (sourceId, targetId) => {
      updateDesign((current) => ({
        layers: reorderLayer(current.layers || [], sourceId, targetId),
      }))
    },
    [updateDesign],
  )

  const moveLayerBy = useCallback(
    (id, dx, dy) => {
      const layer = findLayer(design.layers || [], id)
      if (!layer || layer.locked) return
      updateDesign((current) => ({
        layers: moveLayer(current.layers || [], id, dx, dy),
      }))
    },
    [design.layers, updateDesign],
  )

  const changePalette = useCallback(
    (palette) =>
      updateDesign((current) => ({
        palette,
        layers: applyPaletteToLayers(current.layers || [], palette),
      })),
    [updateDesign],
  )

  const changeLayout = useCallback(
    (layout) =>
      updateDesign((current) => {
        const alignment = layout === 'centered' ? 'center' : current.alignment
        return {
          layout,
          alignment,
          layers: applyLayoutToLayers(current.layers || [], layout, current.palette),
        }
      }),
    [updateDesign],
  )

  const applyTemplate = useCallback(
    ({ palette, layout, alignment }) =>
      updateDesign((current) => {
        const nextAlignment =
          alignment || (layout === 'centered' ? 'center' : current.alignment)
        let nextLayers = applyPaletteToLayers(current.layers || [], palette)
        if (layout) nextLayers = applyLayoutToLayers(nextLayers, layout, palette)
        return {
          ...(palette ? { palette } : {}),
          ...(layout ? { layout } : {}),
          alignment: nextAlignment,
          layers: nextLayers,
        }
      }),
    [updateDesign],
  )

  const updateAiText = useCallback(
    ({ topic, category, title, description }) =>
      updateDesign((current) => {
        const values = { topic, category, title, description }
        return {
          ...(topic ? { topic } : {}),
          layers: (current.layers || []).map((layer) => {
            if (layer.type !== 'text') return layer
            const role = getContentRole(layer)
            const value = role && role !== 'static' ? values[role] : null
            return value ? { ...layer, text: value } : layer
          }),
        }
      }),
    [updateDesign],
  )

  const beginTextEdit = useCallback(
    (id) => {
      const layer = findLayer(design.layers || [], id)
      if (!layer || layer.locked) return
      setSelectedId(id)
      beginGesture(design)
      setEditingId(id)
    },
    [beginGesture, design],
  )

  const updateText = useCallback(
    (id, text) => updateLayer(id, { text }, { transient: true }),
    [updateLayer],
  )

  const finishTextEdit = useCallback(
    (deselect = false) => {
      setEditingId(null)
      commitGesture()
      if (deselect) setSelectedId(null)
    },
    [commitGesture],
  )

  const cancelTextEdit = useCallback(() => {
    if (!editingId) return null
    setEditingId(null)
    return cancelGesture()
  }, [cancelGesture, editingId])

  return {
    layers,
    selectedId,
    selectedLayer,
    setSelectedId,
    editingId,
    addAssetLayer,
    addShapeLayer,
    addTextLayer,
    updateLayer,
    updateSelectedLayer,
    deleteLayer,
    duplicate,
    arrange,
    reorder,
    moveLayerBy,
    changePalette,
    changeLayout,
    applyTemplate,
    updateAiText,
    beginTextEdit,
    updateText,
    finishTextEdit,
    cancelTextEdit,
  }
}
