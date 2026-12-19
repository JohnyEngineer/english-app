import { describe, expect, it } from 'vitest'
import { checkAnswer } from './checkAnswer'
import { osaDistance } from './distance'
import { normalize } from './normalize'

describe('normalize', () => {
  it('expands contractions and strips punctuation', () => {
    expect(normalize("I’m  going, aren't I? ")).toBe('i am going are not i')
  })
  it('keeps possessives', () => {
    expect(normalize("John's book")).toBe("john's book")
  })
  it('handles can not / cannot / numbers', () => {
    expect(normalize("I can not go, can't I")).toBe('i cannot go cannot i')
    expect(normalize('He has 3 cats and 25 dogs')).toBe('he has three cats and 25 dogs')
  })
})

describe('normalize edge cases', () => {
  it('does not trip over Object.prototype keys', () => {
    expect(normalize('a constructor valueOf toString')).toBe('a constructor valueof tostring')
  })
})

describe('osaDistance', () => {
  it('counts adjacent transposition as 1', () => {
    expect(osaDistance('ab', 'ba')).toBe(1)
    expect(osaDistance('kitten', 'sitting')).toBe(3)
    expect(osaDistance('', 'abc')).toBe(3)
  })
})

describe('checkAnswer', () => {
  it('accepts correct answers across formatting', () => {
    expect(checkAnswer('I made a decision', ['I made a decision.']).outcome).toBe('correct')
    expect(checkAnswer('i’ve made a decision', ['I have made a decision']).outcome).toBe('correct')
    expect(checkAnswer('He has 3 cats', ['He has three cats']).outcome).toBe('correct')
  })
  it('iPhone input quirks never cause a wrong verdict', () => {
    const acc = ["I don't know"]
    expect(checkAnswer("I don't know ", acc).outcome).toBe('correct')
    expect(checkAnswer("I  don't   know", acc).outcome).toBe('correct')
    expect(checkAnswer("i DON'T know", acc).outcome).toBe('correct')
    expect(checkAnswer('I don’t know', acc).outcome).toBe('correct')
    expect(checkAnswer('“I don’t know”', acc).outcome).toBe('correct')
    expect(checkAnswer('I do not know', acc).outcome).toBe('correct')
  })
  it('empty input is wrong', () => {
    expect(checkAnswer('', ['I made a decision']).outcome).toBe('wrong')
    expect(checkAnswer('   ', ['I made a decision']).outcome).toBe('wrong')
  })
  it('detects typos', () => {
    expect(checkAnswer('I made a decisoin', ['I made a decision']).outcome).toBe('typo')
    expect(checkAnswer('I made a decisoin', ['I made a decision'], { spelling: true }).outcome).toBe('wrong')
    // typo means OSA distance exactly 1; "desicion" is distance 2
    expect(checkAnswer('I made a desicion', ['I made a decision']).outcome).toBe('wrong')
    expect(checkAnswer('I am hapy', ['I am happy']).outcome).toBe('typo')
    expect(checkAnswer('a cot', ['a cat']).outcome).toBe('wrong')
  })
  it('detects article slips', () => {
    const r = checkAnswer('I made decision', ['I made a decision'])
    expect(r.outcome).toBe('almost')
    expect(r.note).toBe('Пропущен артикль «a».')
    const extra = checkAnswer('I made the a decision', ['I made a decision'])
    expect(extra.outcome).toBe('almost')
    expect(extra.note).toBe('Лишний артикль «the».')
    expect(checkAnswer('I did a decision', ['I made a decision']).outcome).toBe('wrong')
    expect(checkAnswer('I made decision', ['I took a decision']).outcome).toBe('wrong')
  })
  it('picks the best variant and returns diff against it', () => {
    expect(checkAnswer('I took a photo', ['I took a picture', 'I took a photo']).matched).toBe('I took a photo')
    const r = checkAnswer('I did decision', ['I made a decision'])
    expect(r.outcome).toBe('wrong')
    expect(r.diff.map((t) => t.kind)).toEqual(['same', 'wrong', 'missing', 'same'])
  })
  it('treats \'s and \'d as ambiguous', () => {
    expect(checkAnswer("It's been fun", ['It has been fun']).outcome).toBe('correct')
    expect(checkAnswer('It has been fun', ["It's been fun"]).outcome).toBe('correct')
    expect(checkAnswer("I'd been there", ['I had been there']).outcome).toBe('correct')
    expect(checkAnswer("I'd like tea", ['I would like tea']).outcome).toBe('correct')
    expect(checkAnswer('It is been fun', ['It has been fun']).outcome).toBe('wrong')
  })
  it('does not count grammar-ending errors as typos', () => {
    expect(checkAnswer('He work every day', ['He works every day']).outcome).toBe('wrong')
    expect(checkAnswer('She walk home', ['She walked home']).outcome).toBe('wrong')
    expect(checkAnswer('I am goin home', ['I am going home']).outcome).toBe('wrong')
    expect(checkAnswer('I am hapy', ['I am happy']).outcome).toBe('typo')
    expect(checkAnswer('I made a decisoin', ['I made a decision']).outcome).toBe('typo')
  })
})
