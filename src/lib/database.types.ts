export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      notes: {
        Row: {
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
        Insert: {
          id?: string
          user_id: string
          title?: string
          content?: Json
          tags?: string[]
          pinned?: boolean
          color?: string | null
          trashed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          content?: Json
          tags?: string[]
          pinned?: boolean
          color?: string | null
          trashed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          id: string
          user_id: string
          name: string
          url: string | null
          staging_url: string | null
          username: string | null
          password_enc: string | null
          status: string
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          url?: string | null
          staging_url?: string | null
          username?: string | null
          password_enc?: string | null
          status?: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          url?: string | null
          staging_url?: string | null
          username?: string | null
          password_enc?: string | null
          status?: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      integrations: {
        Row: {
          id: string
          user_id: string
          provider: string
          name: string
          base_url: string
          token_enc: string | null
          enabled: boolean
          last_sync_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          provider: string
          name: string
          base_url: string
          token_enc?: string | null
          enabled?: boolean
          last_sync_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          provider?: string
          name?: string
          base_url?: string
          token_enc?: string | null
          enabled?: boolean
          last_sync_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      slack_messages: {
        Row: {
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
        Insert: {
          id?: string
          user_id: string
          channel_id: string
          channel_name?: string | null
          sender?: string | null
          text?: string
          ts: string
          permalink?: string | null
          is_mention?: boolean
          received_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          channel_id?: string
          channel_name?: string | null
          sender?: string | null
          text?: string
          ts?: string
          permalink?: string | null
          is_mention?: boolean
          received_at?: string
        }
        Relationships: []
      }
      gmail_messages: {
        Row: {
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
        Insert: {
          id?: string
          user_id: string
          message_id: string
          thread_id?: string | null
          from?: string | null
          to?: string | null
          subject?: string
          snippet?: string | null
          body?: string | null
          labels?: string[]
          is_read?: boolean
          internal_date?: string
        }
        Update: {
          id?: string
          user_id?: string
          message_id?: string
          thread_id?: string | null
          from?: string | null
          to?: string | null
          subject?: string
          snippet?: string | null
          body?: string | null
          labels?: string[]
          is_read?: boolean
          internal_date?: string
        }
        Relationships: []
      }
      drive_files: {
        Row: {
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
        Insert: {
          id?: string
          user_id: string
          file_id: string
          name: string
          mime_type?: string | null
          size?: number | null
          modified_at?: string | null
          web_view_link?: string | null
          parents?: string[]
        }
        Update: {
          id?: string
          user_id?: string
          file_id?: string
          name?: string
          mime_type?: string | null
          size?: number | null
          modified_at?: string | null
          web_view_link?: string | null
          parents?: string[]
        }
        Relationships: []
      }
      google_events: {
        Row: {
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
          raw: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          event_id: string
          calendar_id?: string
          summary?: string
          description?: string | null
          start_at?: string | null
          end_at?: string | null
          location?: string | null
          html_link?: string | null
          raw?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          event_id?: string
          calendar_id?: string
          summary?: string
          description?: string | null
          start_at?: string | null
          end_at?: string | null
          location?: string | null
          html_link?: string | null
          raw?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      sync_state: {
        Row: {
          id: string
          user_id: string
          provider: string
          key: string
          value: Json | null
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          provider: string
          key?: string
          value?: Json | null
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          provider?: string
          key?: string
          value?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type TablesInsert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update']
