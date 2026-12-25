export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activity_events: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          message: string
          meta: NonNullable<Json>
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          message: string
          meta?: NonNullable<Json>
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          message?: string
          meta?: NonNullable<Json>
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_videos: {
        Row: {
          created_at: string
          dish: string
          dish_key: string
          error: string | null
          id: string
          model: string
          operation_name: string | null
          prompt: string
          provider: string
          status: string
          storage_path: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dish: string
          dish_key: string
          error?: string | null
          id?: string
          model: string
          operation_name?: string | null
          prompt: string
          provider?: string
          status?: string
          storage_path?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dish?: string
          dish_key?: string
          error?: string | null
          id?: string
          model?: string
          operation_name?: string | null
          prompt?: string
          provider?: string
          status?: string
          storage_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_config: {
        Row: {
          description: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          description?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      centre_donations: {
        Row: {
          accepted: boolean | null
          allergens: string
          category: string
          centre: NonNullable<Json>
          consume_by: string | null
          contacted_at: string | null
          created_at: string
          delivery_at: string | null
          food_name: string
          id: string
          location_label: string
          notes: string
          prepared_at: string | null
          quantity: number
          status: string
          storage: string
          unit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted?: boolean | null
          allergens?: string
          category: string
          centre?: NonNullable<Json>
          consume_by?: string | null
          contacted_at?: string | null
          created_at?: string
          delivery_at?: string | null
          food_name: string
          id?: string
          location_label?: string
          notes?: string
          prepared_at?: string | null
          quantity: number
          status?: string
          storage?: string
          unit: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accepted?: boolean | null
          allergens?: string
          category?: string
          centre?: NonNullable<Json>
          consume_by?: string | null
          contacted_at?: string | null
          created_at?: string
          delivery_at?: string | null
          food_name?: string
          id?: string
          location_label?: string
          notes?: string
          prepared_at?: string | null
          quantity?: number
          status?: string
          storage?: string
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      consumption_events: {
        Row: {
          before_expiry: boolean | null
          category: string
          food_item_id: string | null
          id: string
          is_demo: boolean
          item_name: string
          kg: number | null
          occurred_at: string
          outcome: string
          quantity: number
          unit: string
          user_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          before_expiry?: boolean | null
          category: string
          food_item_id?: string | null
          id?: string
          is_demo?: boolean
          item_name: string
          kg?: number | null
          occurred_at?: string
          outcome: string
          quantity: number
          unit: string
          user_id: string
          value?: number | null
        }
        Update: {
          before_expiry?: boolean | null
          category?: string
          food_item_id?: string | null
          id?: string
          is_demo?: boolean
          item_name?: string
          kg?: number | null
          occurred_at?: string
          outcome?: string
          quantity?: number
          unit?: string
          user_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "consumption_events_food_item_id_fkey"
            columns: ["food_item_id"]
            isOneToOne: false
            referencedRelation: "food_items"
            referencedColumns: ["id"]
          },
        ]
      }
      donation_events: {
        Row: {
          category: string
          claim_id: string
          donor_id: string | null
          id: string
          is_demo: boolean
          item_name: string
          kg: number | null
          listing_id: string
          occurred_at: string
          quantity: number
          recipient_id: string | null
          unit: string
        }
        ComputedFields: never
        Insert: {
          category: string
          claim_id: string
          donor_id?: string | null
          id?: string
          is_demo?: boolean
          item_name: string
          kg?: number | null
          listing_id: string
          occurred_at?: string
          quantity: number
          recipient_id?: string | null
          unit: string
        }
        Update: {
          category?: string
          claim_id?: string
          donor_id?: string | null
          id?: string
          is_demo?: boolean
          item_name?: string
          kg?: number | null
          listing_id?: string
          occurred_at?: string
          quantity?: number
          recipient_id?: string | null
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "donation_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: true
            referencedRelation: "rescue_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "donation_events_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "rescue_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      food_items: {
        Row: {
          category: string
          created_at: string
          daily_use: number | null
          expiry_date: string | null
          expiry_source: Database["public"]["Enums"]["expiry_source"]
          id: string
          initial_quantity: number
          is_demo: boolean
          kg_per_unit: number | null
          label_raw_text: string | null
          name: string
          notes: string | null
          price: number | null
          purchase_date: string | null
          quantity: number
          scan_confidence: number | null
          status: string
          storage: string
          sub_category: string
          unit: string
          updated_at: string
          user_id: string
          visual_condition: string
          visual_observations: string[]
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          daily_use?: number | null
          expiry_date?: string | null
          expiry_source?: Database["public"]["Enums"]["expiry_source"]
          id?: string
          initial_quantity: number
          is_demo?: boolean
          kg_per_unit?: number | null
          label_raw_text?: string | null
          name: string
          notes?: string | null
          price?: number | null
          purchase_date?: string | null
          quantity: number
          scan_confidence?: number | null
          status?: string
          storage?: string
          sub_category?: string
          unit?: string
          updated_at?: string
          user_id: string
          visual_condition?: string
          visual_observations?: string[]
        }
        Update: {
          category?: string
          created_at?: string
          daily_use?: number | null
          expiry_date?: string | null
          expiry_source?: Database["public"]["Enums"]["expiry_source"]
          id?: string
          initial_quantity?: number
          is_demo?: boolean
          kg_per_unit?: number | null
          label_raw_text?: string | null
          name?: string
          notes?: string | null
          price?: number | null
          purchase_date?: string | null
          quantity?: number
          scan_confidence?: number | null
          status?: string
          storage?: string
          sub_category?: string
          unit?: string
          updated_at?: string
          user_id?: string
          visual_condition?: string
          visual_observations?: string[]
        }
        Relationships: []
      }
      meal_plan: {
        Row: {
          created_at: string
          dish_name: string
          id: string
          items_used: NonNullable<Json>
          meal_slot: Database["public"]["Enums"]["meal_slot"]
          plan_date: string
          recipe_json: NonNullable<Json>
          status: Database["public"]["Enums"]["meal_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dish_name: string
          id?: string
          items_used?: NonNullable<Json>
          meal_slot: Database["public"]["Enums"]["meal_slot"]
          plan_date: string
          recipe_json?: NonNullable<Json>
          status?: Database["public"]["Enums"]["meal_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          dish_name?: string
          id?: string
          items_used?: NonNullable<Json>
          meal_slot?: Database["public"]["Enums"]["meal_slot"]
          plan_date?: string
          recipe_json?: NonNullable<Json>
          status?: Database["public"]["Enums"]["meal_status"]
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          household_size: number
          id: string
          persona: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          household_size?: number
          id: string
          persona?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          household_size?: number
          id?: string
          persona?: string
          updated_at?: string
        }
        Relationships: []
      }
      recipes: {
        Row: {
          allergens: string[]
          created_at: string
          cuisine: string
          description: string
          diets: string[]
          id: string
          ingredients: NonNullable<Json>
          key_ingredients: string[]
          minutes: number
          servings: number
          steps: NonNullable<Json>
          title: string
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          created_at?: string
          cuisine?: string
          description: string
          diets?: string[]
          id?: string
          ingredients: NonNullable<Json>
          key_ingredients: string[]
          minutes: number
          servings: number
          steps: NonNullable<Json>
          title: string
        }
        Update: {
          allergens?: string[]
          created_at?: string
          cuisine?: string
          description?: string
          diets?: string[]
          id?: string
          ingredients?: NonNullable<Json>
          key_ingredients?: string[]
          minutes?: number
          servings?: number
          steps?: NonNullable<Json>
          title?: string
        }
        Relationships: []
      }
      rescue_claims: {
        Row: {
          claimant_id: string | null
          claimant_label: string | null
          created_at: string
          id: string
          is_demo: boolean
          listing_id: string
          quantity: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          claimant_id?: string | null
          claimant_label?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          listing_id: string
          quantity: number
          status?: string
          updated_at?: string
        }
        Update: {
          claimant_id?: string | null
          claimant_label?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          listing_id?: string
          quantity?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rescue_claims_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "rescue_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      rescue_listings: {
        Row: {
          allergens: string
          category: string
          contact_pref: string
          created_at: string
          description: string
          donor_id: string | null
          donor_name: string
          food_item_id: string | null
          id: string
          is_demo: boolean
          kg_per_unit: number | null
          location: string
          photo_url: string | null
          pickup_deadline: string
          pickup_instructions: string
          prepared_at: string | null
          quantity_available: number
          quantity_total: number
          status: string
          storage_conditions: string
          title: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergens?: string
          category: string
          contact_pref?: string
          created_at?: string
          description?: string
          donor_id?: string | null
          donor_name: string
          food_item_id?: string | null
          id?: string
          is_demo?: boolean
          kg_per_unit?: number | null
          location: string
          photo_url?: string | null
          pickup_deadline: string
          pickup_instructions?: string
          prepared_at?: string | null
          quantity_available: number
          quantity_total: number
          status?: string
          storage_conditions?: string
          title: string
          unit: string
          updated_at?: string
        }
        Update: {
          allergens?: string
          category?: string
          contact_pref?: string
          created_at?: string
          description?: string
          donor_id?: string | null
          donor_name?: string
          food_item_id?: string | null
          id?: string
          is_demo?: boolean
          kg_per_unit?: number | null
          location?: string
          photo_url?: string | null
          pickup_deadline?: string
          pickup_instructions?: string
          prepared_at?: string | null
          quantity_available?: number
          quantity_total?: number
          status?: string
          storage_conditions?: string
          title?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rescue_listings_food_item_id_fkey"
            columns: ["food_item_id"]
            isOneToOne: false
            referencedRelation: "food_items"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_recipes: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          source: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id?: string
          source?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          source?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      scan_corrections: {
        Row: {
          corrected_name: string
          created_at: string
          detected_name: string
          field: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          corrected_name: string
          created_at?: string
          detected_name: string
          field: string
          id?: string
          user_id: string
        }
        Update: {
          corrected_name?: string
          created_at?: string
          detected_name?: string
          field?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      scan_detections: {
        Row: {
          created_at: string
          detected_name: string
          edited: boolean
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detected_name: string
          edited: boolean
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          detected_name?: string
          edited?: boolean
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          allergies: string[]
          dietary: string[]
          emission_factor: number
          notify_expiry: boolean
          notify_rescue: boolean
          risk_weights: NonNullable<Json>
          share_inventory_with_ai: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allergies?: string[]
          dietary?: string[]
          emission_factor?: number
          notify_expiry?: boolean
          notify_rescue?: boolean
          risk_weights?: NonNullable<Json>
          share_inventory_with_ai?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          allergies?: string[]
          dietary?: string[]
          emission_factor?: number
          notify_expiry?: boolean
          notify_rescue?: boolean
          risk_weights?: NonNullable<Json>
          share_inventory_with_ai?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      video_cache: {
        Row: {
          dish_key: string
          fetched_at: string
          results: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          dish_key: string
          fetched_at?: string
          results: NonNullable<Json>
        }
        Update: {
          dish_key?: string
          fetched_at?: string
          results?: NonNullable<Json>
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_claim: {
        Args: {
          _c: Omit<
            Database["public"]["Tables"]["rescue_claims"]["Row"],
            Database["public"]["Tables"]["rescue_claims"]["ComputedFields"]
          >
          _l: Omit<
            Database["public"]["Tables"]["rescue_listings"]["Row"],
            Database["public"]["Tables"]["rescue_listings"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      cancel_claim: {
        Args: { _claim: string }
        Returns: {
          claimant_id: string | null
          claimant_label: string | null
          created_at: string
          id: string
          is_demo: boolean
          listing_id: string
          quantity: number
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "rescue_claims"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_listing: {
        Args: { _listing: string; _qty: number }
        Returns: {
          claimant_id: string | null
          claimant_label: string | null
          created_at: string
          id: string
          is_demo: boolean
          listing_id: string
          quantity: number
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "rescue_claims"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clear_demo_workspace: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      complete_claim: {
        Args: { _claim: string }
        Returns: {
          claimant_id: string | null
          claimant_label: string | null
          created_at: string
          id: string
          is_demo: boolean
          listing_id: string
          quantity: number
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "rescue_claims"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_pickup: {
        Args: { _claim: string }
        Returns: {
          claimant_id: string | null
          claimant_label: string | null
          created_at: string
          id: string
          is_demo: boolean
          listing_id: string
          quantity: number
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "rescue_claims"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cook_recipe: { Args: { _lines: Json; _title: string }; Returns: number }
      discard_spoiled_scan: {
        Args: { _category: string; _name: string; _qty: number; _unit: string }
        Returns: undefined
      }
      has_claim_on: { Args: { _listing: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      record_item_outcome: {
        Args: { _item: string; _outcome: string; _qty: number }
        Returns: {
          category: string
          created_at: string
          daily_use: number | null
          expiry_date: string | null
          expiry_source: Database["public"]["Enums"]["expiry_source"]
          id: string
          initial_quantity: number
          is_demo: boolean
          kg_per_unit: number | null
          label_raw_text: string | null
          name: string
          notes: string | null
          price: number | null
          purchase_date: string | null
          quantity: number
          scan_confidence: number | null
          status: string
          storage: string
          sub_category: string
          unit: string
          updated_at: string
          user_id: string
          visual_condition: string
          visual_observations: string[]
        }
        SetofOptions: {
          from: "*"
          to: "food_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reset_demo_workspace: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      seed_demo_workspace: { Args: { _uid: string }; Returns: undefined }
      to_kg: {
        Args: { _per: number; _qty: number; _unit: string }
        Returns: number
      }
    }
    Enums: {
      app_role: "household" | "donor" | "recipient" | "admin"
      expiry_source: "label" | "calculated" | "estimated" | "manual"
      meal_slot: "breakfast" | "lunch" | "dinner"
      meal_status: "planned" | "cooked" | "skipped"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["household", "donor", "recipient", "admin"],
      expiry_source: ["label", "calculated", "estimated", "manual"],
      meal_slot: ["breakfast", "lunch", "dinner"],
      meal_status: ["planned", "cooked", "skipped"],
    },
  },
} as const
