import { cx } from '../../lib/cx'

/**
 * Pick one of a handful of options, as cards rather than a dropdown, so the
 * choices can be read without opening anything. Used by the solo setup and
 * the money agreement.
 */
export function ChoiceGroup<T extends string>({
  legend,
  hint,
  options,
  value,
  onChange,
  name,
}: {
  legend: string
  hint?: string
  options: readonly { value: T; label: string; note?: string }[]
  value: T
  onChange: (value: T) => void
  name: string
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700 dark:text-slate-200">{legend}</legend>
      {hint ? <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p> : null}
      <div className="mt-2 space-y-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              'flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition',
              value === option.value
                ? 'border-alpine-500 bg-alpine-50 dark:border-alpine-600 dark:bg-slate-800'
                : 'border-alpine-100 hover:border-alpine-300 dark:border-slate-800 dark:hover:border-slate-600',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="mt-0.5 accent-alpine-700"
            />
            <span className="min-w-0">
              <span className="block font-medium">{option.label}</span>
              {option.note ? (
                <span className="block text-xs text-slate-500 dark:text-slate-400">{option.note}</span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
