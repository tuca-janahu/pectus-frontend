import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { geoCentroid, geoMercator } from 'd3-geo'
import { ComposableMap, Geographies, Geography } from 'react-simple-maps'
import { ZoomableGroup } from 'react-simple-maps/zoom'
import { feature } from 'topojson-client'
import type { FeatureCollection, Geometry } from 'geojson'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { getDashboardMapa, type DashboardFiltro, type DashboardMapa } from '../../lib/dashboard'

type Localidade = { estadoCodigo?: number; municipioCodigo?: number }
type Ponto = [number, number]
type Dica = { nome: string; total: number }

const CORES = [
  'var(--tm-surface-2)',
  'color-mix(in oklch, var(--tm-primary) 18%, var(--tm-surface))',
  'color-mix(in oklch, var(--tm-primary) 35%, var(--tm-surface))',
  'color-mix(in oklch, var(--tm-primary) 55%, var(--tm-surface))',
  'color-mix(in oklch, var(--tm-primary) 78%, var(--tm-surface))',
  'var(--tm-primary)',
]

function cor(total: number, maximo: number) {
  if (!total || !maximo) return CORES[0]
  const faixa = Math.min(5, Math.max(1, Math.ceil(5 * Math.log1p(total) / Math.log1p(maximo))))
  return CORES[faixa]
}

function caminhoMalha(estadoCodigo?: number) {
  return `${import.meta.env.BASE_URL}maps/${estadoCodigo ? `uf-${estadoCodigo}-municipios` : 'br-ufs'}.json`
}

