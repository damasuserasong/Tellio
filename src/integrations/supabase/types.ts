export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_label: string;
          actor_user_id: string | null;
          created_at: string;
          id: string;
          metadata: Json;
          organization_id: string;
          target_id: string;
          target_type: string;
        };
        Insert: {
          action: string;
          actor_label?: string;
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          organization_id: string;
          target_id?: string;
          target_type: string;
        };
        Update: {
          action?: string;
          actor_label?: string;
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          organization_id?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          color: string;
          created_at: string;
          id: string;
          keywords: string[];
          name: string;
          organization_id: string;
        };
        Insert: {
          color?: string;
          created_at?: string;
          id?: string;
          keywords?: string[];
          name: string;
          organization_id: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          id?: string;
          keywords?: string[];
          name?: string;
          organization_id?: string;
        };
        Relationships: [];
      };
      escalation_rules: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          keywords: string[];
          name: string;
          notify_emails: string[];
          organization_id: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          keywords?: string[];
          name: string;
          notify_emails?: string[];
          organization_id: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          keywords?: string[];
          name?: string;
          notify_emails?: string[];
          organization_id?: string;
        };
        Relationships: [];
      };
      form_templates: {
        Row: {
          created_at: string;
          description: string;
          fields: Json;
          id: string;
          name: string;
          organization_id: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          fields?: Json;
          id?: string;
          name: string;
          organization_id: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          fields?: Json;
          id?: string;
          name?: string;
          organization_id?: string;
        };
        Relationships: [];
      };
      links: {
        Row: {
          access: string;
          allowed_identities: string[];
          auto_pause_limit: number;
          created_at: string;
          default_continuity: string;
          feed_visibility: string;
          form_id: string | null;
          id: string;
          keyword_filters: string[];
          organization_id: string | null;
          owner_id: string;
          prompt: string;
          responder_voice: string;
          slug: string;
          status: string;
          title: string;
          type: string;
        };
        Insert: {
          access?: string;
          allowed_identities?: string[];
          auto_pause_limit?: number;
          created_at?: string;
          default_continuity?: string;
          feed_visibility?: string;
          form_id?: string | null;
          id?: string;
          keyword_filters?: string[];
          organization_id?: string | null;
          owner_id: string;
          prompt?: string;
          responder_voice?: string;
          slug: string;
          status?: string;
          title?: string;
          type?: string;
        };
        Update: {
          access?: string;
          allowed_identities?: string[];
          auto_pause_limit?: number;
          created_at?: string;
          default_continuity?: string;
          feed_visibility?: string;
          form_id?: string | null;
          id?: string;
          keyword_filters?: string[];
          organization_id?: string | null;
          owner_id?: string;
          prompt?: string;
          responder_voice?: string;
          slug?: string;
          status?: string;
          title?: string;
          type?: string;
        };
        Relationships: [];
      };
      memberships: {
        Row: {
          created_at: string;
          id: string;
          organization_id: string;
          role: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          organization_id: string;
          role?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          organization_id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          answered: boolean;
          body: string;
          created_at: string;
          deleted_at: string | null;
          form_response: Json | null;
          id: string;
          idempotency_key: string | null;
          identity_id: string | null;
          moderation_score: number;
          pinned: boolean;
          reply_to_id: string | null;
          responder_label: string | null;
          sender_type: string;
          state: string;
          thread_id: string;
        };
        Insert: {
          answered?: boolean;
          body: string;
          created_at?: string;
          deleted_at?: string | null;
          form_response?: Json | null;
          id?: string;
          idempotency_key?: string | null;
          identity_id?: string | null;
          moderation_score?: number;
          pinned?: boolean;
          reply_to_id?: string | null;
          responder_label?: string | null;
          sender_type: string;
          state?: string;
          thread_id: string;
        };
        Update: {
          answered?: boolean;
          body?: string;
          created_at?: string;
          deleted_at?: string | null;
          form_response?: Json | null;
          id?: string;
          idempotency_key?: string | null;
          identity_id?: string | null;
          moderation_score?: number;
          pinned?: boolean;
          reply_to_id?: string | null;
          responder_label?: string | null;
          sender_type?: string;
          state?: string;
          thread_id?: string;
        };
        Relationships: [];
      };
      notification_prefs: {
        Row: {
          digest_frequency: string;
          email_enabled: boolean;
          push_enabled: boolean;
          quiet_hours_end: string | null;
          quiet_hours_start: string | null;
          show_message_preview: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          digest_frequency?: string;
          email_enabled?: boolean;
          push_enabled?: boolean;
          quiet_hours_end?: string | null;
          quiet_hours_start?: string | null;
          show_message_preview?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          digest_frequency?: string;
          email_enabled?: boolean;
          push_enabled?: boolean;
          quiet_hours_end?: string | null;
          quiet_hours_start?: string | null;
          show_message_preview?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      organizations: {
        Row: {
          brand_color: string;
          created_at: string;
          created_by: string;
          id: string;
          logo_url: string | null;
          name: string;
          plan: string;
          retention_days: number;
          slug: string;
          welcome_message: string;
        };
        Insert: {
          brand_color?: string;
          created_at?: string;
          created_by: string;
          id?: string;
          logo_url?: string | null;
          name: string;
          plan?: string;
          retention_days?: number;
          slug: string;
          welcome_message?: string;
        };
        Update: {
          brand_color?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          logo_url?: string | null;
          name?: string;
          plan?: string;
          retention_days?: number;
          slug?: string;
          welcome_message?: string;
        };
        Relationships: [];
      };
      platform_audit_logs: {
        Row: {
          action: string;
          actor_label: string;
          actor_user_id: string | null;
          created_at: string;
          id: string;
          metadata: Json;
          section: string;
          summary: string;
        };
        Insert: {
          action: string;
          actor_label?: string;
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          section: string;
          summary: string;
        };
        Update: {
          action?: string;
          actor_label?: string;
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          section?: string;
          summary?: string;
        };
        Relationships: [];
      };
      platform_legal_docs: {
        Row: {
          effective_date: string;
          sections: Json;
          slug: string;
          subtitle: string;
          title: string;
          updated_at: string;
          version: string;
        };
        Insert: {
          effective_date?: string;
          sections?: Json;
          slug: string;
          subtitle?: string;
          title: string;
          updated_at?: string;
          version?: string;
        };
        Update: {
          effective_date?: string;
          sections?: Json;
          slug?: string;
          subtitle?: string;
          title?: string;
          updated_at?: string;
          version?: string;
        };
        Relationships: [];
      };
      platform_plans: {
        Row: {
          badge_text: string | null;
          cta_label: string;
          entitlements: Json;
          id: string;
          is_highlighted: boolean;
          is_public: boolean;
          marketing_features: Json;
          name: string;
          paystack_plan_monthly: string | null;
          paystack_plan_yearly: string | null;
          price_ghs_monthly: number;
          price_ghs_yearly: number;
          price_usd_monthly: number;
          price_usd_yearly: number;
          sort_order: number;
          stripe_price_monthly: string | null;
          stripe_price_yearly: string | null;
          tagline: string;
          updated_at: string;
        };
        Insert: {
          badge_text?: string | null;
          cta_label?: string;
          entitlements?: Json;
          id: string;
          is_highlighted?: boolean;
          is_public?: boolean;
          marketing_features?: Json;
          name: string;
          paystack_plan_monthly?: string | null;
          paystack_plan_yearly?: string | null;
          price_ghs_monthly?: number;
          price_ghs_yearly?: number;
          price_usd_monthly?: number;
          price_usd_yearly?: number;
          sort_order?: number;
          stripe_price_monthly?: string | null;
          stripe_price_yearly?: string | null;
          tagline?: string;
          updated_at?: string;
        };
        Update: {
          badge_text?: string | null;
          cta_label?: string;
          entitlements?: Json;
          id?: string;
          is_highlighted?: boolean;
          is_public?: boolean;
          marketing_features?: Json;
          name?: string;
          paystack_plan_monthly?: string | null;
          paystack_plan_yearly?: string | null;
          price_ghs_monthly?: number;
          price_ghs_yearly?: number;
          price_usd_monthly?: number;
          price_usd_yearly?: number;
          sort_order?: number;
          stripe_price_monthly?: string | null;
          stripe_price_yearly?: string | null;
          tagline?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_prompts: {
        Row: {
          active: boolean;
          category: string;
          created_at: string;
          id: string;
          sort_order: number;
          text: string;
        };
        Insert: {
          active?: boolean;
          category?: string;
          created_at?: string;
          id?: string;
          sort_order?: number;
          text: string;
        };
        Update: {
          active?: boolean;
          category?: string;
          created_at?: string;
          id?: string;
          sort_order?: number;
          text?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          announcement_enabled: boolean;
          announcement_link_label: string;
          announcement_link_url: string;
          announcement_text: string;
          global_blocked_keywords: string[];
          helplines: Json;
          hero_badge: string;
          hero_headline_accent: string;
          hero_headline_prefix: string;
          hero_subheadline: string;
          key: string;
          rate_limit_device_5m: number;
          rate_limit_ip_5m: number;
          updated_at: string;
        };
        Insert: {
          announcement_enabled?: boolean;
          announcement_link_label?: string;
          announcement_link_url?: string;
          announcement_text?: string;
          global_blocked_keywords?: string[];
          helplines?: Json;
          hero_badge?: string;
          hero_headline_accent?: string;
          hero_headline_prefix?: string;
          hero_subheadline?: string;
          key?: string;
          rate_limit_device_5m?: number;
          rate_limit_ip_5m?: number;
          updated_at?: string;
        };
        Update: {
          announcement_enabled?: boolean;
          announcement_link_label?: string;
          announcement_link_url?: string;
          announcement_text?: string;
          global_blocked_keywords?: string[];
          helplines?: Json;
          hero_badge?: string;
          hero_headline_accent?: string;
          hero_headline_prefix?: string;
          hero_subheadline?: string;
          key?: string;
          rate_limit_device_5m?: number;
          rate_limit_ip_5m?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          age_confirmed: boolean;
          avatar_url: string | null;
          bio: string;
          created_at: string;
          display_name: string;
          handle: string | null;
          id: string;
          plan: string;
          theme_color: string;
        };
        Insert: {
          age_confirmed?: boolean;
          avatar_url?: string | null;
          bio?: string;
          created_at?: string;
          display_name?: string;
          handle?: string | null;
          id: string;
          plan?: string;
          theme_color?: string;
        };
        Update: {
          age_confirmed?: boolean;
          avatar_url?: string | null;
          bio?: string;
          created_at?: string;
          display_name?: string;
          handle?: string | null;
          id?: string;
          plan?: string;
          theme_color?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          user_agent: string;
          user_id: string;
        };
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          user_agent?: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          user_agent?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      rate_limit_events: {
        Row: {
          bucket_key: string;
          created_at: string;
          id: number;
        };
        Insert: {
          bucket_key: string;
          created_at?: string;
          id?: never;
        };
        Update: {
          bucket_key?: string;
          created_at?: string;
          id?: never;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          created_at: string;
          id: string;
          message_id: string;
          message_snapshot: string;
          reason: string;
          reporter_id: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          message_id: string;
          message_snapshot?: string;
          reason: string;
          reporter_id: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          message_id?: string;
          message_snapshot?: string;
          reason?: string;
          reporter_id?: string;
          status?: string;
        };
        Relationships: [];
      };
      respondent_identities: {
        Row: {
          alias: string;
          blocked: boolean;
          created_at: string;
          device_token_hash: string;
          display_name: string | null;
          id: string;
          identity_mode: string;
          link_id: string;
        };
        Insert: {
          alias: string;
          blocked?: boolean;
          created_at?: string;
          device_token_hash: string;
          display_name?: string | null;
          id?: string;
          identity_mode?: string;
          link_id: string;
        };
        Update: {
          alias?: string;
          blocked?: boolean;
          created_at?: string;
          device_token_hash?: string;
          display_name?: string | null;
          id?: string;
          identity_mode?: string;
          link_id?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          created_at: string;
          current_period_end: string | null;
          id: string;
          organization_id: string | null;
          owner_user_id: string | null;
          plan: string;
          provider: string;
          provider_ref: string | null;
          status: string;
        };
        Insert: {
          created_at?: string;
          current_period_end?: string | null;
          id?: string;
          organization_id?: string | null;
          owner_user_id?: string | null;
          plan: string;
          provider: string;
          provider_ref?: string | null;
          status?: string;
        };
        Update: {
          created_at?: string;
          current_period_end?: string | null;
          id?: string;
          organization_id?: string | null;
          owner_user_id?: string | null;
          plan?: string;
          provider?: string;
          provider_ref?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      threads: {
        Row: {
          assigned_to: string | null;
          category_id: string | null;
          created_at: string;
          id: string;
          last_message_at: string;
          link_id: string;
          owner_label: string | null;
          owner_unread: number;
          pinned: boolean;
          public_label: string;
          recovery_code_hash: string | null;
          respondent_identity_id: string | null;
          secret_hash: string | null;
          state: string;
          tags: string[];
          type: string;
          workflow_status: string;
        };
        Insert: {
          assigned_to?: string | null;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          last_message_at?: string;
          link_id: string;
          owner_label?: string | null;
          owner_unread?: number;
          pinned?: boolean;
          public_label?: string;
          recovery_code_hash?: string | null;
          respondent_identity_id?: string | null;
          secret_hash?: string | null;
          state?: string;
          tags?: string[];
          type?: string;
          workflow_status?: string;
        };
        Update: {
          assigned_to?: string | null;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          last_message_at?: string;
          link_id?: string;
          owner_label?: string | null;
          owner_unread?: number;
          pinned?: boolean;
          public_label?: string;
          recovery_code_hash?: string | null;
          respondent_identity_id?: string | null;
          secret_hash?: string | null;
          state?: string;
          tags?: string[];
          type?: string;
          workflow_status?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_org_member: {
        Args: {
          _org_id: string;
          _roles?: string[];
        };
        Returns: boolean;
      };
      owns_link: { Args: { _link_id: string }; Returns: boolean };
      owns_thread: { Args: { _thread_id: string }; Returns: boolean };
    };
    Enums: {
      app_role: "admin" | "moderator" | "user";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const;
