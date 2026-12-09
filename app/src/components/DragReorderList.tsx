import { useEffect, useRef, useState, type ReactNode } from 'react'

interface DragHandleProps {
  onPointerDown: (e: React.PointerEvent) => void
}

interface Props<T> {
  items: T[]
  getId: (item: T) => number
  onReorder: (orderedIds: number[]) => void
  renderItem: (item: T, dragHandleProps: DragHandleProps, dragging: boolean) => ReactNode
  className?: string
  /** Delay (ms) the handle must be held before a drag actually starts - releasing or cancelling
   * before it elapses is a no-op, so a quick/accidental touch on the handle doesn't reorder anything. */
  pressDelayMs?: number
}

const DEFAULT_ROW_HEIGHT = 56
/** How close to the scroll container's top/bottom edge (in px) the pointer must be before auto-scroll kicks in. */
const AUTO_SCROLL_EDGE = 56
/** Fastest the container auto-scrolls (px/frame), reached once the pointer is right at the edge. */
const AUTO_SCROLL_MAX_SPEED = 14

/** Walks up from a dragged row to find the nearest ancestor that actually scrolls - the list
 * itself has no scroll container of its own, it just lives inside whatever page section does. */
function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null
  while (node) {
    const style = getComputedStyle(node)
    if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node
    node = node.parentElement
  }
  return null
}

/** A drag-to-reorder list, scoped to exactly the items passed in - nothing can be dragged out of
 * it, which is what keeps a phrase inside its category/Learnt/Favourites bucket. Position is
 * tracked as slots moved from the drag's start (not incrementally per-move), so fast drags can't
 * drift out of sync with the pointer. */
