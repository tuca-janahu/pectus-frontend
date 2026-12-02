import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthUser } from '../lib/api'
import { API_BASE_URL } from '../lib/api'
import type { Notification } from '../data/notifications'
import { toastInfo } from '../lib/toast'

interface NotificacaoSSEPayload {
  id: string
  atendimentoId: number
  antecedenciaMinutos: number
  pacienteNome: string
  dataHoraPrevista: string
}

function formatarHora(isoString: string): string {
  return new Date(isoString).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function payloadParaNotificacao(payload: NotificacaoSSEPayload): Notification {
  return {
    id: payload.id,
    title: `Atendimento em ${payload.antecedenciaMinutos}min`,
    body: `${payload.pacienteNome} — ${formatarHora(payload.dataHoraPrevista)}`,
    time: 'agora',
    unread: true,
  }
}

function processSSELine(
  line: string,
  currentEvent: { event: string; data: string },
  onNotificacao: (payload: NotificacaoSSEPayload) => void,
) {
  if (line.startsWith('event: ')) {
    currentEvent.event = line.slice(7)
  } else if (line.startsWith('data: ')) {
    currentEvent.data = line.slice(6)
  } else if (line === '') {
    if (currentEvent.event === 'notificacao' && currentEvent.data) {
      try {
        onNotificacao(JSON.parse(currentEvent.data))
      } catch {
        // malformed
      }
    }
    currentEvent.event = ''
    currentEvent.data = ''
  }
}

export function useNotificacoesSSE(accessToken: string | null, user: AuthUser | null) {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const abortRef = useRef<AbortController | null>(null)

  const isMedico = user?.roles?.includes('MEDICO') ?? false
  const notificacaoAtiva = user?.notificacaoAtiva ?? false
  const shouldConnect = isMedico && notificacaoAtiva && !!accessToken

  const handleNotificacao = useCallback((payload: NotificacaoSSEPayload) => {
    const sessionKey = `notif-shown-${payload.id}`
    if (sessionStorage.getItem(sessionKey)) return

    sessionStorage.setItem(sessionKey, '1')
    const notification = payloadParaNotificacao(payload)
    toastInfo(`Atendimento em ${payload.antecedenciaMinutos}min — ${payload.pacienteNome}`)
    setNotifications((prev) => [notification, ...prev])
  }, [])

  const disconnect = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
  }, [])

  const connect = useCallback(() => {
    if (!accessToken || !shouldConnect) return

    disconnect()

    const controller = new AbortController()
    abortRef.current = controller

    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/notificacoes/stream`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: controller.signal,
        })

        if (!res.ok || !res.body) return

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        const currentEvent = { event: '', data: '' }
        let buffer = ''

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''

          for (const line of lines) {
            processSSELine(line, currentEvent, handleNotificacao)
          }
        }
      } catch {
        // AbortError or network error — ignore
      }
    })()
  }, [accessToken, shouldConnect, disconnect, handleNotificacao])

  useEffect(() => {
    if (shouldConnect) {
      connect()
    } else {
      disconnect()
    }
    return disconnect
  }, [shouldConnect, connect, disconnect])

  // Pause when tab hidden, resume on focus
  useEffect(() => {
    if (!shouldConnect) return

    const handleVisibility = () => {
      if (document.hidden) {
        disconnect()
      } else {
        connect()
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [shouldConnect, connect, disconnect])

  const markAsRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)))
  }, [])

  return { notifications, markAsRead }
}
