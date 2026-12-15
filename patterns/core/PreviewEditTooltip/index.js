import { useEffect, useRef } from 'react'

import { useTranslation } from '../../../utils'

// Distance between the mouse pointer and the tooltip
const OFFSET = 16

/**
 * Tooltip next to the mouse pointer while it is over a content element in the
 * page editor preview. It shows the element's name (as in the editor's element
 * list) and tells the editor that a click opens its edit form in the makaira
 * backend. The editor sends this hint in its own language; older editors don't,
 * then the hint is translated by the storefront in the content's language.
 *
 * Position and visibility are set on the DOM node directly, so moving the
 * mouse does not re-render the page.
 */
const PreviewEditTooltip = ({ elementNames = {}, hint = '' }) => {
  const { t } = useTranslation()
  const tooltipRef = useRef(null)
  const nameRef = useRef(null)
  // Read by the mousemove listener, which is registered only once
  const elementNamesRef = useRef(elementNames)
  elementNamesRef.current = elementNames

  useEffect(() => {
    const tooltip = tooltipRef.current
    if (!tooltip) return

    const hide = () => tooltip.classList.remove('preview-edit-tooltip--visible')

    const handleMouseMove = (event) => {
      const element = event.target.closest?.('.preview-editable')
      if (!element) {
        hide()
        return
      }

      const name = elementNamesRef.current[element.id] ?? ''
      if (nameRef.current && nameRef.current.textContent !== name) {
        nameRef.current.textContent = name
      }

      const { offsetWidth, offsetHeight } = tooltip
      let left = event.clientX + OFFSET
      let top = event.clientY + OFFSET

      // Keep the tooltip inside the viewport
      if (left + offsetWidth > window.innerWidth) {
        left = event.clientX - OFFSET - offsetWidth
      }
      if (top + offsetHeight > window.innerHeight) {
        top = event.clientY - OFFSET - offsetHeight
      }

      tooltip.style.transform = `translate(${Math.max(left, 0)}px, ${Math.max(
        top,
        0
      )}px)`
      tooltip.classList.add('preview-edit-tooltip--visible')
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.documentElement.addEventListener('mouseleave', hide)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.documentElement.removeEventListener('mouseleave', hide)
    }
  }, [])

  return (
    <div ref={tooltipRef} className="preview-edit-tooltip" aria-hidden="true">
      <span ref={nameRef} className="preview-edit-tooltip__name" />
      <span className="preview-edit-tooltip__hint">
        {hint || t('PREVIEW_CLICK_TO_EDIT')}
      </span>
    </div>
  )
}

export default PreviewEditTooltip
