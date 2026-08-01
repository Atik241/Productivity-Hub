export type IntegrationProvider = 'slack' | 'google' | 'github' | 'vercel'

import type { Json } from '@/lib/database.types'

export interface IntegrationRow {
  id: string
  user_id: string
  provider: IntegrationProvider
  name: string
  base_url: string
  token_enc: string | null
  enabled: boolean
  last_sync_at: string | null
  created_at: string
  updated_at: string
}

export interface Note {
  id: string
  user_id: string
  title: string
  content: Json
  tags: string[]
  pinned: boolean
  color: string | null
  trashed_at: string | null
  created_at: string
  updated_at: string
}

export interface Project {
  id: string
  user_id: string
  name: string
  url: string | null
  staging_url: string | null
  username: string | null
  password_enc: string | null
  status: 'active' | 'staging' | 'dev' | 'archived'
  notes: string | null
  created_at: string
  updated_at: string
}

export interface SlackMessage {
  id: string
  user_id: string
  channel_id: string
  channel_name: string | null
  sender: string | null
  text: string
  ts: string
  permalink: string | null
  is_mention: boolean
  received_at: string
}

export interface GmailMessage {
  id: string
  user_id: string
  message_id: string
  thread_id: string | null
  from: string | null
  to: string | null
  subject: string
  snippet: string | null
  body: string | null
  labels: string[]
  is_read: boolean
  internal_date: string
}

export interface DriveFile {
  id: string
  user_id: string
  file_id: string
  name: string
  mime_type: string | null
  size: number | null
  modified_at: string | null
  web_view_link: string | null
  parents: string[]
}

export interface GoogleEvent {
  id: string
  user_id: string
  event_id: string
  calendar_id: string
  summary: string
  description: string | null
  start_at: string | null
  end_at: string | null
  location: string | null
  html_link: string | null
  raw: unknown
  created_at: string
  updated_at: string
}
