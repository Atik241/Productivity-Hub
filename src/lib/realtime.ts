'use client'

import { useEffect, useMemo } from 'react'
import { useQuery, useQueryClient, type UseQueryOptions, type UseQueryResult } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import type { Json } from '@/lib/database.types'

type Builder = {
  select: (cols: string) => Builder
  eq: (col: string, val: string) => Builder
  order: (col: string, opts: { ascending: boolean }) => Builder
  limit: (n: number) => Builder
  then: Promise<{ data: unknown[] | null; error: { message: string } | null }>['then']
}

/**
 * Generic realtime-backed query: fetches a user-scoped table via Supabase
 * and subscribes to postgres_changes, invalidating the query on any change.
 */
export function useRealtimeQuery<T>(
  table: string,
  options?: {
    queryKey?: unknown[]
    select?: string
    order?: { column: string; ascending?: boolean }
    limit?: number
    enabled?: boolean
  }
): UseQueryResult<T[]> {
  const queryClient = useQueryClient()
  const queryKey = useMemo(
    () => options?.queryKey ?? ['realtime', table],
    [options?.queryKey, table]
  )
  // Stable string identity for effect deps (avoids re-subscribing each render).
  const queryKeyId = useMemo(() => JSON.stringify(queryKey), [queryKey])

  const query = useQuery<T[]>({
    queryKey,
    queryFn: async () => {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return []

      let q = supabase.from(table as never).select(options?.select ?? '*') as unknown as Builder
      q = q.eq('user_id', user.id)

      if (options?.order) {
        q = q.order(options.order.column, { ascending: options.order.ascending ?? false })
      }
      if (options?.limit) {
        q = q.limit(options.limit)
      }

      const { data, error } = await q
      if (error) throw new Error(error.message)
      return (data ?? []) as T[]
    },
    enabled: options?.enabled ?? true,
    ...options,
  } as UseQueryOptions<T[]>)

  useEffect(() => {
    if (!query.isSuccess) return

    const supabase = createClient()
    const channel = supabase
      .channel(`realtime:${table}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => {
          queryClient.invalidateQueries({ queryKey })
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, query.isSuccess, queryClient, queryKeyId])

  return query as UseQueryResult<T[]>
}

/** Raw realtime subscription for arbitrary client-side tables (e.g. slack). */
export function useRealtimeSubscription(table: string, callback: (payload: { eventType: string; new: Record<string, Json>; old: Record<string, Json> }) => void) {
  const queryClient = useQueryClient()

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`realtime-sub:${table}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        callback(payload as never)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, queryClient])
}
