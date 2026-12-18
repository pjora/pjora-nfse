// Saves the IBGE list of municípios, grouped by UF, into src/server/municipalities.json. Public data (IBGE
// localidades API, https://servicodados.ibge.gov.br/api/docs/localidades); run again when IBGE creates a município.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

interface IbgeMunicipality {
  id: number
  nome: string
  microrregiao?: { mesorregiao: { UF: { sigla: string } } }
  'regiao-imediata'?: { 'regiao-intermediaria': { UF: { sigla: string } } }
}

const IBGE_MUNICIPALITIES_URL = 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios'

const stateOf = (municipality: IbgeMunicipality): string =>
  municipality['regiao-imediata']?.['regiao-intermediaria'].UF.sigla ??
  municipality.microrregiao?.mesorregiao.UF.sigla ??
  ''

const response = await fetch(IBGE_MUNICIPALITIES_URL)
if (!response.ok) throw new Error(`IBGE answered ${response.status}`)

const municipalities = (await response.json()) as IbgeMunicipality[]
const byState: Record<string, Array<[string, string]>> = {}

for (const municipality of municipalities.toSorted((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))) {
  const state = stateOf(municipality)
  if (!state) throw new Error(`No UF for município ${municipality.id}`)

  byState[state] = [...(byState[state] ?? []), [String(municipality.id), municipality.nome]]
}

const sortedByState = Object.fromEntries(Object.entries(byState).toSorted(([a], [b]) => a.localeCompare(b)))

writeFileSync(
  join(import.meta.dirname, '..', 'src', 'server', 'municipalities.json'),
  `${JSON.stringify(sortedByState)}\n`
)
