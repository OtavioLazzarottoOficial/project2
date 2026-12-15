import { describe, expect, it } from 'vitest'
import { formatDurationInput, parseDurationInput } from './time-input'

describe('campo de tempo', () => {
  it('lê HH:MM:SS, MM:SS e segundos com vírgula', () => {
    expect(parseDurationInput('00:15:00')).toBe(900)
    expect(parseDurationInput('1:30')).toBe(90)
    expect(parseDurationInput('19,5')).toBe(19.5)
    expect(parseDurationInput('00:00:19,5')).toBe(19.5)
  })

  it('recusa texto inválido', () => {
    expect(parseDurationInput('')).toBeNull()
    expect(parseDurationInput('abc')).toBeNull()
    expect(parseDurationInput('1:2:3:4')).toBeNull()
    expect(parseDurationInput('1,5:00')).toBeNull()
  })

  it('formata com a fração dos segundos', () => {
    expect(formatDurationInput(19.5)).toBe('00:00:19,5')
    expect(formatDurationInput(3725)).toBe('01:02:05')
    expect(formatDurationInput(7.25)).toBe('00:00:07,25')
  })
})
