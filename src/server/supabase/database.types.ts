export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      activities: {
        Row: {
          address: string | null;
          category: Database["public"]["Enums"]["activity_category"];
          cost_minor: number | null;
          currency: string;
          day: string | null;
          description: string | null;
          duration_minutes: number | null;
          end_time: string | null;
          ends_at: string | null;
          id: string;
          latitude: number | null;
          longitude: number | null;
          notes: string | null;
          position: number;
          start_time: string | null;
          starts_at: string | null;
          title: string;
          trip_id: string;
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          category: Database["public"]["Enums"]["activity_category"];
          cost_minor?: number | null;
          currency: string;
          day?: string | null;
          description?: string | null;
          duration_minutes?: number | null;
          end_time?: string | null;
          ends_at?: string | null;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          notes?: string | null;
          position: number;
          start_time?: string | null;
          starts_at?: string | null;
          title: string;
          trip_id: string;
          website?: string | null;
        };
        Update: {
          address?: string | null;
          category?: Database["public"]["Enums"]["activity_category"];
          cost_minor?: number | null;
          currency?: string;
          day?: string | null;
          description?: string | null;
          duration_minutes?: number | null;
          end_time?: string | null;
          ends_at?: string | null;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          notes?: string | null;
          position?: number;
          start_time?: string | null;
          starts_at?: string | null;
          title?: string;
          trip_id?: string;
          website?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "activities_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount_minor: number;
          base_currency: string;
          category: string;
          currency: string;
          description: string;
          id: string;
          method: string;
          payer: string;
          rate: string;
          revision: number;
          spent_on: string;
          trip_id: string;
          weights: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          base_currency: string;
          category: string;
          currency: string;
          description: string;
          id?: string;
          method: string;
          payer: string;
          rate: string;
          revision?: number;
          spent_on: string;
          trip_id: string;
          weights: NonNullable<Json>;
        };
        Update: {
          amount_minor?: number;
          base_currency?: string;
          category?: string;
          currency?: string;
          description?: string;
          id?: string;
          method?: string;
          payer?: string;
          rate?: string;
          revision?: number;
          spent_on?: string;
          trip_id?: string;
          weights?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_trip_id_payer_fkey";
            columns: ["trip_id", "payer"];
            isOneToOne: false;
            referencedRelation: "travelers";
            referencedColumns: ["trip_id", "id"];
          },
        ];
      };
      flight_follows: {
        Row: {
          read_at: string;
          tracker_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          read_at?: string;
          tracker_id: string;
          user_id?: string;
        };
        Update: {
          read_at?: string;
          tracker_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flight_follows_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "flight_trackers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flight_follows_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      flight_prices: {
        Row: {
          amount_minor: number;
          baseline: string;
          details: NonNullable<Json>;
          observed_at: string;
          previous_minor: number | null;
          tracker_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          baseline: string;
          details: NonNullable<Json>;
          observed_at: string;
          previous_minor?: number | null;
          tracker_id: string;
        };
        Update: {
          amount_minor?: number;
          baseline?: string;
          details?: NonNullable<Json>;
          observed_at?: string;
          previous_minor?: number | null;
          tracker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flight_prices_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "flight_trackers";
            referencedColumns: ["id"];
          },
        ];
      };
      flight_trackers: {
        Row: {
          baseline: string;
          checked_at: string | null;
          created_at: string;
          criteria: NonNullable<Json>;
          id: string;
          last_issue: string | null;
          next_check: string;
          paused: boolean;
          revision: number;
          target_minor: number;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          baseline?: string;
          checked_at?: string | null;
          created_at?: string;
          criteria: NonNullable<Json>;
          id?: string;
          last_issue?: string | null;
          next_check?: string;
          paused?: boolean;
          revision?: number;
          target_minor: number;
          trip_id: string;
        };
        Update: {
          baseline?: string;
          checked_at?: string | null;
          created_at?: string;
          criteria?: NonNullable<Json>;
          id?: string;
          last_issue?: string | null;
          next_check?: string;
          paused?: boolean;
          revision?: number;
          target_minor?: number;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flight_trackers_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name?: string | null;
          id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          id?: string;
        };
        Relationships: [];
      };
      receipts: {
        Row: {
          bytes: number;
          expense_id: string;
          id: string;
          mime: string;
        };
        ComputedFields: never;
        Insert: {
          bytes: number;
          expense_id: string;
          id?: string;
          mime: string;
        };
        Update: {
          bytes?: number;
          expense_id?: string;
          id?: string;
          mime?: string;
        };
        Relationships: [
          {
            foreignKeyName: "receipts_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: true;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
        ];
      };
      reservation_files: {
        Row: {
          bytes: number;
          filename: string;
          id: string;
          mime: string;
          reservation_id: string;
        };
        ComputedFields: never;
        Insert: {
          bytes: number;
          filename: string;
          id?: string;
          mime: string;
          reservation_id: string;
        };
        Update: {
          bytes?: number;
          filename?: string;
          id?: string;
          mime?: string;
          reservation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reservation_files_reservation_id_fkey";
            columns: ["reservation_id"];
            isOneToOne: false;
            referencedRelation: "reservations";
            referencedColumns: ["id"];
          },
        ];
      };
      reservations: {
        Row: {
          activity_id: string | null;
          address: string | null;
          confirmation: string | null;
          cost_minor: number | null;
          creator: string | null;
          currency: string;
          ends_local: string | null;
          id: string;
          kind: string;
          name: string;
          notes: string | null;
          revision: number;
          shared: boolean;
          starts_local: string;
          trip_id: string;
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          activity_id?: string | null;
          address?: string | null;
          confirmation?: string | null;
          cost_minor?: number | null;
          creator?: string | null;
          currency: string;
          ends_local?: string | null;
          id?: string;
          kind: string;
          name: string;
          notes?: string | null;
          revision?: number;
          shared?: boolean;
          starts_local: string;
          trip_id: string;
          website?: string | null;
        };
        Update: {
          activity_id?: string | null;
          address?: string | null;
          confirmation?: string | null;
          cost_minor?: number | null;
          creator?: string | null;
          currency?: string;
          ends_local?: string | null;
          id?: string;
          kind?: string;
          name?: string;
          notes?: string | null;
          revision?: number;
          shared?: boolean;
          starts_local?: string;
          trip_id?: string;
          website?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reservations_creator_fkey";
            columns: ["creator"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reservations_trip_id_activity_id_fkey";
            columns: ["trip_id", "activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["trip_id", "id"];
          },
          {
            foreignKeyName: "reservations_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      stay_follows: {
        Row: {
          read_at: string;
          user_id: string;
          watch_id: string;
        };
        ComputedFields: never;
        Insert: {
          read_at?: string;
          user_id?: string;
          watch_id: string;
        };
        Update: {
          read_at?: string;
          user_id?: string;
          watch_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stay_follows_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stay_follows_watch_id_fkey";
            columns: ["watch_id"];
            isOneToOne: false;
            referencedRelation: "stay_watches";
            referencedColumns: ["id"];
          },
        ];
      };
      stay_prices: {
        Row: {
          amount_minor: number;
          observed_at: string;
          previous_minor: number | null;
          property_name: string;
          watch_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          observed_at: string;
          previous_minor?: number | null;
          property_name: string;
          watch_id: string;
        };
        Update: {
          amount_minor?: number;
          observed_at?: string;
          previous_minor?: number | null;
          property_name?: string;
          watch_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stay_prices_watch_id_fkey";
            columns: ["watch_id"];
            isOneToOne: false;
            referencedRelation: "stay_watches";
            referencedColumns: ["id"];
          },
        ];
      };
      stay_searches: {
        Row: {
          checked_at: string | null;
          created_at: string;
          criteria: NonNullable<Json>;
          guests: number;
          id: string;
          last_issue: string | null;
          next_check: string;
          offers: NonNullable<Json>;
          rooms: number;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string | null;
          created_at?: string;
          criteria: NonNullable<Json>;
          guests: number;
          id?: string;
          last_issue?: string | null;
          next_check?: string;
          offers?: NonNullable<Json>;
          rooms: number;
          trip_id: string;
        };
        Update: {
          checked_at?: string | null;
          created_at?: string;
          criteria?: NonNullable<Json>;
          guests?: number;
          id?: string;
          last_issue?: string | null;
          next_check?: string;
          offers?: NonNullable<Json>;
          rooms?: number;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stay_searches_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      stay_watches: {
        Row: {
          id: string;
          monitoring: boolean;
          name: string;
          property: string;
          revision: number;
          search_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          monitoring?: boolean;
          name: string;
          property?: string;
          revision?: number;
          search_id: string;
        };
        Update: {
          id?: string;
          monitoring?: boolean;
          name?: string;
          property?: string;
          revision?: number;
          search_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stay_watches_search_id_fkey";
            columns: ["search_id"];
            isOneToOne: false;
            referencedRelation: "stay_searches";
            referencedColumns: ["id"];
          },
        ];
      };
      travelers: {
        Row: {
          id: string;
          member: string | null;
          name: string;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          member?: string | null;
          name: string;
          trip_id: string;
        };
        Update: {
          id?: string;
          member?: string | null;
          name?: string;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "travelers_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_history: {
        Row: {
          actor: string;
          creator: string | null;
          id: string;
          occurred_at: string;
          restricted: boolean;
          summary: string;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor: string;
          creator?: string | null;
          id?: string;
          occurred_at?: string;
          restricted?: boolean;
          summary: string;
          trip_id: string;
        };
        Update: {
          actor?: string;
          creator?: string | null;
          id?: string;
          occurred_at?: string;
          restricted?: boolean;
          summary?: string;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_history_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_members: {
        Row: {
          role: Database["public"]["Enums"]["trip_role"];
          trip_id: string;
          user_id: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          role: Database["public"]["Enums"]["trip_role"];
          trip_id: string;
          user_id: string;
          version?: string;
        };
        Update: {
          role?: Database["public"]["Enums"]["trip_role"];
          trip_id?: string;
          user_id?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_members_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_sync: {
        Row: {
          id: string;
          recipient: string;
          revoked: boolean;
          stamp: string;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          recipient: string;
          revoked?: boolean;
          stamp?: string;
          trip_id: string;
        };
        Update: {
          id?: string;
          recipient?: string;
          revoked?: boolean;
          stamp?: string;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_sync_recipient_fkey";
            columns: ["recipient"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_sync_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trips: {
        Row: {
          archived_at: string | null;
          budget_minor: number | null;
          cover: string | null;
          created_at: string;
          currency: string;
          destination: string;
          end_date: string;
          estimates: NonNullable<Json>;
          has_cover: boolean | null;
          id: string;
          owner_id: string;
          revision: number;
          start_date: string;
          stops: string[];
          theme: string;
          time_zone: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          budget_minor?: number | null;
          cover?: string | null;
          created_at?: string;
          currency?: string;
          destination: string;
          end_date: string;
          estimates?: NonNullable<Json>;
          has_cover?: never;
          id?: string;
          owner_id?: string;
          revision?: number;
          start_date: string;
          stops?: string[];
          theme?: string;
          time_zone: string;
          title: string;
        };
        Update: {
          archived_at?: string | null;
          budget_minor?: number | null;
          cover?: string | null;
          created_at?: string;
          currency?: string;
          destination?: string;
          end_date?: string;
          estimates?: NonNullable<Json>;
          has_cover?: never;
          id?: string;
          owner_id?: string;
          revision?: number;
          start_date?: string;
          stops?: string[];
          theme?: string;
          time_zone?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trips_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invitation: { Args: { secret: string }; Returns: string };
      change_activity: {
        Args: {
          expected_revision: number;
          item: string;
          operation: string;
          payload: Json;
          target: string;
        };
        Returns: string;
      };
      change_member: {
        Args: {
          expected: string;
          operation: string;
          person: string;
          target: string;
        };
        Returns: boolean;
      };
      claim_flight: {
        Args: { manual_id?: string; proof: string };
        Returns: Json;
      };
      copy_trip: {
        Args: { expected_revision: number; source_id: string };
        Returns: string;
      };
      finish_flight: {
        Args: { job: string; outcome: string; proof: string; quote?: Json };
        Returns: boolean;
      };
      flight_drops: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_minor: number;
          currency: string;
          destination: string;
          observed_at: string;
          origin: string;
          previous_minor: number;
          tracker_id: string;
          trip_id: string;
        }[];
      };
      issue_invitation: {
        Args: {
          access_role: Database["public"]["Enums"]["trip_role"];
          target: string;
        };
        Returns: {
          expires_at: string;
          invite_id: string;
          secret: string;
        }[];
      };
      manage_flight: {
        Args: {
          action: string;
          alerts?: boolean;
          expected: number;
          goal?: number;
          params?: Json;
          trip: string;
          watch: string;
        };
        Returns: string;
      };
      manage_stay: {
        Args: {
          action: string;
          adults?: number;
          arrival?: string;
          choice?: string;
          code?: string;
          departure?: string;
          destination?: string;
          expected?: number;
          room_count?: number;
          search?: string;
          trip: string;
        };
        Returns: string;
      };
      member_list: {
        Args: { target: string };
        Returns: {
          is_self: boolean;
          member_id: string;
          member_name: string;
          member_role: Database["public"]["Enums"]["trip_role"];
          version: string;
        }[];
      };
      pending_invitations: {
        Args: { target: string };
        Returns: {
          access_role: Database["public"]["Enums"]["trip_role"];
          expires_at: string;
          invite_id: string;
        }[];
      };
      reserve_travel: {
        Args: {
          hour_left: number;
          job: string;
          period_end: string;
          proof: string;
          searches_left: number;
        };
        Returns: boolean;
      };
      revoke_invitation: {
        Args: { invite: string; target: string };
        Returns: boolean;
      };
      schedule_booking: {
        Args: {
          booking: string;
          expected: number;
          trip: string;
          trip_revision: number;
        };
        Returns: string;
      };
      stay_drops: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount_minor: number;
          currency: string;
          name: string;
          observed_at: string;
          previous_minor: number;
          trip_id: string;
          watch_id: string;
        }[];
      };
      travel_allowance: {
        Args: Record<PropertyKey, never>;
        Returns: {
          blocked_until: string;
          reason: string;
          remaining: number;
          renewal_date: string;
          verified_at: string;
        }[];
      };
      trip_roster: {
        Args: { target: string };
        Returns: {
          is_self: boolean;
          member_name: string;
          member_role: Database["public"]["Enums"]["trip_role"];
        }[];
      };
    };
    Enums: {
      activity_category:
        | "Attraction"
        | "Restaurant"
        | "Transportation"
        | "Accommodation"
        | "Shopping"
        | "General";
      trip_role: "owner" | "editor" | "viewer";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      activity_category: [
        "Attraction",
        "Restaurant",
        "Transportation",
        "Accommodation",
        "Shopping",
        "General",
      ],
      trip_role: ["owner", "editor", "viewer"],
    },
  },
} as const;
