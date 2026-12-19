import { useState } from 'react'
import type { Exercise } from '../../../content/schema'
import { Button } from '../../../ui/Button'
import { ExerciseFrame, type FrameShared } from '../ExerciseFrame'
import { TextAnswer } from './TextAnswer'

type Props = FrameShared & { exercise: Extract<Exercise, { type: 'selfCheck' }> }

/** Доля отмеченных пунктов чек-листа, с которой ответ считается верным. */
const PASS_SHARE = 0.8

const isRussian = (s: string) => /[а-яё]/i.test(s)

export function SelfCheck({ exercise, ...shared }: Props) {
  const [text, setText] = useState('')
  const [shown, setShown] = useState(false)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const total = exercise.checklist.length
  const ru = isRussian(exercise.task)

  const toggle = (i: number) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (!next.delete(i)) next.add(i)
      return next
    })

  return (
    <ExerciseFrame exercise={exercise} {...shared}>
      {({ locked, submit }) => (
        <>
          <p className={ru ? 'ex-ru' : 'ex-en en'} lang={ru ? 'ru' : 'en'}>{exercise.task}</p>
          <TextAnswer value={text} onChange={setText} locked={shown} />
          {!shown && (
            <Button block disabled={text.trim() === ''} onClick={() => setShown(true)}>
              Показать образец
            </Button>
          )}
          {shown && (
            <>
              <div className="ex-model">
                <span className="caption">Образец</span>
                <p className="ex-en en" lang="en">{exercise.model}</p>
              </div>
              <fieldset className="ex-checklist" disabled={locked}>
                <legend className="caption">Сверь свой ответ с образцом</legend>
                {exercise.checklist.map((item, i) => (
                  <label key={i} className="ex-check">
                    <input type="checkbox" checked={checked.has(i)} onChange={() => toggle(i)} />
                    <span>{item}</span>
                  </label>
                ))}
              </fieldset>
              {!locked && (
                <Button
                  block
                  onClick={() =>
                    submit({
                      outcome: total === 0 || checked.size / total >= PASS_SHARE ? 'correct' : 'wrong',
                      answer: text,
                      note: `Отмечено ${checked.size} из ${total}.`,
                      correct: exercise.model,
                      noOverride: true,
                    })
                  }
                >
                  Готово
                </Button>
              )}
            </>
          )}
        </>
      )}
    </ExerciseFrame>
  )
}
