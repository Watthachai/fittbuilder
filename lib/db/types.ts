// Hand-authored from supabase/migrations/0001_init.sql; regenerate with `supabase gen types typescript` once the project exists.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      fittbuilder_project_revisions: {
        Row: {
          id: string;
          project_id: string;
          sha: string;
          parent_sha: string | null;
          label: string;
          kind: string;
          target_loc: string | null;
          files: Json;
          author_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          sha: string;
          parent_sha?: string | null;
          label: string;
          kind?: string;
          target_loc?: string | null;
          files: Json;
          author_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          sha?: string;
          parent_sha?: string | null;
          label?: string;
          kind?: string;
          target_loc?: string | null;
          files?: Json;
          author_id?: string | null;
          created_at?: string;
        };
        // Every table MUST carry this — one table without it collapses the whole
        // Database type to `never` for every query in the app.
        Relationships: [];
      };
      /** Inactive tier versions; the ACTIVE one lives in projects.files (0031). */
      fittbuilder_project_versions: {
        Row: {
          project_id: string;
          key: string;
          files: Json;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          key: string;
          files: Json;
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          key?: string;
          files?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** RLS on, no policies (migration 0030) — service role only. */
      fittbuilder_partner_leads: {
        Row: {
          id: string;
          name: string;
          company: string;
          email: string;
          phone: string;
          note: string;
          source: string;
          status: "new" | "contacted" | "won" | "lost";
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          company: string;
          email: string;
          phone?: string;
          note?: string;
          source?: string;
          status?: "new" | "contacted" | "won" | "lost";
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          company?: string;
          email?: string;
          phone?: string;
          note?: string;
          source?: string;
          status?: "new" | "contacted" | "won" | "lost";
          created_at?: string;
        };
        Relationships: [];
      };
      /** RLS on, no policies (migration 0047) — /api/cases only, via the service role. */
      fittbuilder_cases: {
        Row: {
          id: string;
          number: number;
          reporter_id: string;
          project_id: string | null;
          title: string;
          kind: "preview" | "runtime" | "generation" | "ai_reply" | "other";
          status: "new" | "investigating" | "need_info" | "fixed" | "released" | "not_bug";
          context: Json;
          fixed_in: string | null;
          /** Why it happened and where, named by the team when it finishes the case (migration 0056). */
          cause: "platform_bug" | "ai_code" | "external" | "feature" | "not_issue" | null;
          area: "ai_builder" | "preview" | "documents" | "project" | "integrations" | "other" | null;
          last_reporter_at: string;
          last_team_at: string | null;
          reporter_seen_at: string;
          team_seen_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          project_id?: string | null;
          title: string;
          kind: "preview" | "runtime" | "generation" | "ai_reply" | "other";
          status?: "new" | "investigating" | "need_info" | "fixed" | "released" | "not_bug";
          context?: Json;
          fixed_in?: string | null;
          last_reporter_at?: string;
          last_team_at?: string | null;
          reporter_seen_at?: string;
          team_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          reporter_seen_at?: string;
          team_seen_at?: string | null;
        };
        Relationships: [];
      };
      /** RLS on, no policies (migration 0047). Inserting one moves its case (trigger). */
      fittbuilder_case_messages: {
        Row: {
          id: string;
          case_id: string;
          author_id: string | null;
          author_kind: "reporter" | "team";
          body: string;
          attachments: Json;
          status_to: "new" | "investigating" | "need_info" | "fixed" | "released" | "not_bug" | null;
          fixed_in: string | null;
          cause: "platform_bug" | "ai_code" | "external" | "feature" | "not_issue" | null;
          area: "ai_builder" | "preview" | "documents" | "project" | "integrations" | "other" | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          case_id: string;
          author_id?: string | null;
          author_kind: "reporter" | "team";
          body?: string;
          attachments?: Json;
          status_to?: "new" | "investigating" | "need_info" | "fixed" | "released" | "not_bug" | null;
          fixed_in?: string | null;
          cause?: "platform_bug" | "ai_code" | "external" | "feature" | "not_issue" | null;
          area?: "ai_builder" | "preview" | "documents" | "project" | "integrations" | "other" | null;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      fittbuilder_systems: {
        Row: {
          id: string;
          org_id: string;
          name: string;
          base_project_id: string;
          last_seq: number;
          last_c_seq: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          name: string;
          base_project_id: string;
          last_seq?: number;
          last_c_seq?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          last_seq?: number;
          last_c_seq?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_project_quotes: {
        Row: {
          project_id: string;
          version: string;
          payload: Json;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          version?: string;
          payload: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          version?: string;
          payload?: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** A copy of a quotation or proposal someone chose to keep (migration 0069). Only its name changes; it can be removed (0071). */
      fittbuilder_doc_editions: {
        Row: {
          id: string;
          project_id: string;
          doc_kind: string;
          version: string;
          /** Counts up per document and tier; set by the database. */
          number: number;
          label: string;
          payload: Json;
          saved_by: string | null;
          saved_by_name: string;
          saved_at: string;
        };
        Insert: {
          project_id: string;
          doc_kind: string;
          version: string;
          label?: string;
          payload: Json;
        };
        /** The name only: the database refuses any other column. */
        Update: {
          label?: string;
        };
        Relationships: [];
      };
      /** A quotation or proposal sent for approval, and the decision (migration 0063). Written only through its functions. */
      fittbuilder_doc_approvals: {
        Row: {
          id: string;
          project_id: string;
          doc_kind: string;
          version: string;
          requested_by: string;
          requested_at: string;
          approver_id: string;
          snapshot: Json;
          status: string;
          decided_by: string | null;
          decided_at: string | null;
          comment: string | null;
          /** Who checks it before the approver; null sends it straight to approval (migration 0066). */
          reviewer_id: string | null;
          /** 'review' while it waits on the reviewer, 'approve' after. */
          stage: string;
          reviewed_at: string | null;
          review_note: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /** A service credential (stored as its SHA-256) bound to one workspace (migration 0045). */
      fittbuilder_integration_bindings: {
        Row: {
          id: string;
          /** null only for a FITT_BILLING credential, which reads every project (migration 0054). */
          org_id: string | null;
          producer: string;
          token_hash: string;
          label: string;
          created_at: string;
          revoked_at: string | null;
          user_id: string | null;
          client_id: string | null;
          last_used_at: string | null;
        };
        Insert: {
          id?: string;
          org_id?: string | null;
          producer: string;
          token_hash: string;
          label?: string;
          created_at?: string;
          revoked_at?: string | null;
          user_id?: string | null;
          client_id?: string | null;
          last_used_at?: string | null;
        };
        Update: {
          revoked_at?: string | null;
          label?: string;
          last_used_at?: string | null;
        };
        Relationships: [];
      };
      /** A project's billing status, set by FITT Billing (migration 0054). No row = active. */
      fittbuilder_project_billing: {
        Row: {
          project_id: string;
          status: string;
          reason: string;
          license_key_hash: string | null;
          changed_at: string;
          changed_by: string | null;
          /** The last switch version the app said it runs (migration 0070); null when it hasn't asked since. */
          switch_version: number | null;
        };
        Insert: {
          project_id: string;
          status?: string;
          reason?: string;
          license_key_hash?: string | null;
          changed_at?: string;
          changed_by?: string | null;
          switch_version?: number | null;
        };
        Update: {
          status?: string;
          reason?: string;
          license_key_hash?: string | null;
          changed_at?: string;
          changed_by?: string | null;
          switch_version?: number | null;
        };
        Relationships: [];
      };
      /** Every billing status change (migration 0054). */
      fittbuilder_project_billing_events: {
        Row: {
          id: string;
          project_id: string;
          status: string;
          reason: string;
          binding_id: string | null;
          at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          status: string;
          reason?: string;
          binding_id?: string | null;
          at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      /** How a project is delivered: local (files) or cloud (migration 0059). No row = local. */
      fittbuilder_project_delivery: {
        Row: {
          project_id: string;
          target: string;
          admin_email: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          target?: string;
          admin_email?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          target?: string;
          admin_email?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** What Code Runner's deploy side did, in order (migration 0059). */
      fittbuilder_project_deploy_events: {
        Row: {
          id: string;
          project_id: string;
          env: string;
          stage: string;
          build_no: number | null;
          digest: string | null;
          url: string | null;
          message: string;
          binding_id: string | null;
          at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          env: string;
          stage: string;
          build_no?: number | null;
          digest?: string | null;
          url?: string | null;
          message?: string;
          binding_id?: string | null;
          at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      /** A first administrator's sealed password until it is shown once (migration 0059). */
      fittbuilder_project_initial_passwords: {
        Row: {
          project_id: string;
          env: string;
          ciphertext: string | null;
          created_at: string;
          revealed_at: string | null;
          revealed_by: string | null;
        };
        Insert: {
          project_id: string;
          env: string;
          ciphertext?: string | null;
          created_at?: string;
          revealed_at?: string | null;
          revealed_by?: string | null;
        };
        Update: {
          ciphertext?: string | null;
          created_at?: string;
          revealed_at?: string | null;
          revealed_by?: string | null;
        };
        Relationships: [];
      };
      fittbuilder_line_channels: {
        Row: {
          id: string;
          project_id: string;
          bot_user_id: string;
          bot_basic_id: string;
          bot_name: string;
          bot_picture: string | null;
          channel_secret: string;
          access_token: string;
          key_hash: string;
          connected_by: string | null;
          connected_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          bot_user_id: string;
          bot_basic_id: string;
          bot_name: string;
          bot_picture?: string | null;
          channel_secret: string;
          access_token: string;
          key_hash: string;
          connected_by?: string | null;
          connected_at?: string;
        };
        Update: {
          bot_name?: string;
          bot_picture?: string | null;
        };
        Relationships: [];
      };
      fittbuilder_line_events: {
        Row: {
          id: number;
          channel_id: string;
          event_id: string | null;
          direction: "in" | "out";
          kind: "message" | "follow" | "unfollow";
          line_user_id: string;
          text: string;
          reply_token: string | null;
          reply_used_at: string | null;
          happened_at: string;
          created_at: string;
        };
        Insert: {
          channel_id: string;
          event_id?: string | null;
          direction: "in" | "out";
          kind: "message" | "follow" | "unfollow";
          line_user_id: string;
          text?: string;
          reply_token?: string | null;
          reply_used_at?: string | null;
          happened_at: string;
          created_at?: string;
        };
        Update: {
          reply_used_at?: string | null;
        };
        Relationships: [];
      };
      fittbuilder_line_people: {
        Row: {
          channel_id: string;
          line_user_id: string;
          display_name: string;
          picture_url: string | null;
          fetched_at: string;
        };
        Insert: {
          channel_id: string;
          line_user_id: string;
          display_name: string;
          picture_url?: string | null;
          fetched_at?: string;
        };
        Update: {
          display_name?: string;
          picture_url?: string | null;
          fetched_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_integration_clients: {
        Row: {
          id: string;
          producer: string;
          name: string;
          redirect_uris: string[];
          created_at: string;
          disabled_at: string | null;
        };
        Insert: {
          id: string;
          producer: string;
          name: string;
          redirect_uris: string[];
          created_at?: string;
          disabled_at?: string | null;
        };
        Update: {
          name?: string;
          redirect_uris?: string[];
          disabled_at?: string | null;
        };
        Relationships: [];
      };
      fittbuilder_integration_codes: {
        Row: {
          code_hash: string;
          client_id: string;
          user_id: string;
          org_id: string;
          redirect_uri: string;
          code_challenge: string;
          created_at: string;
          expires_at: string;
          used_at: string | null;
        };
        Insert: {
          code_hash: string;
          client_id: string;
          user_id: string;
          org_id: string;
          redirect_uri: string;
          code_challenge: string;
          created_at?: string;
          expires_at: string;
          used_at?: string | null;
        };
        Update: {
          used_at?: string | null;
        };
        Relationships: [];
      };
      fittbuilder_user_brand: {
        Row: {
          user_id: string;
          brand: Json;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          brand: Json;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          brand?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_project_proposals: {
        Row: {
          project_id: string;
          version: string;
          payload: Json;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          version?: string;
          payload: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          version?: string;
          payload?: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      /** Snapshot behind a short share link (migration 0043). Read only via the
       *  fittbuilder_shared_demo(token) function; no select policy on the table.
       *  A project's newest one is its link, rewritten in place by
       *  fittbuilder_update_project_share (migration 0062). */
      fittbuilder_shared_demos: {
        Row: {
          token: string;
          project_id: string;
          name: string;
          files: Json;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          token: string;
          project_id: string;
          name: string;
          files: Json;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          token?: string;
          project_id?: string;
          name?: string;
          files?: Json;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_advisor_reports: {
        Row: {
          id: string;
          org_id: string;
          kind: string;
          result: Json;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          kind: string;
          result: Json;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          kind?: string;
          result?: Json;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_profiles: {
        Row: {
          id: string;
          email: string;
          name: string | null;
          avatar_url: string | null;
          plan: string;
          last_seen_changelog: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          name?: string | null;
          avatar_url?: string | null;
          plan?: string;
          last_seen_changelog?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          name?: string | null;
          avatar_url?: string | null;
          plan?: string;
          last_seen_changelog?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_orgs: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          color: string;
          icon: string;
          org_dna: Json;
          pain_radar: Json | null;
          /** Company identity printed on quotations (migration 0029). */
          brand: Json;
          /** White-label. Pinned against anon/authenticated by a trigger — an
           *  Update that sets it through the Data API is silently ignored. */
          is_partner: boolean;
          /** Document-number prefix (the "12605" in SQP12605-0002). */
          doc_code: string;
          /** Per-workspace running counter, bumped by fittbuilder_next_doc_number. */
          doc_seq: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          name?: string;
          color?: string;
          icon?: string;
          org_dna?: Json;
          pain_radar?: Json | null;
          brand?: Json;
          is_partner?: boolean;
          doc_code?: string;
          doc_seq?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          color?: string;
          icon?: string;
          org_dna?: Json;
          pain_radar?: Json | null;
          brand?: Json;
          is_partner?: boolean;
          doc_code?: string;
          doc_seq?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_projects: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          files: Json | null;
          /** Maintained by a trigger (migration 0027) so listing never reads `files`. */
          file_count: number;
          /** Which tier version projects.files currently holds (migration 0031). */
          active_version: string;
          phase: string;
          approved_phases: Json;
          history: Json;
          /** Maintained by a trigger (migration 0032); the stack itself never
           *  leaves the database — see fittbuilder_history_push/pop. */
          history_count: number;
          messages: Json;
          share_token: string | null;
          share_role: string | null;
          share_expires_at: string | null;
          skill_id: string | null;
          org_id: string | null;
          runner_last: Json | null;
          apis: Json | null;
          created_at: string;
          updated_at: string;
          system_id: string | null;
          module_seq: number | null;
          module_kind: string | null;
          crn_owned: boolean;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          name?: string;
          files?: Json | null;
          file_count?: number;
          active_version?: string;
          phase?: string;
          approved_phases?: Json;
          history?: Json;
          history_count?: number;
          messages?: Json;
          share_token?: string | null;
          share_role?: string | null;
          share_expires_at?: string | null;
          skill_id?: string | null;
          org_id?: string | null;
          runner_last?: Json | null;
          apis?: Json | null;
          created_at?: string;
          updated_at?: string;
          system_id?: string | null;
          module_seq?: number | null;
          module_kind?: string | null;
          crn_owned?: boolean;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          files?: Json | null;
          file_count?: number;
          active_version?: string;
          phase?: string;
          approved_phases?: Json;
          history?: Json;
          history_count?: number;
          messages?: Json;
          share_token?: string | null;
          share_role?: string | null;
          share_expires_at?: string | null;
          skill_id?: string | null;
          org_id?: string | null;
          runner_last?: Json | null;
          apis?: Json | null;
          created_at?: string;
          updated_at?: string;
          system_id?: string | null;
          module_seq?: number | null;
          module_kind?: string | null;
          crn_owned?: boolean;
        };
        Relationships: [];
      };
      fittbuilder_project_drafts: {
        Row: {
          project_id: string;
          files: Json;
          prompt: string;
          updated_at: string;
          updated_by: string | null;
          /** Maintained by a trigger (0036) so a list never reads `files`. */
          file_count: number;
          /** The turn ran to completion — this is finished work, not wreckage. */
          complete: boolean;
          /** The build turn this draft belongs to; null for document turns (0057). */
          turn_id: string | null;
          /** That turn's answer, parked as it ended (lib/turn-result). */
          result: Json | null;
        };
        Insert: {
          project_id: string;
          files: Json;
          prompt?: string;
          updated_at?: string;
          updated_by?: string | null;
          file_count?: number;
          complete?: boolean;
          turn_id?: string | null;
          result?: Json | null;
        };
        Update: {
          project_id?: string;
          files?: Json;
          prompt?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_project_members: {
        Row: {
          project_id: string;
          user_id: string;
          role: string;
          created_at: string;
        };
        Insert: {
          project_id: string;
          user_id: string;
          role: string;
          created_at?: string;
        };
        Update: {
          project_id?: string;
          user_id?: string;
          role?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_phase_approvals: {
        Row: {
          project_id: string;
          phase: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          project_id: string;
          phase: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          project_id?: string;
          phase?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_ai_usage: {
        Row: {
          id: string;
          user_id: string | null;
          project_id: string | null;
          kind: string;
          model: string;
          prompt_tokens: number;
          output_tokens: number;
          total_tokens: number;
          created_at: string;
          outcome: string | null;
          duration_ms: number | null;
          error: string | null;
          /** How far into the turn its browser stopped listening (0057); null if it stayed. */
          client_left_ms: number | null;
          /** How an edit turn's edits went (0058, lib/apply-edit); null on a first build. */
          edit_stats: Json | null;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          project_id?: string | null;
          kind: string;
          model: string;
          prompt_tokens?: number;
          output_tokens?: number;
          total_tokens?: number;
          created_at?: string;
          outcome?: string | null;
          duration_ms?: number | null;
          error?: string | null;
          client_left_ms?: number | null;
          edit_stats?: Json | null;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          project_id?: string | null;
          kind?: string;
          model?: string;
          prompt_tokens?: number;
          output_tokens?: number;
          total_tokens?: number;
          created_at?: string;
          outcome?: string | null;
          duration_ms?: number | null;
          error?: string | null;
        };
        Relationships: [];
      };
      fittbuilder_project_invites: {
        Row: {
          id: string;
          project_id: string;
          email: string;
          role: string;
          token: string;
          status: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          email: string;
          role: string;
          token: string;
          status?: string;
          expires_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          email?: string;
          role?: string;
          token?: string;
          status?: string;
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_skill_templates: {
        Row: {
          id: string;
          slug: string;
          name: string;
          name_en: string;
          tagline: string;
          icon: string;
          keywords: Json;
          persona: string;
          domain_knowledge: string;
          build_guidance: string;
          seed_data: string;
          apis: Json | null;
          design_hints: string | null;
          question_bank: Json;
          org_id: string | null;
          source: string;
          status: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          name_en: string;
          tagline?: string;
          icon?: string;
          keywords?: Json;
          persona?: string;
          domain_knowledge?: string;
          build_guidance?: string;
          seed_data?: string;
          apis?: Json | null;
          design_hints?: string | null;
          question_bank?: Json;
          org_id?: string | null;
          source?: string;
          status?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          name_en?: string;
          tagline?: string;
          icon?: string;
          keywords?: Json;
          persona?: string;
          domain_knowledge?: string;
          build_guidance?: string;
          seed_data?: string;
          apis?: Json | null;
          design_hints?: string | null;
          question_bank?: Json;
          org_id?: string | null;
          source?: string;
          status?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_project_chat: {
        Row: {
          id: string;
          project_id: string;
          user_id: string | null;
          author_name: string | null;
          author_avatar: string | null;
          kind: string;
          body: string;
          attachments: Json;
          reply_to: string | null;
          reply_author: string | null;
          reply_excerpt: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          user_id?: string | null;
          author_name?: string | null;
          author_avatar?: string | null;
          kind?: string;
          body?: string;
          attachments?: Json;
          reply_to?: string | null;
          reply_author?: string | null;
          reply_excerpt?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          user_id?: string | null;
          author_name?: string | null;
          author_avatar?: string | null;
          kind?: string;
          body?: string;
          attachments?: Json;
          reply_to?: string | null;
          reply_author?: string | null;
          reply_excerpt?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_chat_reactions: {
        Row: {
          message_id: string;
          project_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          message_id: string;
          project_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: {
          message_id?: string;
          project_id?: string;
          user_id?: string;
          emoji?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_org_members: {
        Row: {
          org_id: string;
          user_id: string;
          role: string;
          created_at: string;
        };
        Insert: {
          org_id: string;
          user_id: string;
          role: string;
          created_at?: string;
        };
        Update: {
          org_id?: string;
          user_id?: string;
          role?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      fittbuilder_org_invites: {
        Row: {
          id: string;
          org_id: string;
          email: string;
          role: string;
          token: string;
          status: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id: string;
          email: string;
          role: string;
          token: string;
          status?: string;
          expires_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          org_id?: string;
          email?: string;
          role?: string;
          token?: string;
          status?: string;
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      /** A company: staff by email domain, approvers for all its workspaces (migration 0065). Read-only to clients. */
      fittbuilder_companies: {
        Row: { id: string; name: string; email_domain: string | null; created_at: string };
        Insert: { id?: string; name: string; email_domain?: string | null; created_at?: string };
        Update: { id?: string; name?: string; email_domain?: string | null; created_at?: string };
        Relationships: [];
      };
      /** One company per person (migration 0065). Read-only to clients: the functions write. */
      fittbuilder_company_members: {
        Row: { user_id: string; company_id: string; role: string; created_at: string };
        Insert: { user_id: string; company_id: string; role?: string; created_at?: string };
        Update: { user_id?: string; company_id?: string; role?: string; created_at?: string };
        Relationships: [];
      };
      /** One-use links into a company, for a week (migration 0065). Admins read them. */
      fittbuilder_company_invites: {
        Row: {
          id: string;
          company_id: string;
          role: string;
          token: string;
          status: string;
          created_by: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          role: string;
          token: string;
          status?: string;
          created_by: string;
          expires_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          role?: string;
          token?: string;
          status?: string;
          created_by?: string;
          expires_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      /** Whether a person may edit a project — the same rule its RLS policies use (migration 0015). */
      fittbuilder_can_edit_project: { Args: { pid: string; uid: string }; Returns: boolean };
      /** Claim the next running document number for a workspace (migration 0041). */
      fittbuilder_next_doc_number: { Args: { oid: string }; Returns: number };
      /** Who can approve a project's documents — owner, admins, the company's approvers (migration 0065). */
      fittbuilder_project_approvers: {
        Args: { pid: string };
        Returns: { user_id: string; email: string | null; name: string | null; role: string }[];
      };
      /** Send a document for approval, through a reviewer when one is named, withdrawing the open request (0066). */
      fittbuilder_request_approval: {
        Args: { pid: string; kind: string; ver: string; approver: string; snap: Json; reviewer?: string | null };
        Returns: string;
      };
      /** My company's people with names (migration 0065). */
      fittbuilder_company_members_detailed: {
        Args: Record<string, never>;
        Returns: { user_id: string; email: string | null; name: string | null; role: string; created_at: string }[];
      };
      /** A company admin changing someone's role; the last admin stays (0065). */
      fittbuilder_set_company_role: { Args: { target: string; new_role: string }; Returns: undefined };
      /** A company admin taking someone else out (0065). */
      fittbuilder_remove_company_member: { Args: { target: string }; Returns: undefined };
      /** A company admin making a one-use, one-week link with a role (0065). */
      fittbuilder_create_company_link: {
        Args: { r: string };
        Returns: Database["public"]["Tables"]["fittbuilder_company_invites"]["Row"];
      };
      fittbuilder_revoke_company_invite: { Args: { iid: string }; Returns: undefined };
      /** Take a company link; returns the role taken (0065). */
      fittbuilder_accept_company_link: { Args: { tok: string }; Returns: string };
      /** Approve or return a request; a return needs a note (migration 0063). */
      fittbuilder_decide_approval: { Args: { aid: string; approve: boolean; note: string }; Returns: undefined };
      /** The owner or an admin approving a document as it stands (migration 0063). */
      fittbuilder_approve_now: {
        Args: { pid: string; kind: string; ver: string; snap: Json };
        Returns: string;
      };
      /** The workspace letterhead for a project's editors, or null without a workspace (migration 0044). */
      fittbuilder_project_letterhead: { Args: { pid: string }; Returns: Json };
      /** Claim the next document number for a project's workspace — gated on editing the project (0044). */
      fittbuilder_next_project_doc_number: { Args: { pid: string }; Returns: number };
      /** Apply one FITT Voice delivery atomically; {status, body} (migration 0045). Service role only. */
      fittbuilder_fittvoice_apply: { Args: { p_binding: string; p_payload: Json }; Returns: Json };
      /** Apply one FITT Voice v2 meeting delivery atomically; {status, body} (migration 0067). Service role only. */
      fittbuilder_fittvoice_apply_v2: { Args: { p_binding: string; p_payload: Json }; Returns: Json };
      /** The workspace's projects a FITT Voice sender may pick, with canWrite (migration 0067). Service role only. */
      fittbuilder_fittvoice_projects: {
        Args: {
          p_org: string;
          p_user: string;
          p_project: string | null;
          p_pattern: string | null;
          p_after_at: string | null;
          p_after_id: string | null;
          p_limit: number;
        };
        Returns: Json;
      };
      /** Set a project's billing status and record the command, in one transaction (migration 0055).
       *  No row when the project doesn't exist. Service role only. */
      fittbuilder_billing_set_status: {
        Args: { p_project: string; p_status: string; p_reason: string; p_binding: string };
        Returns: { status: string; reason: string; changed_at: string }[];
      };
      /** Add an email to the partner list or take it off, and set the owner's workspaces to match;
       *  returns how many workspaces changed (migration 0060). Service role only. */
      fittbuilder_set_partner_email: { Args: { p_email: string; p_partner: boolean; p_by: string }; Returns: number };
      /** The partner list with whether each email has signed in and how many workspaces it owns (0060). Service role only. */
      fittbuilder_partner_email_list: {
        Args: Record<string, never>;
        Returns: { email: string; added_by: string; created_at: string; has_account: boolean; workspaces: number }[];
      };
      /** Whether the signed-in account has been let in — invite-only (migration 0061). */
      fittbuilder_has_access: { Args: Record<string, never>; Returns: boolean };
      /** Whether the signed-in partner has yet to close the home page's welcome (0061). */
      fittbuilder_partner_welcome: { Args: Record<string, never>; Returns: boolean };
      /** Close that welcome for good, on every device (0061). */
      fittbuilder_partner_welcome_done: { Args: Record<string, never>; Returns: undefined };
      /** Everything FITT Voice sent into a project, oldest first, for its readers; [] otherwise (migration 0067). */
      fittbuilder_fittvoice_sources: { Args: { pid: string }; Returns: Json };
      /** Read a shared demo snapshot by token — public, {name, files} or null (migration 0043). */
      fittbuilder_shared_demo: { Args: { share_token: string }; Returns: Json };
      /** The project's share link and when its content was last set (0062). */
      fittbuilder_project_share: {
        Args: { pid: string };
        Returns: { token: string; updated_at: string }[];
      };
      /** Put this version on the project's share link; null when it has none (0062). */
      fittbuilder_update_project_share: {
        Args: { pid: string; share_name: string; share_files: Json };
        Returns: string | null;
      };
      fittbuilder_accept_invites: { Args: { uid: string; mail: string }; Returns: undefined };
      fittbuilder_accept_org_invites: { Args: { uid: string; mail: string }; Returns: undefined };
      fittbuilder_join_by_token: { Args: { tok: string; uid: string }; Returns: string | null };
      /** Push a snapshot onto the undo stack; returns the new depth. */
      fittbuilder_history_push: { Args: { pid: string; snapshot: Json }; Returns: number };
      /** Give a system's next module number of a kind ('B' or 'C'), once: its counter + 1 in one update (server only). */
      fittbuilder_system_next_seq: { Args: { sid: string; kind?: string }; Returns: number };
      /** Move a project between tier versions in one transaction; returns the
       *  files that are now active. */
      fittbuilder_switch_version: {
        Args: { pid: string; from_key: string; to_key: string; outgoing: Json };
        /** { files, shadowed } — see lib/versions.ts VersionSwitch. */
        Returns: Json;
      };
      /** Pop the newest snapshot into `files` and return it (null when empty). */
      fittbuilder_history_pop: { Args: { pid: string }; Returns: Json | null };
      fittbuilder_ai_usage_report: { Args: Record<string, never>; Returns: Json };
      fittbuilder_turn_report: { Args: { since: string }; Returns: Json };
      fittbuilder_shared_project_owners: {
        Args: Record<string, never>;
        Returns: {
          project_id: string;
          name: string | null;
          email: string | null;
        }[];
      };
      fittbuilder_project_members_detailed: {
        Args: { pid: string };
        Returns: {
          user_id: string;
          email: string | null;
          name: string | null;
          role: string;
          created_at: string;
        }[];
      };
      fittbuilder_org_members_detailed: {
        Args: { oid: string };
        Returns: {
          user_id: string;
          email: string | null;
          name: string | null;
          role: string;
          created_at: string;
        }[];
      };
      fittbuilder_my_invites: {
        Args: Record<string, never>;
        Returns: {
          kind: string;
          invite_id: string;
          entity_id: string;
          entity_name: string | null;
          role: string;
          created_at: string;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
