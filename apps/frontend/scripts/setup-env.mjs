#!/usr/bin/env node
// Cria o .env local a partir do .env.example quando ele ainda não existe. Nunca sobrescreve.
import { copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const target = `${root}.env`
const example = `${root}.env.example`

if (!existsSync(target) && existsSync(example)) {
  copyFileSync(example, target)
  console.log('.env criado a partir de .env.example. Ajuste VITE_API_URL se necessário.')
}
