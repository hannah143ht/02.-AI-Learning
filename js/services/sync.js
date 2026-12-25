// ============================================================================
// AI Agent Learning Hub - Storage & Supabase Cross-Device Sync Engine
// Chiến lược: Offline-first (localStorage) + Last-Write-Wins Sync qua Supabase
// ============================================================================

(function () {
  const STORAGE_KEY = (window.APP_CONFIG && window.APP_CONFIG.STORAGE_KEY) || "ai_agent_hub_state_v1";

  function nowIso() {
    return new Date().toISOString();
  }

  function createDefaultState() {
    return {
      profile: {
        display_name: "Học viên AI Agent",
        daily_hours: 4,
        updated_at: null
      },
      lessons: {},
      last_lesson_id: "w1-l1",
      last_synced_at: null,
      supabase_override: {
        url: "",
        anonKey: ""
      }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return {
        ...createDefaultState(),
        ...parsed,
        profile: { ...createDefaultState().profile, ...(parsed.profile || {}) },
        lessons: parsed.lessons || {},
        supabase_override: { ...createDefaultState().supabase_override, ...(parsed.supabase_override || {}) }
      };
    } catch (err) {
      console.warn("Không đọc được localStorage, khởi tạo state mới:", err);
      return createDefaultState();
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  class SyncService {
    constructor() {
      this.state = loadState();
      this.client = null;
      this.user = null;
      this.syncStatus = "local"; // 'local' | 'syncing' | 'synced' | 'error'
      this.lastError = "";
      this.listeners = new Set();
      this.debounceTimer = null;
      this.initClient();
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit() {
      for (const fn of this.listeners) {
        try {
          fn(this.getSnapshot());
        } catch (e) {
          console.error("Sync listener error:", e);
        }
      }
    }

    getEffectiveConfig() {
      const cfg = window.APP_CONFIG || {};
      const ov = this.state.supabase_override || {};
      return {
        url: (ov.url || cfg.SUPABASE_URL || "").trim(),
        anonKey: (ov.anonKey || cfg.SUPABASE_ANON_KEY || "").trim(),
        fromConfigFile: Boolean((cfg.SUPABASE_URL || "").trim() && (cfg.SUPABASE_ANON_KEY || "").trim())
      };
    }

    initClient() {
      const { url, anonKey } = this.getEffectiveConfig();
      if (!url || !anonKey) {
        this.client = null;
        this.user = null;
        this.syncStatus = "local";
        this.lastError = "";
        this.emit();
        return false;
      }

      if (!window.supabase || !window.supabase.createClient) {
        this.client = null;
        this.user = null;
        this.syncStatus = "error";
        this.lastError = "Không tải được thư viện Supabase JS từ CDN (kiểm tra kết nối mạng hoặc trình chặn quảng cáo).";
        this.emit();
        return false;
      }

      try {
        this.client = window.supabase.createClient(url, anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });

        this.client.auth.getSession().then(({ data }) => {
          this.user = data && data.session ? data.session.user : null;
          if (this.user) {
            this.syncNow();
          } else {
            this.syncStatus = "local";
            this.emit();
          }
        });

        this.client.auth.onAuthStateChange((_event, session) => {
          const nextUser = session ? session.user : null;
          const changed = (nextUser && nextUser.id) !== (this.user && this.user.id);
          this.user = nextUser;
          if (this.user && changed) {
            this.syncNow();
          } else if (!this.user) {
            this.syncStatus = "local";
            this.emit();
          }
        });
        return true;
      } catch (err) {
        this.lastError = err.message || "Lỗi khởi tạo Supabase client";
        this.syncStatus = "error";
        this.emit();
        return false;
      }
    }

    setSupabaseOverride(url, anonKey) {
      this.state.supabase_override = {
        url: (url || "").trim(),
        anonKey: (anonKey || "").trim()
      };
      saveState(this.state);
      this.initClient();
    }

    getSnapshot() {
      return {
        state: this.state,
        user: this.user,
        syncStatus: this.syncStatus,
        lastError: this.lastError,
        config: this.getEffectiveConfig()
      };
    }

    getLessonState(lessonId) {
      return (
        this.state.lessons[lessonId] || {
          status: "not_started",
          score: 0,
          quiz_answers: {},
          lab_checklist: {},
          submission_note: "",
          completed_at: null,
          updated_at: null
        }
      );
    }

    setLastLesson(lessonId) {
      this.state.last_lesson_id = lessonId;
      saveState(this.state);
    }

    updateProfile(patch) {
      this.state.profile = {
        ...this.state.profile,
        ...patch,
        updated_at: nowIso()
      };
      saveState(this.state);
      this.emit();
      this.scheduleSync();
    }

    updateLesson(lessonId, patch) {
      const current = this.getLessonState(lessonId);
      const nextStatus = patch.status || (current.status === "not_started" ? "in_progress" : current.status);
      const nextCompletedAt =
        nextStatus === "completed"
          ? current.completed_at || nowIso()
          : nextStatus === "not_started"
          ? null
          : current.completed_at;

      this.state.lessons[lessonId] = {
        ...current,
        ...patch,
        status: nextStatus,
        completed_at: nextCompletedAt,
        updated_at: nowIso()
      };
      this.state.last_lesson_id = lessonId;
      saveState(this.state);
      this.emit();
      this.scheduleSync();
    }

    scheduleSync() {
      if (!this.client || !this.user) return;
      clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => {
        this.syncNow();
      }, 1200);
    }

    async syncNow() {
      if (!this.client || !this.user) {
        this.syncStatus = "local";
        this.emit();
        return { ok: false, reason: "Chưa đăng nhập Supabase" };
      }

      this.syncStatus = "syncing";
      this.lastError = "";
      this.emit();

      try {
        const userId = this.user.id;

        // 1. Đồng bộ Profile (Last-Write-Wins)
        const { data: remoteProfile, error: profErr } = await this.client
          .from("profiles")
          .select("*")
          .eq("id", userId)
          .maybeSingle();

        if (profErr) throw profErr;

        const localProfTime = this.state.profile.updated_at ? Date.parse(this.state.profile.updated_at) : 0;
        const remoteProfTime = remoteProfile && remoteProfile.updated_at ? Date.parse(remoteProfile.updated_at) : 0;

        if (!remoteProfile || localProfTime > remoteProfTime) {
          const { error: upsertProfErr } = await this.client.from("profiles").upsert({
            id: userId,
            display_name: this.state.profile.display_name || this.user.email || "Học viên AI Agent",
            daily_hours: this.state.profile.daily_hours || 4,
            updated_at: this.state.profile.updated_at || nowIso()
          });
          if (upsertProfErr) throw upsertProfErr;
        } else if (remoteProfTime > localProfTime) {
          this.state.profile = {
            display_name: remoteProfile.display_name,
            daily_hours: remoteProfile.daily_hours,
            updated_at: remoteProfile.updated_at
          };
        }

        // 2. Kéo toàn bộ lesson_progress từ cloud
        const { data: remoteRows, error: fetchErr } = await this.client
          .from("lesson_progress")
          .select("*")
          .eq("user_id", userId);

        if (fetchErr) throw fetchErr;

        const remoteMap = {};
        for (const row of remoteRows || []) {
          remoteMap[row.lesson_id] = row;
        }

        const toPush = [];
        const allIds = new Set([
          ...Object.keys(this.state.lessons || {}),
          ...Object.keys(remoteMap)
        ]);

        // 3. Hợp nhất theo updated_at mới nhất (Last-Write-Wins per lesson)
        for (const lessonId of allIds) {
          const local = this.state.lessons[lessonId];
          const remote = remoteMap[lessonId];

          const localTime = local && local.updated_at ? Date.parse(local.updated_at) : 0;
          const remoteTime = remote && remote.updated_at ? Date.parse(remote.updated_at) : 0;

          if (local && (!remote || localTime > remoteTime)) {
            toPush.push({
              user_id: userId,
              lesson_id: lessonId,
              status: local.status || "not_started",
              score: Number(local.score || 0),
              quiz_answers: local.quiz_answers || {},
              lab_checklist: local.lab_checklist || {},
              submission_note: local.submission_note || "",
              completed_at: local.completed_at || null,
              updated_at: local.updated_at || nowIso()
            });
          } else if (remote && (!local || remoteTime >= localTime)) {
            this.state.lessons[lessonId] = {
              status: remote.status,
              score: Number(remote.score || 0),
              quiz_answers: remote.quiz_answers || {},
              lab_checklist: remote.lab_checklist || {},
              submission_note: remote.submission_note || "",
              completed_at: remote.completed_at || null,
              updated_at: remote.updated_at
            };
          }
        }

        // 4. Đẩy các bản ghi local mới hơn lên Supabase
        if (toPush.length > 0) {
          const { error: upsertErr } = await this.client
            .from("lesson_progress")
            .upsert(toPush, { onConflict: "user_id,lesson_id" });
          if (upsertErr) throw upsertErr;
        }

        this.state.last_synced_at = nowIso();
        saveState(this.state);
        this.syncStatus = "synced";
        this.emit();
        return { ok: true, pushed: toPush.length, pulled: (remoteRows || []).length };
      } catch (err) {
        console.error("Sync failed:", err);
        this.lastError = err.message || "Không thể đồng bộ với Supabase";
        this.syncStatus = "error";
        this.emit();
        return { ok: false, reason: this.lastError };
      }
    }

    _requireReadyClient() {
      const { url, anonKey } = this.getEffectiveConfig();
      if (!url || !anonKey) {
        return "Chưa cấu hình Supabase URL & Anon/Publishable Key. Hãy tải lại trang (Ctrl+F5) sau khi sửa js/config.js hoặc nhập ở mục Cấu hình bên dưới.";
      }
      if (!window.supabase || !window.supabase.createClient) {
        return "Không tải được Supabase JS SDK từ CDN (kiểm tra mạng hoặc AdBlock).";
      }
      if (!this.client) {
        this.initClient();
      }
      return this.client ? null : (this.lastError || "Không khởi tạo được Supabase client.");
    }

    async signInWithGoogle() {
      const errMsg = this._requireReadyClient();
      if (errMsg) return { error: { message: errMsg } };
      const redirectTo = window.location.origin + window.location.pathname;
      return this.client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo }
      });
    }

    async signInWithEmail(email, password) {
      const errMsg = this._requireReadyClient();
      if (errMsg) return { error: { message: errMsg } };
      return this.client.auth.signInWithPassword({ email, password });
    }

    async signUpWithEmail(email, password) {
      const errMsg = this._requireReadyClient();
      if (errMsg) return { error: { message: errMsg } };
      return this.client.auth.signUp({ email, password });
    }

    async signOut() {
      if (!this.client) return;
      await this.client.auth.signOut();
      this.user = null;
      this.syncStatus = "local";
      this.emit();
    }

    exportJson() {
      const payload = {
        exported_at: nowIso(),
        version: (window.APP_CONFIG && window.APP_CONFIG.APP_VERSION) || "1.0.0",
        profile: this.state.profile,
        lessons: this.state.lessons
      };
      return JSON.stringify(payload, null, 2);
    }

    importJson(rawText) {
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed.lessons !== "object") {
        throw new Error("File JSON không đúng định dạng sao lưu.");
      }
      if (parsed.profile) {
        this.state.profile = { ...this.state.profile, ...parsed.profile, updated_at: nowIso() };
      }
      for (const [lessonId, item] of Object.entries(parsed.lessons)) {
        this.state.lessons[lessonId] = {
          ...this.getLessonState(lessonId),
          ...item,
          updated_at: item.updated_at || nowIso()
        };
      }
      saveState(this.state);
      this.emit();
      this.scheduleSync();
    }
  }

  window.syncService = new SyncService();

  // Tự đồng bộ khi người dùng quay lại tab trên điện thoại/máy tính
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && window.syncService && window.syncService.user) {
      window.syncService.syncNow();
    }
  });
})();
