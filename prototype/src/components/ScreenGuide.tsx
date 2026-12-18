import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { screens, type ScreenId } from '../screens'

/*
  Not part of the product. A small bar at the bottom for whoever is reviewing
  the prototype: it shows which screen you are on and lets you jump to any of them.
*/

export function ScreenGuide({ screen, go }: { screen: ScreenId; go: (id: ScreenId) => void }) {
  const [open, setOpen] = useState(true)
  const current = screens.find((s) => s.id === screen)!

  return (
    <div className={`guide${open ? '' : ' closed'}`}>
      <button type="button" className="guide-toggle" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        Prototype · {current.id.toUpperCase()} {current.title}
      </button>
      {open && (
        <>
          <p className="guide-note">{current.note}</p>
          <div className="guide-steps">
            {screens.map((s) => (
              <button
                key={s.id}
                type="button"
                className={s.id === screen ? 'on' : ''}
                title={s.title}
                onClick={() => go(s.id)}
              >
                {s.id.slice(1)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
