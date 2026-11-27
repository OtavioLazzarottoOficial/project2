import { describe, expect, it } from 'vitest'
import { countDataLines, decodeCsvBytes } from './decode-csv-file'

describe('decodeCsvBytes', () => {
  it('lê UTF-8', () => {
    const bytes = new TextEncoder().encode('máquina;op\nCNC;1').buffer

    expect(decodeCsvBytes(bytes)).toBe('máquina;op\nCNC;1')
  })

  it('cai para Windows-1252 quando o arquivo vem do Excel', () => {
    // "má" em Windows-1252: 0x6D 0xE1 (0xE1 sozinho é inválido em UTF-8)
    const bytes = new Uint8Array([0x6d, 0xe1]).buffer

    expect(decodeCsvBytes(bytes)).toBe('má')
  })
})

describe('countDataLines', () => {
  it('desconta o cabeçalho e linhas vazias', () => {
    expect(countDataLines('a;b\r\n1;2\r\n\r\n3;4\r\n')).toBe(2)
    expect(countDataLines('')).toBe(0)
  })
})
