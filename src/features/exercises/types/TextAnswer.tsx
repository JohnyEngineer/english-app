type Props = {
  value: string
  onChange: (v: string) => void
  locked: boolean
  label?: string
  autoFocus?: boolean
}

/** Поле ответа текстом. Без автоисправлений iOS; Enter проверяет ответ, Shift+Enter — новая строка. */
export function TextAnswer({ value, onChange, locked, label = 'Твой ответ', autoFocus }: Props) {
  return (
    <label className="ex-field">
      <span className="caption">{label}</span>
      <textarea
        className="ex-input en"
        lang="en"
        rows={2}
        autoFocus={autoFocus}
        value={value}
        readOnly={locked}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }
        }}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
      />
    </label>
  )
}
