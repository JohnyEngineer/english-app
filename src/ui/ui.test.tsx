import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { AudioButton } from './AudioButton'
import { Badge } from './Badge'
import { Button } from './Button'
import { DiffText } from './DiffText'
import { LevelBars } from './LevelBars'
import { ResultPanel } from './ResultPanel'
import { SegmentedControl } from './SegmentedControl'
import { Sheet } from './Sheet'
import { SilentModeHint } from './SilentModeHint'
import { StepsProgress } from './StepsProgress'
import { Timer } from './Timer'

describe('Button', () => {
  it('does not call onClick when disabled', async () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Дальше
      </Button>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Дальше' }))
    expect(onClick).not.toHaveBeenCalled()
  })

  it('applies the variant class', () => {
    render(<Button variant="danger">Удалить</Button>)
    expect(screen.getByRole('button', { name: 'Удалить' })).toHaveClass('btn', 'btn-danger')
  })
})

describe('Badge', () => {
  it('tone="weak" reads «Слабо»', () => {
    render(<Badge tone="weak" />)
    expect(screen.getByText('Слабо')).toBeInTheDocument()
  })

  it('children replace the default text', () => {
    render(<Badge tone="level">B1</Badge>)
    expect(screen.getByText('B1')).toBeInTheDocument()
  })
})

