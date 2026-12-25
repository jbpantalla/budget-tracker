interface Props<T extends string> {
  legend: string
  name: string
  options: { value: T; label: string }[]
  value: NoInfer<T> | ''
  onChange(value: NoInfer<T>): void
  error?: string
  warning?: string
}

/** One tap picks one option. */
export function Choices<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  error,
  warning,
}: Props<T>) {
  return (
    <fieldset
      className={`field ${warning ? 'doubtful' : ''}`}
      aria-describedby={error || warning ? `${name}-message` : undefined}
    >
      <legend>{legend}</legend>
      <div className="choices">
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {(error ?? warning) && (
        <p id={`${name}-message`} className={error ? 'error' : 'doubt'}>
          {error ?? warning}
        </p>
      )}
    </fieldset>
  )
}