export function DragReorderList<T>({ items, getId, onReorder, renderItem, className, pressDelayMs = 0 }: Props<T>) {
  const [order, setOrder] = useState<number[]>(() => items.map(getId))
  const orderRef = useRef(order)
  orderRef.current = order

  useEffect(() => {
    setOrder(items.map(getId))
    // Re-sync whenever the underlying items change (sort mode, filters, edits) - only our own
    // in-progress drag should override this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items])

  useEffect(() => stopAutoScroll, [])

  const itemsById = new Map(items.map((item) => [getId(item), item]))
  const rowRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const dragState = useRef<{ id: number; startIndex: number; startY: number; rowHeight: number } | null>(null)
  const [draggingId, setDraggingId] = useState<number | null>(null)
  const [dragOffset, setDragOffset] = useState(0)
  const pendingStartRef = useRef<number | null>(null)
  const scrollContainerRef = useRef<HTMLElement | null>(null)
  // Accumulated scrollTop change since the drag started - auto-scrolling the container moves rows
  // under a stationary pointer, which has to count the same as the pointer itself moving.
  const scrollOffsetRef = useRef(0)
  const lastPointerYRef = useRef(0)
  const autoScrollFrameRef = useRef<number | null>(null)

  /** Distance from one row's top to the next, gap included - the real per-slot distance, not
   * just the row's own height (which under-measured it and made the drag over-trigger). */
  function measureSlotHeight(id: number): number {
    const rows = orderRef.current
    const index = rows.indexOf(id)
    const el = rowRefs.current.get(id)
    const neighborId = rows[index + 1] ?? rows[index - 1]
    const neighborEl = neighborId != null ? rowRefs.current.get(neighborId) : null
    if (el && neighborEl) return Math.abs(neighborEl.getBoundingClientRect().top - el.getBoundingClientRect().top)
    return el?.offsetHeight || DEFAULT_ROW_HEIGHT
  }

  function armDrag(id: number, startY: number, target: Element, pointerId: number) {
    dragState.current = {
      id,
      startIndex: orderRef.current.indexOf(id),
      startY,
      rowHeight: measureSlotHeight(id),
    }
    setDraggingId(id)
    setDragOffset(0)
    target.setPointerCapture(pointerId)
    scrollContainerRef.current = findScrollParent(rowRefs.current.get(id) ?? null)
    scrollOffsetRef.current = 0
    lastPointerYRef.current = startY
    startAutoScroll()
  }

  function updateDragPosition(clientY: number) {
    const drag = dragState.current
    if (!drag) return
    const deltaY = clientY - drag.startY + scrollOffsetRef.current
    const slots = Math.round(deltaY / drag.rowHeight)
    const targetIndex = Math.min(Math.max(drag.startIndex + slots, 0), orderRef.current.length - 1)
    // Once a slot's worth of movement has been "spent" reordering the row into its new spot,
    // only the leftover sub-slot distance should still show as a visual offset - otherwise the
    // row's new position (from the reorder) and the full raw pointer delta both apply, so it
    // overshoots further with every slot crossed.
    const consumedSlots = targetIndex - drag.startIndex
    setDragOffset(deltaY - consumedSlots * drag.rowHeight)
    setOrder((prev) => {
      const currentIndex = prev.indexOf(drag.id)
      if (currentIndex === -1 || currentIndex === targetIndex) return prev
      const next = [...prev]
      next.splice(currentIndex, 1)
      next.splice(targetIndex, 0, drag.id)
      return next
    })
  }

  /** Runs for the whole drag, independent of pointer-move events, so the list keeps scrolling
   * even while the pointer sits still near an edge. */
  function startAutoScroll() {
    function tick() {
      const container = scrollContainerRef.current
      if (dragState.current && container) {
        const rect = container.getBoundingClientRect()
        const y = lastPointerYRef.current
        let speed = 0
        if (y < rect.top + AUTO_SCROLL_EDGE) {
          speed = -AUTO_SCROLL_MAX_SPEED * Math.min(1, (rect.top + AUTO_SCROLL_EDGE - y) / AUTO_SCROLL_EDGE)
        } else if (y > rect.bottom - AUTO_SCROLL_EDGE) {
          speed = AUTO_SCROLL_MAX_SPEED * Math.min(1, (y - (rect.bottom - AUTO_SCROLL_EDGE)) / AUTO_SCROLL_EDGE)
        }
        if (speed !== 0) {
          const before = container.scrollTop
          container.scrollTop = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, before + speed))
          const applied = container.scrollTop - before
          if (applied !== 0) {
            scrollOffsetRef.current += applied
            updateDragPosition(y)
          }
        }
      }
      autoScrollFrameRef.current = requestAnimationFrame(tick)
    }
    autoScrollFrameRef.current = requestAnimationFrame(tick)
  }

  function stopAutoScroll() {
    if (autoScrollFrameRef.current != null) {
      cancelAnimationFrame(autoScrollFrameRef.current)
      autoScrollFrameRef.current = null
    }
  }

  function handlePointerDown(id: number, e: React.PointerEvent) {
    if (pressDelayMs <= 0) {
      armDrag(id, e.clientY, e.currentTarget, e.pointerId)
      return
    }
    const startY = e.clientY
    const target = e.currentTarget
    const pointerId = e.pointerId
    pendingStartRef.current = window.setTimeout(() => {
      pendingStartRef.current = null
      armDrag(id, startY, target, pointerId)
    }, pressDelayMs)
  }

  function cancelPendingStart() {
    if (pendingStartRef.current != null) {
      window.clearTimeout(pendingStartRef.current)
      pendingStartRef.current = null
    }
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragState.current) return
    lastPointerYRef.current = e.clientY
    updateDragPosition(e.clientY)
  }

  function endDrag() {
    cancelPendingStart()
    stopAutoScroll()
    const drag = dragState.current
    dragState.current = null
    setDraggingId(null)
    setDragOffset(0)
    if (drag) onReorder(orderRef.current)
  }

  return (
    <div className={className}>
      {order.map((id) => {
        const item = itemsById.get(id)
        if (!item) return null
        const dragging = draggingId === id
        return (
          <div
            key={id}
            ref={(el) => {
              if (el) rowRefs.current.set(id, el)
              else rowRefs.current.delete(id)
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            style={dragging ? { transform: `translateY(${dragOffset}px)`, position: 'relative', zIndex: 10 } : undefined}
            className={dragging ? 'shadow-xl' : undefined}
          >
            {renderItem(item, { onPointerDown: (e) => handlePointerDown(id, e) }, dragging)}
          </div>
        )
      })}
    </div>
  )
}
