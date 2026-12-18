import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { IssuerApp } from './IssuerApp.tsx'

const CERTIFICATE = {
  cnpj: '12345678000195',
  companyName: 'EMPRESA TESTE LTDA',
  validUntil: '2036-01-01T00:00:00.000Z',
}
const ISSUED = {
  status: 'issued',
  accessKey: '4'.repeat(50),
  nfseNumber: '129',
  publicLookupUrl: 'https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=' + '4'.repeat(50),
  nfseXml: '<NFSe/>',
  danfseBase64: 'JVBERi0=',
}

type Reply = { status?: number; body: unknown } | 'offline'

/** A fake API: answers the certificate and the municípios, and the nfse calls from the given script. */
const stubApi = (nfseReplies: Reply[], certificateReply: Reply = { body: CERTIFICATE }) => {
  const sentNotas: Array<Record<string, unknown>> = []

  const reply = (answer: Reply) => {
    if (answer === 'offline') return Promise.reject(new TypeError('Failed to fetch'))

    return Promise.resolve(new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 }))
  }

  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/certificate') return reply(certificateReply)
      if (url.startsWith('/api/municipalities/')) return reply({ body: [{ code: '4205407', name: 'Florianópolis' }] })

      sentNotas.push(JSON.parse((init?.body as FormData).get('nota') as string))

      return reply(nfseReplies.shift() ?? 'offline')
    })
  )

  return { sentNotas }
}

const openCertificate = async (user: ReturnType<typeof userEvent.setup>, password = 'segredo') => {
  await user.upload(screen.getByLabelText('Certificado A1 (.pfx ou .p12)'), new File(['pfx'], 'empresa.pfx'))
  await user.type(screen.getByLabelText('Senha do certificado'), password)
  await user.click(screen.getByRole('button', { name: 'Abrir certificado' }))
}

const fillNota = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText('Alíquota do Simples Nacional (%)'), '6,00')
  await user.selectOptions(screen.getByLabelText('UF'), 'SC')
  await user.selectOptions(await screen.findByLabelText('Município do prestador'), 'Florianópolis')
  await user.type(screen.getByLabelText('CPF ou CNPJ'), '11.222.333/0001-81')
  await user.type(screen.getByLabelText('Nome ou razão social'), 'Cliente Ltda')
  await user.type(screen.getByLabelText('Código de tributação nacional'), '010101')
  await user.type(screen.getByLabelText('Descrição do serviço'), 'Desenvolvimento de software')
  await user.type(screen.getByLabelText('Valor do serviço (R$)'), '12.000,00')
}

afterEach(() => vi.unstubAllGlobals())

describe('IssuerApp', () => {
  it('issues a nota from the certificate to the downloads, and shows the PJora dialog once', async () => {
    const { sentNotas } = stubApi([{ body: ISSUED }, { body: ISSUED }])
    const user = userEvent.setup()
    render(<IssuerApp />)

    await openCertificate(user)
    expect(await screen.findByText('EMPRESA TESTE LTDA', { selector: 'p' })).toBeInTheDocument()

    await fillNota(user)
    expect(
      within(screen.getByRole('complementary', { name: 'Prévia da nota' })).getByText('R$ 12.000,00')
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Assinar e emitir' }))

    expect(await screen.findByRole('heading', { name: 'NFS-e nº 129 emitida' })).toBeInTheDocument()
    expect(sentNotas[0]).toMatchObject({ simplesTaxPercent: '6,00', cityCode: '4205407', valueCents: 1_200_000 })

    const dialog = screen.getByRole('dialog', { name: /A PJora cuida da sua empresa inteira/ })
    expect(dialog).toHaveTextContent('Lia, a assistente de IA da PJora')

    await user.click(within(dialog).getByRole('button', { name: 'Agora não, só baixar a nota' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Baixar DANFSe (PDF)' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Emitir outra nota' }))
    await fillNota(user)
    await user.click(screen.getByRole('button', { name: 'Assinar e emitir' }))

    expect(await screen.findByRole('heading', { name: 'NFS-e nº 129 emitida' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes the PJora dialog with Escape', async () => {
    stubApi([{ body: ISSUED }])
    const user = userEvent.setup()
    render(<IssuerApp />)

    await openCertificate(user)
    await fillNota(user)
    await user.click(await screen.findByRole('button', { name: 'Assinar e emitir' }))
    await screen.findByRole('dialog')

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('says why a certificate cannot be used', async () => {
    stubApi([], { status: 422, body: { reason: 'wrongPassword' } })
    const user = userEvent.setup()
    render(<IssuerApp />)

    await openCertificate(user, 'errada')

    expect(await screen.findByRole('alert')).toHaveTextContent('A senha não abre esse certificado.')
  })

  it('shows the Sefin rejection and the field errors in Portuguese', async () => {
    stubApi([
      {
        status: 422,
        body: { reason: 'invalidNota', issues: [{ path: 'taker.taxId', message: 'CPF ou CNPJ inválido' }] },
      },
      { body: { status: 'rejected', errors: [{ code: 'E0312', message: 'Código de tributação inexistente.' }] } },
    ])
    const user = userEvent.setup()
    render(<IssuerApp />)

    await openCertificate(user)
    await fillNota(user)
    await user.click(screen.getByRole('button', { name: 'Assinar e emitir' }))
    expect(await screen.findByLabelText('CPF ou CNPJ')).toHaveAccessibleDescription('CPF ou CNPJ inválido')

    await user.click(screen.getByRole('button', { name: 'Assinar e emitir' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E0312 Código de tributação inexistente.')
  })

  it('after a lost answer, locks the form and retries with the same DPS number', async () => {
    const { sentNotas } = stubApi(['offline', { body: ISSUED }])
    const user = userEvent.setup()
    render(<IssuerApp />)

    await openCertificate(user)
    await fillNota(user)
    await user.click(screen.getByRole('button', { name: 'Assinar e emitir' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A Sefin Nacional não respondeu a tempo.')
    expect(screen.getByLabelText('Valor do serviço (R$)')).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Verificar e tentar de novo' }))

    expect(await screen.findByRole('heading', { name: 'NFS-e nº 129 emitida' })).toBeInTheDocument()
    expect(sentNotas[1]?.dpsNumber).toBe(sentNotas[0]?.dpsNumber)
  })

  it('asks for the value before sending anything', async () => {
    const { sentNotas } = stubApi([])
    const user = userEvent.setup()
    render(<IssuerApp />)

    await openCertificate(user)
    await screen.findByRole('heading', { name: 'Dados da nota' })
    await user.click(screen.getByRole('button', { name: 'Assinar e emitir' }))

    expect(screen.getByLabelText('Valor do serviço (R$)')).toHaveAccessibleDescription(
      'Informe o valor do serviço, como 1.500,00.'
    )
    expect(sentNotas).toHaveLength(0)
  })
})
