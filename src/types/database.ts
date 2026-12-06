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
          family_id: string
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
          family_id: string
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
          family_id?: string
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: {
        Args: { color: string; display_name: string; token: string }
        Returns: string
      }
      create_family: {
        Args: { color: string; display_name: string; family_name: string }
        Returns: string
      }
      create_invitation: { Args: { email: string }; Returns: string }
      delete_event_occurrence: {
        Args: { p_event_id: string; p_occurrence_date: string; p_scope: string }
        Returns: undefined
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
      get_my_preferences: {
        Args: never
        Returns: {
          default_view: string
          week_starts_on: number
        }[]
      }
      leave_family: { Args: never; Returns: undefined }
      remove_member: { Args: { member_id: string }; Returns: undefined }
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

