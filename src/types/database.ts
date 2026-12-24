export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      calendar_feed_sources: {
        Row: {
          created_at: string
          created_by: string
          family_id: string
          feed_id: string
          url: string
        }
        Insert: {
          created_at?: string
          created_by: string
          family_id: string
          feed_id: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string
          family_id?: string
          feed_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_feed_sources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_feed_sources_feed_fk"
            columns: ["feed_id", "family_id"]
            isOneToOne: false
            referencedRelation: "calendar_feeds"
            referencedColumns: ["id", "family_id"]
          },
        ]
      }
      calendar_feeds: {
        Row: {
          created_at: string
          created_by: string
          event_count: number
          family_id: string
          id: string
          last_attempt_at: string | null
          last_error: string | null
          last_refreshed_at: string | null
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          event_count?: number
          family_id: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          last_refreshed_at?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          event_count?: number
          family_id?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          last_refreshed_at?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_feeds_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_feeds_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      display_links: {
        Row: {
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          label: string
          last_seen_at: string | null
          revoked_at: string | null
          token_hash: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          label: string
          last_seen_at?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          label?: string
          last_seen_at?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "display_links_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      event_assignments: {
        Row: {
          event_id: string
          family_id: string
          family_member_id: string
          id: string
        }
        Insert: {
          event_id: string
          family_id: string
          family_member_id: string
          id?: string
        }
        Update: {
          event_id?: string
          family_id?: string
          family_member_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_assignments_event_fk"
            columns: ["event_id", "family_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id", "family_id"]
          },
          {
            foreignKeyName: "event_assignments_member_fk"
            columns: ["family_member_id", "family_id"]
            isOneToOne: false
            referencedRelation: "family_members"
            referencedColumns: ["id", "family_id"]
          },
        ]
      }
      events: {
        Row: {
          calendar_type: string
          created_at: string
          created_by: string
          description: string | null
          end_time: string
          external_recurrence_id: string | null
          external_uid: string | null
          family_id: string
          feed_id: string | null
          id: string
          is_all_day: boolean
          is_cancelled: boolean
          location: string | null
          occurrence_date: string | null
          repeat_rule: string | null
          repeat_time_zone: string | null
          repeat_until: string | null
          series_id: string | null
          start_time: string
          title: string
          updated_at: string
          visibility: string
        }
        Insert: {
          calendar_type: string
          created_at?: string
          created_by: string
          description?: string | null
          end_time: string
          external_recurrence_id?: string | null
          external_uid?: string | null
          family_id: string
          feed_id?: string | null
          id?: string
          is_all_day?: boolean
          is_cancelled?: boolean
          location?: string | null
          occurrence_date?: string | null
          repeat_rule?: string | null
          repeat_time_zone?: string | null
          repeat_until?: string | null
          series_id?: string | null
          start_time: string
          title: string
          updated_at?: string
          visibility: string
        }
        Update: {
          calendar_type?: string
          created_at?: string
          created_by?: string
          description?: string | null
          end_time?: string
          external_recurrence_id?: string | null
          external_uid?: string | null
          family_id?: string
          feed_id?: string | null
          id?: string
          is_all_day?: boolean
          is_cancelled?: boolean
          location?: string | null
          occurrence_date?: string | null
          repeat_rule?: string | null
          repeat_time_zone?: string | null
          repeat_until?: string | null
          series_id?: string | null
          start_time?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_feed_fk"
            columns: ["feed_id", "family_id"]
            isOneToOne: false
            referencedRelation: "calendar_feeds"
            referencedColumns: ["id", "family_id"]
          },
          {
            foreignKeyName: "events_series_fk"
            columns: ["series_id", "family_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id", "family_id"]
          },
        ]
      }
      families: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "families_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          expires_at: string
          family_id: string
          id: string
          invitation_token_hash: string
          invited_by: string
          invited_email: string
          status: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          family_id: string
          id?: string
          invitation_token_hash: string
          invited_by: string
          invited_email: string
          status?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          family_id?: string
          id?: string
          invitation_token_hash?: string
          invited_by?: string
          invited_email?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_invitations_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_members: {
        Row: {
          avatar_url: string | null
          calendar_color: string
          created_at: string
          family_id: string
          id: string
          member_name: string
          member_type: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          calendar_color: string
          created_at?: string
          family_id: string
          id?: string
          member_name: string
          member_type: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          calendar_color?: string
          created_at?: string
          family_id?: string
          id?: string
          member_name?: string
          member_type?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "family_members_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          default_view: string
          full_name: string
          id: string
          updated_at: string
          week_starts_on: number
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          default_view?: string
          full_name: string
          id: string
          updated_at?: string
          week_starts_on?: number
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          default_view?: string
          full_name?: string
          id?: string
          updated_at?: string
          week_starts_on?: number
        }
        Relationships: []
      }
      reminder_settings: {
        Row: {
          created_at: string
          lead_minutes: number
          mode: string
          morning_hour: number
          time_zone: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          lead_minutes?: number
          mode?: string
          morning_hour?: number
          time_zone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          lead_minutes?: number
          mode?: string
          morning_hour?: number
          time_zone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: {
        Args: { color: string; display_name: string; token: string }
        Returns: string
      }
      claim_due_reminders: { Args: { p_ticket: string }; Returns: string[] }
      create_display_link: { Args: { p_label: string }; Returns: string }
      create_family: {
        Args: { color: string; display_name: string; family_name: string }
        Returns: string
      }
      create_invitation: { Args: { email: string }; Returns: string }
      delete_event_occurrence: {
        Args: { p_event_id: string; p_occurrence_date: string; p_scope: string }
        Returns: undefined
      }
      display_snapshot: {
        Args: { p_from: string; p_to: string; p_token: string }
        Returns: Json
      }
      edit_event_occurrence: {
        Args: {
          p_description: string
          p_end: string
          p_event_id: string
          p_is_all_day: boolean
          p_location: string
          p_member_ids: string[]
          p_occurrence_date: string
          p_repeat_rule: string
          p_repeat_time_zone: string
          p_repeat_until: string
          p_scope: string
          p_start: string
          p_title: string
          p_visibility: string
        }
        Returns: string
      }
      forget_push_devices: {
        Args: { p_endpoints: string[]; p_ticket: string }
        Returns: undefined
      }
      get_my_preferences: {
        Args: never
        Returns: {
          default_view: string
          week_starts_on: number
        }[]
      }
      leave_family: { Args: never; Returns: undefined }
      record_calendar_feed_error: {
        Args: { p_error: string; p_feed_id: string }
        Returns: undefined
      }
      refresh_calendar_feed: {
        Args: { p_events: Json; p_feed_id: string; p_fetched_at: string }
        Returns: number
      }
      refresh_push_device: {
        Args: { p_endpoint: string; p_time_zone: string }
        Returns: boolean
      }
      register_push_device: {
        Args: { p_endpoint: string; p_time_zone: string }
        Returns: undefined
      }
      remove_member: { Args: { member_id: string }; Returns: undefined }
      remove_push_device: { Args: { p_endpoint: string }; Returns: undefined }
      revoke_display_link: { Args: { p_id: string }; Returns: undefined }
      set_imported_event_assignments: {
        Args: { p_event_id: string; p_member_ids: string[] }
        Returns: undefined
      }
      take_my_reminders: {
        Args: never
        Returns: {
          due_at: string
          kind: string
          local_date: string
          occurrence_date: string
          root_event_id: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