describe('LevelBars', () => {
  it('renders 6 rows with Russian skill names', () => {
    render(
      <LevelBars
        levels={{
          grammar: 'B1',
          vocabRecognition: 'B2',
          vocabProduction: 'B1',
          collocations: 'A2',
          reading: 'B2',
          listening: 'B1',
        }}
      />,
    )
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(6)
    const names = ['Грамматика', 'Понимание слов', 'Использование слов', 'Устойчивые сочетания', 'Чтение', 'Аудирование']
    names.forEach((name, i) => expect(rows[i]).toHaveTextContent(name))
    expect(screen.getByRole('progressbar', { name: 'Устойчивые сочетания, уровень A2' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    )
  })
})

describe('Timer', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('calls onEnd once after `seconds`', () => {
    const onEnd = vi.fn()
    render(<Timer seconds={3} onEnd={onEnd} />)
    act(() => vi.advanceTimersByTime(2999))
    expect(onEnd).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onEnd).toHaveBeenCalledTimes(1)
    act(() => vi.advanceTimersByTime(5000))
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it('shows the seconds left', () => {
    render(<Timer seconds={3} onEnd={() => {}} />)
    expect(screen.getByRole('timer')).toHaveTextContent('3')
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('timer')).toHaveTextContent('2')
  })

  it('a minute or longer reads as minutes and seconds', () => {
    render(<Timer seconds={240} onEnd={() => {}} />)
    expect(screen.getByRole('timer')).toHaveTextContent('4:00')
    expect(screen.getByRole('timer')).toHaveAccessibleName('Осталось 4 мин 0 с')
    act(() => vi.advanceTimersByTime(4000))
    expect(screen.getByRole('timer')).toHaveTextContent('3:56')
    expect(screen.getByRole('timer')).toHaveAccessibleName('Осталось 3 мин 56 с')
  })
})

describe('AudioButton', () => {
  it('is an icon button named by its label', async () => {
    const onPlay = vi.fn()
    render(<AudioButton onPlay={onPlay} label="Послушать decide" />)
    const btn = screen.getByRole('button', { name: 'Послушать decide' })
    expect(btn).not.toHaveTextContent('🔊')
    await userEvent.setup().click(btn)
    expect(onPlay).toHaveBeenCalledTimes(1)
  })
})

describe('Sheet', () => {
  function Harness({ onClose }: { onClose: () => void }) {
    return (
      <Sheet open label="Слово recognize" onClose={onClose}>
        <p>узнавать</p>
        <button type="button">В карточки</button>
      </Sheet>
    )
  }

  it('is a labelled modal dialog', () => {
    render(<Harness onClose={() => {}} />)
    const dialog = screen.getByRole('dialog', { name: 'Слово recognize' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveTextContent('узнавать')
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await userEvent.setup().keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes on a backdrop tap but not on a tap inside', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<Harness onClose={onClose} />)
    await user.click(screen.getByText('узнавать'))
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByTestId('sheet-backdrop'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('renders nothing when closed', () => {
    render(
      <Sheet open={false} label="x" onClose={() => {}}>
        <p>скрыто</p>
      </Sheet>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('moves focus into the sheet, makes the page behind inert, and restores both on close', () => {
    function Toggle() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            recognize
          </button>
          <Sheet open={open} label="Слово" onClose={() => setOpen(false)}>
            <p>узнавать</p>
          </Sheet>
        </>
      )
    }
    render(<Toggle />)
    const opener = screen.getByRole('button', { name: 'recognize' })
    opener.focus()
    fireEvent.click(opener)
    expect(screen.getByRole('dialog')).toHaveFocus()
    expect(opener.closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('dialog').closest('[inert]')).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(opener.closest('[inert]')).toBeNull()
    expect(opener).toHaveFocus()
  })
})

describe('SegmentedControl', () => {
  it('marks the chosen option with aria-pressed and reports changes', async () => {
    function Speed() {
      const [v, setV] = useState(1)
      return (
        <SegmentedControl
          label="Скорость озвучки"
          options={[
            { value: 0.75, label: '0.75×' },
            { value: 1, label: '1×' },
            { value: 1.25, label: '1.25×' },
          ]}
          value={v}
          onChange={setV}
        />
      )
    }
    render(<Speed />)
    expect(screen.getByRole('group', { name: 'Скорость озвучки' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1×' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.setup().click(screen.getByRole('button', { name: '1.25×' }))
    expect(screen.getByRole('button', { name: '1.25×' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '1×' })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('ResultPanel', () => {
  it.each([
    ['correct', 'Верно'],
    ['typo', 'Верно, но с опечаткой'],
    ['almost', 'Почти'],
    ['wrong', 'Неверно'],
  ] as const)('%s shows the word «%s», not only a colour', (outcome, word) => {
    render(<ResultPanel outcome={outcome} />)
    expect(screen.getByRole('status')).toHaveTextContent(word)
  })

  it('shows the note, the correct answer and the actions', () => {
    render(
      <ResultPanel outcome="almost" note="Пропущен артикль «a»" correct="I live in a small town.">
        <Button>Дальше</Button>
      </ResultPanel>,
    )
    const panel = screen.getByRole('status')
    expect(panel).toHaveTextContent('Пропущен артикль «a»')
    expect(panel).toHaveTextContent('Правильный ответ')
    expect(panel).toHaveTextContent('I live in a small town.')
    expect(screen.getByRole('button', { name: 'Дальше' })).toBeInTheDocument()
  })
})

describe('DiffText', () => {
  it('marks missing, extra and wrong words with text for screen readers', () => {
    const { container } = render(
      <DiffText
        outcome="almost"
        tokens={[
          { text: 'i', kind: 'same' },
          { text: 'live', kind: 'same' },
          { text: 'in', kind: 'same' },
          { text: 'a', kind: 'missing' },
          { text: 'small', kind: 'same' },
          { text: 'very', kind: 'extra' },
          { text: 'twon', kind: 'wrong' },
        ]}
      />,
    )
    expect(container.firstChild).toHaveAttribute('lang', 'en')
    expect(screen.getByText('пропущено:', { exact: false })).toHaveTextContent('пропущено: a')
    expect(container.querySelector('del')).toHaveTextContent('very')
    expect(container.querySelector('.diff-wrong')).toHaveTextContent('twon')
  })
})

describe('StepsProgress', () => {
  it('reports overall progress across weighted steps', () => {
    render(<StepsProgress label="Занятие" steps={[5, 4, 3, 3]} current={2} fraction={0.5} />)
    // (5 + 4 + 1.5) / 15 = 70 %
    expect(screen.getByRole('progressbar', { name: 'Занятие' })).toHaveAttribute('aria-valuenow', '70')
  })
})

describe('SilentModeHint', () => {
  it('shows the exact silent-switch hint', () => {
    render(<SilentModeHint />)
    expect(screen.getByText('Не слышно? Выключи беззвучный режим (переключатель сбоку)')).toBeInTheDocument()
  })
})