export function MapaPacientes({ token, filtro, refresh, onSelect }: {
  token: string
  filtro: DashboardFiltro
  refresh: number
  onSelect: (localidade: Localidade) => void
}) {
  const [dados, setDados] = useState<DashboardMapa | null>(null)
  const [malha, setMalha] = useState<FeatureCollection<Geometry> | null>(null)
  const [carregandoDados, setCarregandoDados] = useState(true)
  const [carregandoMalha, setCarregandoMalha] = useState(true)
  const [erroDados, setErroDados] = useState<string | null>(null)
  const [erroMalha, setErroMalha] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const [expandido, setExpandido] = useState(false)
  const [dica, setDica] = useState<Dica | null>(null)
  const [zoom, setZoom] = useState(1)
  const [centro, setCentro] = useState<Ponto>([-54, -15])
  const fecharRef = useRef<HTMLButtonElement>(null)
  const dialogoRef = useRef<HTMLDivElement>(null)
  const filtroMapa = useMemo(() => ({
    de: filtro.de, ate: filtro.ate, medicoId: filtro.medicoId, estadoCodigo: filtro.estadoCodigo,
  }), [filtro.de, filtro.ate, filtro.medicoId, filtro.estadoCodigo])

  useEffect(() => {
    const controller = new AbortController()
    setCarregandoDados(true)
    setErroDados(null)
    getDashboardMapa(token, filtroMapa, controller.signal)
      .then(setDados)
      .catch((error) => { if (!controller.signal.aborted) setErroDados(error instanceof Error ? error.message : 'Erro ao carregar contagens') })
      .finally(() => { if (!controller.signal.aborted) setCarregandoDados(false) })
    return () => controller.abort()
  }, [token, filtroMapa, refresh, tentativa])

  useEffect(() => {
    const controller = new AbortController()
    setCarregandoMalha(true)
    setErroMalha(null)
    setMalha(null)
    fetch(caminhoMalha(filtro.estadoCodigo), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Malha geográfica indisponível')
        return response.json() as Promise<Topology>
      })
      .then((topologia) => {
        const objeto = Object.values(topologia.objects)[0] as GeometryCollection
        if (!objeto || objeto.type !== 'GeometryCollection') throw new Error('Malha geográfica inválida')
        const regioes = feature(topologia, objeto) as FeatureCollection<Geometry>
        setMalha(regioes)
        const ponto = geoCentroid(regioes)
        setCentro([ponto[0], ponto[1]])
        setZoom(1)
      })
      .catch((error) => { if (!controller.signal.aborted) setErroMalha(error instanceof Error ? error.message : 'Erro ao carregar mapa') })
      .finally(() => { if (!controller.signal.aborted) setCarregandoMalha(false) })
    return () => controller.abort()
  }, [filtro.estadoCodigo, tentativa])

  useEffect(() => { setDica(null) }, [filtro.estadoCodigo, filtro.municipioCodigo])

  useEffect(() => {
    if (!expandido) return
    const elementoAnterior = document.activeElement as HTMLElement | null
    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    fecharRef.current?.focus()
    function tecla(event: KeyboardEvent) {
      if (event.key === 'Escape') setExpandido(false)
      if (event.key !== 'Tab' || !dialogoRef.current) return
      const itens = Array.from(dialogoRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), [tabindex="0"]'))
      if (!itens.length) return
      const primeiro = itens[0]
      const ultimo = itens[itens.length - 1]
      if (event.shiftKey && document.activeElement === primeiro) { event.preventDefault(); ultimo.focus() }
      else if (!event.shiftKey && document.activeElement === ultimo) { event.preventDefault(); primeiro.focus() }
    }
    document.addEventListener('keydown', tecla)
    return () => {
      document.body.style.overflow = overflowAnterior
      document.removeEventListener('keydown', tecla)
      if (elementoAnterior?.isConnected) elementoAnterior.focus()
      else document.querySelector<HTMLButtonElement>('[data-expandir-mapa]')?.focus()
    }
  }, [expandido])

  const projecao = useMemo(() => malha ? geoMercator().fitExtent([[24, 20], [776, 450]], malha) : null, [malha])
  const regioes = filtro.estadoCodigo ? dados?.municipios : dados?.estados
  const porCodigo = useMemo(() => new Map(regioes?.map((item) => [item.codigo, item]) ?? []), [regioes])
  const maximo = Math.max(0, ...Array.from(porCodigo.values(), (item) => item.total))
  const estado = dados?.estados.find((item) => item.codigo === filtro.estadoCodigo)
  const municipio = dados?.municipios.find((item) => item.codigo === filtro.municipioCodigo)
  const ocupado = carregandoDados || carregandoMalha
  const erro = erroDados ?? erroMalha

  function escolher(codigo: number) {
    setDica(null)
    if (filtro.estadoCodigo) onSelect({ estadoCodigo: filtro.estadoCodigo, municipioCodigo: codigo })
    else onSelect({ estadoCodigo: codigo })
  }

  const painel = (telaCheia: boolean) => <div className={`flex min-h-0 flex-col overflow-hidden rounded-tm-card border border-tm-border bg-tm-surface shadow-tm-card ${telaCheia ? 'h-full' : ''}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tm-border px-4 py-3">
      <div>
        <h2 id={telaCheia ? 'titulo-mapa-expandido' : undefined} className="font-tm-display text-tm-md font-bold text-tm-fg">Mapa de pacientes</h2>
        <p className="text-tm-xs text-tm-fg-muted">Pacientes distintos com atendimento concluído no período</p>
      </div>
      <button ref={telaCheia ? fecharRef : undefined} data-expandir-mapa={telaCheia ? undefined : ''} type="button" onClick={() => setExpandido(!telaCheia)}
        className="cursor-pointer rounded-tm-sm border border-tm-border px-2.5 py-1.5 text-tm-xs font-semibold text-tm-primary hover:bg-tm-surface-2 focus-visible:outline-2 focus-visible:outline-tm-primary">
        {telaCheia ? 'Fechar mapa' : 'Expandir mapa'}
      </button>
    </div>
    <div className="flex flex-wrap items-center gap-2 border-b border-tm-border px-4 py-2 text-tm-xs">
      <button type="button" onClick={() => onSelect({})} className="cursor-pointer font-semibold text-tm-primary hover:underline">Brasil</button>
      {estado && <><span className="text-tm-fg-subtle">/</span><button type="button" onClick={() => onSelect({ estadoCodigo: estado.codigo })}
        className="cursor-pointer font-semibold text-tm-primary hover:underline">{estado.sigla}</button></>}
      {municipio && <><span className="text-tm-fg-subtle">/</span><span className="font-semibold text-tm-fg">{municipio.nome}</span></>}
      <span className="ml-auto text-tm-fg-muted">{(dados?.totalPacientes ?? 0).toLocaleString('pt-BR')} pacientes · {(dados?.semLocalidade ?? 0).toLocaleString('pt-BR')} sem localidade</span>
    </div>
    <div className={`relative min-h-0 bg-tm-surface-2/40 ${telaCheia ? 'flex-1' : 'h-[310px]'}`}>
      {filtro.estadoCodigo && <button type="button" onClick={() => onSelect({})}
        className="absolute left-3 top-3 z-20 cursor-pointer rounded-tm-sm border border-tm-border bg-tm-surface px-3 py-1.5 text-tm-xs font-semibold text-tm-primary shadow-tm-card hover:bg-tm-surface-2 focus-visible:outline-2 focus-visible:outline-tm-primary">
        ← Voltar para o Brasil
      </button>}
      {erro ? <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 text-tm-sm text-tm-fg-muted">
        <span>{erro}</span><button type="button" onClick={() => setTentativa((valor) => valor + 1)} className="cursor-pointer font-semibold text-tm-primary hover:underline">Tentar novamente</button>
      </div> : ocupado || !malha || !projecao ? <div role="status" className="flex h-full items-center justify-center text-tm-sm text-tm-fg-muted">Carregando mapa...</div> : <>
        <ComposableMap width={800} height={470} projection={projecao} className="h-full w-full" role="img" aria-label={filtro.estadoCodigo ? `Mapa dos municípios de ${estado?.nome ?? 'estado selecionado'}` : 'Mapa dos estados do Brasil'}>
          <ZoomableGroup center={centro} zoom={zoom} minZoom={1} maxZoom={8}
            filterZoomEvent={(event) => event.type !== 'wheel' || (event instanceof WheelEvent && (event.ctrlKey || event.metaKey))}
            onMoveEnd={({ coordinates, zoom: novoZoom }) => {
              if (coordinates) setCentro([coordinates[0], coordinates[1]])
              if (novoZoom !== undefined) setZoom(novoZoom)
            }}>
            <Geographies geography={malha}>
              {({ geographies }) => geographies.map((geo) => {
                const codigo = Number(geo.properties?.codarea)
                const item = porCodigo.get(codigo)
                const nome = item?.nome ?? `Região ${codigo}`
                const total = item?.total ?? 0
                const selecionado = filtro.estadoCodigo ? codigo === filtro.municipioCodigo : codigo === filtro.estadoCodigo
                return <Geography key={geo.rsmKey} geography={geo} role="button" tabIndex={0}
                  aria-label={`${nome}: ${total} ${total === 1 ? 'paciente' : 'pacientes'}. Selecionar para filtrar.`}
                  fill={cor(total, maximo)} stroke={selecionado ? 'var(--tm-primary-deep)' : 'var(--tm-surface)'} strokeWidth={selecionado ? 2.2 : 0.8}
                  className="cursor-pointer outline-none hover:brightness-95 focus-visible:stroke-[3px] focus-visible:stroke-tm-primary"
                  onMouseEnter={() => setDica({ nome, total })} onMouseLeave={() => setDica(null)}
                  onFocus={() => setDica({ nome, total })} onBlur={() => setDica(null)}
                  onClick={() => escolher(codigo)} onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); escolher(codigo) }
                  }} />
              })}
            </Geographies>
          </ZoomableGroup>
        </ComposableMap>
        {dica && <div role="status" className="pointer-events-none absolute bottom-3 left-3 rounded-tm-sm border border-tm-border bg-tm-surface px-3 py-2 text-tm-xs font-semibold text-tm-fg shadow-tm-card">
          {dica.nome} · {dica.total.toLocaleString('pt-BR')} {dica.total === 1 ? 'paciente' : 'pacientes'}
        </div>}
        <div className="absolute right-3 top-3 flex flex-col gap-1 rounded-tm-sm border border-tm-border bg-tm-surface p-1 shadow-tm-card">
          <button type="button" aria-label="Ampliar mapa" onClick={() => setZoom((valor) => Math.min(8, valor * 1.5))} className="h-7 w-7 cursor-pointer rounded text-tm-fg hover:bg-tm-surface-2">+</button>
          <button type="button" aria-label="Reduzir mapa" onClick={() => setZoom((valor) => Math.max(1, valor / 1.5))} className="h-7 w-7 cursor-pointer rounded text-tm-fg hover:bg-tm-surface-2">−</button>
          <button type="button" aria-label="Centralizar mapa" onClick={() => { const ponto = geoCentroid(malha); setCentro([ponto[0], ponto[1]]); setZoom(1) }}
            className="h-7 w-7 cursor-pointer rounded text-tm-xs text-tm-fg hover:bg-tm-surface-2">⌖</button>
        </div>
      </>}
    </div>
    <div className="flex flex-wrap items-end gap-3 border-t border-tm-border px-4 py-2.5">
      <label className="flex min-w-32 flex-1 flex-col gap-1 text-tm-xs font-semibold text-tm-fg-muted">Estado
        <select value={filtro.estadoCodigo ?? ''} disabled={carregandoDados || !!erroDados}
          onChange={(event) => onSelect(event.target.value ? { estadoCodigo: Number(event.target.value) } : {})}
          className="h-8 w-full rounded-tm-sm border border-tm-border bg-tm-surface px-2 text-tm-sm font-normal text-tm-fg">
          <option value="">Todos os estados</option>
          {dados?.estados.map((item) => <option key={item.codigo} value={item.codigo}>{item.nome} ({item.total})</option>)}
        </select>
      </label>
      {filtro.estadoCodigo && <label className="flex min-w-36 flex-1 flex-col gap-1 text-tm-xs font-semibold text-tm-fg-muted">Município
        <select value={filtro.municipioCodigo ?? ''} disabled={carregandoDados || !!erroDados}
          onChange={(event) => onSelect({ estadoCodigo: filtro.estadoCodigo, municipioCodigo: event.target.value ? Number(event.target.value) : undefined })}
          className="h-8 w-full rounded-tm-sm border border-tm-border bg-tm-surface px-2 text-tm-sm font-normal text-tm-fg">
          <option value="">Todos os municípios</option>
          {dados?.municipios.map((item) => <option key={item.codigo} value={item.codigo}>{item.nome} ({item.total})</option>)}
        </select>
      </label>}
      <div className="flex items-center gap-1.5 text-[10px] text-tm-fg-muted" aria-label="Legenda de intensidade: cinza é zero pacientes; azul mais escuro indica mais pacientes">
        {CORES.map((valor, indice) => <span key={indice} className="h-3 w-4 rounded-sm border border-tm-border" style={{ background: valor }} />)}
        <span>mais pacientes</span>
      </div>
    </div>
  </div>

  return <>
    {expandido ? <>
      <div className="h-[480px] rounded-tm-card border border-tm-border bg-tm-surface-2" aria-hidden="true" />
      {createPortal(<div className="fixed inset-0 z-[120] bg-[rgb(15_23_42_/_0.68)] p-3 md:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setExpandido(false) }}>
        <div ref={dialogoRef} role="dialog" aria-modal="true" aria-labelledby="titulo-mapa-expandido" className="mx-auto h-full max-w-[1400px]">
          {painel(true)}
        </div>
      </div>, document.body)}
    </> : painel(false)}
  </>
}
