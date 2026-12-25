// ============================================================================
// AI Agent Learning Hub - Controller & UI Renderer
// ============================================================================

(function () {
  const curriculum = window.CURRICULUM;
  const sync = window.syncService;

  const flatLessons = [];
  for (const week of curriculum.weeks) {
    for (const lesson of week.lessons) {
      flatLessons.push({ ...lesson, weekNumber: week.weekNumber, phaseLabel: week.phaseLabel });
    }
  }

  let currentView = "roadmap";
  let currentLessonId = sync.getSnapshot().state.last_lesson_id || flatLessons[0].id;
  let noteSaveTimer = null;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function findLesson(lessonId) {
    return flatLessons.find((l) => l.id === lessonId) || flatLessons[0];
  }

  function formatTime(iso) {
    if (!iso) return "Chưa đồng bộ";
    try {
      return new Date(iso).toLocaleString("vi-VN");
    } catch {
      return iso;
    }
  }

  function switchView(viewName) {
    currentView = viewName;
    document.querySelectorAll(".view").forEach((el) => el.classList.remove("active"));
    document.querySelectorAll(".nav-tab").forEach((el) => el.classList.remove("active"));

    const viewEl = document.getElementById(`view-${viewName}`);
    const tabEl = document.querySelector(`.nav-tab[data-view="${viewName}"]`);
    if (viewEl) viewEl.classList.add("active");
    if (tabEl) tabEl.classList.add("active");

    if (viewName === "lesson") {
      renderLessonSidebar();
      renderLessonViewer();
    } else if (viewName === "architecture") {
      renderArchitectureView();
    } else {
      renderRoadmap();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openLesson(lessonId) {
    currentLessonId = lessonId;
    sync.setLastLesson(lessonId);
    const st = sync.getLessonState(lessonId);
    if (st.status === "not_started") {
      sync.updateLesson(lessonId, { status: "in_progress" });
    }
    switchView("lesson");
  }

  function computeStats(state) {
    const total = flatLessons.length;
    let completed = 0;
    let quizScores = [];

    for (const lesson of flatLessons) {
      const st = state.lessons[lesson.id];
      if (!st) continue;
      if (st.status === "completed") completed += 1;
      if (lesson.quiz && lesson.quiz.length > 0 && Object.keys(st.quiz_answers || {}).length > 0) {
        quizScores.push(Number(st.score || 0));
      }
    }

    const percent = total ? Math.round((completed / total) * 100) : 0;
    const avgScore = quizScores.length
      ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
      : null;

    return { total, completed, percent, avgScore, quizCount: quizScores.length };
  }

  function renderSyncStatus(snapshot) {
    const dot = document.getElementById("sync-dot");
    const label = document.getElementById("sync-label");
    const quickBtn = document.getElementById("btn-quick-sync");

    dot.className = "sync-dot";
    if (snapshot.user) {
      quickBtn.classList.remove("hidden");
      if (snapshot.syncStatus === "syncing") {
        dot.classList.add("syncing");
        label.textContent = "Đang đồng bộ...";
      } else if (snapshot.syncStatus === "synced") {
        dot.classList.add("synced");
        label.textContent = "Đã đồng bộ Cloud";
      } else if (snapshot.syncStatus === "error") {
        dot.classList.add("error");
        label.textContent = "Lỗi đồng bộ";
      } else {
        label.textContent = snapshot.user.email || "Đã đăng nhập";
      }
    } else {
      quickBtn.classList.add("hidden");
      label.textContent = snapshot.config.url ? "Chưa đăng nhập" : "Lưu cục bộ";
    }
  }

  function renderRoadmap() {
    const snap = sync.getSnapshot();
    const stats = computeStats(snap.state);

    document.getElementById("roadmap-title").textContent = curriculum.meta.title;
    document.getElementById("roadmap-subtitle").textContent = curriculum.meta.subtitle;

    document.getElementById("stat-percent").textContent = `${stats.percent}%`;
    document.getElementById("stat-bar").style.width = `${stats.percent}%`;
    document.getElementById("stat-completed").textContent = `${stats.completed} / ${stats.total}`;
    document.getElementById("stat-avg-score").textContent = stats.avgScore !== null ? `${stats.avgScore}/100` : "—";
    document.getElementById("stat-quiz-count").textContent =
      stats.quizCount > 0 ? `Từ ${stats.quizCount} bài đã làm quiz` : "Chưa làm quiz nào";

    const syncStateEl = document.getElementById("stat-sync-state");
    const syncTimeEl = document.getElementById("stat-sync-time");
    if (snap.user) {
      syncStateEl.textContent = snap.syncStatus === "error" ? "Lỗi Sync" : "Cloud Active";
      syncTimeEl.textContent = `Cập nhật: ${formatTime(snap.state.last_synced_at)}`;
    } else {
      syncStateEl.textContent = "Offline (Local)";
      syncTimeEl.textContent = snap.config.url ? "Bấm thiết lập để đăng nhập" : "Chưa gắn Supabase";
    }

    const resumeLesson = findLesson(snap.state.last_lesson_id || flatLessons[0].id);
    const resumeBtn = document.getElementById("btn-resume-learning");
    resumeBtn.textContent = `Tiếp tục: ${resumeLesson.title.split(":")[0]}`;
    resumeBtn.onclick = () => openLesson(resumeLesson.id);

    const weeksEl = document.getElementById("roadmap-weeks");
    weeksEl.innerHTML = curriculum.weeks
      .map((week) => {
        const doneInWeek = week.lessons.filter(
          (l) => (snap.state.lessons[l.id] || {}).status === "completed"
        ).length;
        const pct = Math.round((doneInWeek / week.lessons.length) * 100);

        const tilesHtml = week.lessons
          .map((lesson) => {
            const st = sync.getLessonState(lesson.id);
            const statusBadge =
              st.status === "completed"
                ? `<span class="badge badge-success">✓ Hoàn thành</span>`
                : st.status === "in_progress"
                ? `<span class="badge badge-warning">Đang học</span>`
                : `<span class="badge badge-neutral">Chưa học</span>`;

            const scoreText =
              lesson.quiz && lesson.quiz.length > 0 && Object.keys(st.quiz_answers || {}).length > 0
                ? `Điểm: <strong>${st.score}/100</strong>`
                : lesson.duration;

            return `
              <div class="lesson-tile ${st.status} ${lesson.type === "checkpoint" ? "checkpoint" : ""}" data-lesson-id="${lesson.id}">
                <div>
                  <div class="tile-top">
                    <span>${escapeHtml(lesson.day)}</span>
                    ${statusBadge}
                  </div>
                  <div class="tile-title">${escapeHtml(lesson.title)}</div>
                </div>
                <div class="tile-footer muted">
                  <span>${lesson.type === "checkpoint" ? "🏆 Checkpoint" : "📘 Bài học"}</span>
                  <span>${scoreText}</span>
                </div>
              </div>
            `;
          })
          .join("");

        return `
          <div class="week-card">
            <div class="week-header">
              <div>
                <span class="badge badge-accent">Tuần ${week.weekNumber} • ${escapeHtml(week.phaseLabel)}</span>
                <h2>${escapeHtml(week.title)}</h2>
                <div class="muted small">${escapeHtml(week.summary)}</div>
              </div>
              <div class="week-progress-wrap">
                <div class="small muted">Hoàn thành: <strong>${doneInWeek}/${week.lessons.length}</strong> (${pct}%)</div>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
              </div>
            </div>
            <div class="lessons-grid">${tilesHtml}</div>
          </div>
        `;
      })
      .join("");

    weeksEl.querySelectorAll(".lesson-tile").forEach((tile) => {
      tile.addEventListener("click", () => openLesson(tile.dataset.lessonId));
    });
  }

  function renderLessonSidebar() {
    const treeEl = document.getElementById("sidebar-tree");
    treeEl.innerHTML = curriculum.weeks
      .map((week) => {
        const items = week.lessons
          .map((lesson) => {
            const st = sync.getLessonState(lesson.id);
            const activeCls = lesson.id === currentLessonId ? "active" : "";
            return `
              <button class="sidebar-item ${activeCls}" data-lesson-id="${lesson.id}">
                <span class="status-dot ${st.status}"></span>
                <span>${escapeHtml(lesson.title)}</span>
              </button>
            `;
          })
          .join("");
        return `<div class="sidebar-week-title">Tuần ${week.weekNumber} • ${escapeHtml(week.phaseLabel)}</div>${items}`;
      })
      .join("");

    treeEl.querySelectorAll(".sidebar-item").forEach((btn) => {
      btn.addEventListener("click", () => openLesson(btn.dataset.lessonId));
    });
  }

  function renderLessonViewer() {
    const lesson = findLesson(currentLessonId);
    const st = sync.getLessonState(lesson.id);
    const idx = flatLessons.findIndex((l) => l.id === lesson.id);
    const prevLesson = idx > 0 ? flatLessons[idx - 1] : null;
    const nextLesson = idx < flatLessons.length - 1 ? flatLessons[idx + 1] : null;

    const isCompleted = st.status === "completed";

    const objectivesHtml = (lesson.objectives || [])
      .map((o) => `<li>${escapeHtml(o)}</li>`)
      .join("");

    const sectionsHtml = (lesson.sections || [])
      .map(
        (sec) => `
        <div class="lesson-section">
          <h3>${escapeHtml(sec.heading)}</h3>
          <p>${escapeHtml(sec.body)}</p>
        </div>
      `
      )
      .join("");

    const diagramHtml = lesson.diagram
      ? `
        <div class="diagram-box">
          <div class="diagram-title">🧭 ${escapeHtml(lesson.diagram.title)}</div>
          <div class="diagram-steps">
            ${lesson.diagram.steps
              .map(
                (s) => `
                <div class="diagram-step">
                  <div class="diagram-step-label">${escapeHtml(s.label)}</div>
                  <div class="muted">${escapeHtml(s.detail)}</div>
                </div>
              `
              )
              .join("")}
          </div>
        </div>
      `
      : "";

    const codeHtml = lesson.code
      ? `
        <div class="code-card">
          <div class="code-header">
            <span>💻 ${escapeHtml(lesson.code.filename)} (${escapeHtml(lesson.code.language)})</span>
            <button class="btn btn-secondary btn-sm" id="btn-copy-code">Copy code</button>
          </div>
          <pre><code>${escapeHtml(lesson.code.snippet)}</code></pre>
        </div>
      `
      : "";

    const quizHtml =
      lesson.quiz && lesson.quiz.length > 0
        ? `
        <div class="interactive-block">
          <h3>📝 Kiểm tra nhanh (Quiz)</h3>
          <p class="muted small">Chọn đáp án đúng rồi bấm <strong>Chấm điểm Quiz</strong> để lưu điểm vào tiến độ.</p>
          ${lesson.quiz
            .map((q, qIdx) => {
              const savedAns = (st.quiz_answers || {})[q.id];
              const optionsHtml = q.options
                .map(
                  (opt, optIdx) => `
                  <label class="quiz-option">
                    <input type="radio" name="quiz-${q.id}" value="${optIdx}" ${
                    savedAns === optIdx ? "checked" : ""
                  } />
                    <span>${escapeHtml(opt)}</span>
                  </label>
                `
                )
                .join("");

              let feedbackHtml = "";
              if (typeof savedAns === "number") {
                const ok = savedAns === q.correctIndex;
                feedbackHtml = `
                  <div class="quiz-feedback ${ok ? "ok" : "bad"}">
                    <strong>${ok ? "✓ Chính xác!" : "✕ Chưa đúng."}</strong> ${escapeHtml(q.explanation)}
                  </div>
                `;
              }

              return `
                <div class="quiz-question" data-qid="${q.id}">
                  <div><strong>Câu ${qIdx + 1}:</strong> ${escapeHtml(q.question)}</div>
                  ${optionsHtml}
                  ${feedbackHtml}
                </div>
              `;
            })
            .join("")}
          <div style="margin-top:14px; display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <button class="btn btn-primary" id="btn-grade-quiz">Chấm điểm Quiz</button>
            <span class="muted small" id="quiz-score-summary">
              ${Object.keys(st.quiz_answers || {}).length > 0 ? `Điểm hiện tại: <strong>${st.score}/100</strong>` : ""}
            </span>
          </div>
        </div>
      `
        : "";

    const labHtml = `
      <div class="interactive-block">
        <h3>🛠️ Bài tập Thực hành (Hands-on Lab)</h3>
        <div>
          ${(lesson.lab || [])
            .map((item, i) => {
              const checked = Boolean((st.lab_checklist || {})[String(i)]);
              return `
                <label class="lab-item">
                  <input type="checkbox" class="lab-checkbox" data-lab-idx="${i}" ${checked ? "checked" : ""} />
                  <span>${escapeHtml(item)}</span>
                </label>
              `;
            })
            .join("")}
        </div>
        <div class="form-group" style="margin-top:14px;">
          <label for="lesson-note">Bài làm / Ghi chú code của bạn (tự động lưu & đồng bộ):</label>
          <textarea id="lesson-note" placeholder="Dán câu trả lời, đoạn code Python hoặc link repo GitHub của bạn tại đây...">${escapeHtml(
            st.submission_note || ""
          )}</textarea>
          <div class="muted small" id="note-save-hint" style="margin-top:4px;">Tự lưu sau khi ngừng gõ.</div>
        </div>
      </div>
    `;

    const contentEl = document.getElementById("lesson-content");
    contentEl.innerHTML = `
      <div class="lesson-header">
        <div class="lesson-meta-row">
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <span class="badge badge-accent">Tuần ${lesson.weekNumber} • ${escapeHtml(lesson.day)}</span>
            <span class="badge badge-neutral">⏱ ${escapeHtml(lesson.duration)}</span>
            <span class="badge ${isCompleted ? "badge-success" : "badge-warning"}">
              ${isCompleted ? "✓ Đã hoàn thành" : "Đang học"}
            </span>
          </div>
          <button class="btn ${isCompleted ? "btn-secondary" : "btn-success"} btn-sm" id="btn-toggle-complete">
            ${isCompleted ? "Đánh dấu chưa xong" : "✓ Hoàn thành bài này"}
          </button>
        </div>
        <h1>${escapeHtml(lesson.title)}</h1>
        <p class="muted">${escapeHtml(lesson.summary)}</p>
      </div>

      <div class="objectives-box">
        <strong>🎯 Mục tiêu bài học</strong>
        <ul>${objectivesHtml}</ul>
      </div>

      ${sectionsHtml}
      ${diagramHtml}
      ${codeHtml}
      ${quizHtml}
      ${labHtml}

      <div class="lesson-footer-nav">
        <button class="btn btn-secondary" id="btn-prev-lesson" ${!prevLesson ? "disabled" : ""}>
          ← ${prevLesson ? escapeHtml(prevLesson.title.split(":")[0]) : "Đầu khóa"}
        </button>
        <button class="btn btn-primary" id="btn-next-lesson" ${!nextLesson ? "disabled" : ""}>
          ${nextLesson ? `Bài tiếp: ${escapeHtml(nextLesson.title.split(":")[0])} →` : "Đã đến bài cuối 🎉"}
        </button>
      </div>
    `;

    // Gắn sự kiện trong Lesson Viewer
    const copyBtn = document.getElementById("btn-copy-code");
    if (copyBtn && lesson.code) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(lesson.code.snippet);
          copyBtn.textContent = "Đã copy ✓";
          setTimeout(() => (copyBtn.textContent = "Copy code"), 1500);
        } catch {
          copyBtn.textContent = "Hãy bôi đen để copy";
        }
      });
    }

    const toggleCompleteBtn = document.getElementById("btn-toggle-complete");
    toggleCompleteBtn.addEventListener("click", () => {
      sync.updateLesson(lesson.id, {
        status: isCompleted ? "in_progress" : "completed"
      });
      renderLessonSidebar();
      renderLessonViewer();
    });

    const gradeBtn = document.getElementById("btn-grade-quiz");
    if (gradeBtn) {
      gradeBtn.addEventListener("click", () => {
        const answers = { ...(sync.getLessonState(lesson.id).quiz_answers || {}) };
        let correct = 0;
        for (const q of lesson.quiz) {
          const picked = contentEl.querySelector(`input[name="quiz-${q.id}"]:checked`);
          if (picked) {
            const val = Number(picked.value);
            answers[q.id] = val;
            if (val === q.correctIndex) correct += 1;
          }
        }
        const score = Math.round((correct / lesson.quiz.length) * 100);
        sync.updateLesson(lesson.id, {
          quiz_answers: answers,
          score
        });
        renderLessonViewer();
      });
    }

    contentEl.querySelectorAll(".lab-checkbox").forEach((cb) => {
      cb.addEventListener("change", () => {
        const latest = sync.getLessonState(lesson.id);
        const nextChecklist = { ...(latest.lab_checklist || {}), [cb.dataset.labIdx]: cb.checked };
        sync.updateLesson(lesson.id, { lab_checklist: nextChecklist });
      });
    });

    const noteEl = document.getElementById("lesson-note");
    const noteHint = document.getElementById("note-save-hint");
    noteEl.addEventListener("input", () => {
      noteHint.textContent = "Đang lưu...";
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(() => {
        sync.updateLesson(lesson.id, { submission_note: noteEl.value });
        noteHint.textContent = "Đã lưu cục bộ (và đẩy lên Cloud nếu đã đăng nhập).";
      }, 450);
    });

    if (prevLesson) {
      document.getElementById("btn-prev-lesson").addEventListener("click", () => openLesson(prevLesson.id));
    }
    if (nextLesson) {
      document.getElementById("btn-next-lesson").addEventListener("click", () => openLesson(nextLesson.id));
    }
  }

  function renderArchitectureView() {
    document.getElementById("json-preview").textContent = sync.exportJson();
  }

  function openSyncModal() {
    document.getElementById("sync-modal").classList.remove("hidden");
    refreshSyncModal();
  }

  function closeSyncModal() {
    document.getElementById("sync-modal").classList.add("hidden");
  }

  function showModalAlert(msg, type = "info") {
    const el = document.getElementById("sync-alert");
    if (!msg) {
      el.classList.add("hidden");
      return;
    }
    el.className = `alert ${type === "error" ? "error" : type === "ok" ? "ok" : ""}`;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function refreshSyncModal() {
    const snap = sync.getSnapshot();
    const signedInBox = document.getElementById("auth-signed-in");
    const signedOutBox = document.getElementById("auth-signed-out");

    document.getElementById("input-sb-url").value = snap.config.url || "";
    document.getElementById("input-sb-key").value = snap.config.anonKey || "";
    document.getElementById("config-source-label").textContent = snap.config.url
      ? snap.config.fromConfigFile
        ? "Từ js/config.js"
        : "Nhập trên trình duyệt"
      : "Chưa cấu hình";

    if (snap.user) {
      signedInBox.classList.remove("hidden");
      signedOutBox.classList.add("hidden");
      document.getElementById("user-email-display").textContent = snap.user.email || snap.user.id;
      document.getElementById("user-last-sync").textContent = `Đồng bộ lần cuối: ${formatTime(
        snap.state.last_synced_at
      )}`;
      document.getElementById("input-display-name").value = snap.state.profile.display_name || "";
    } else {
      signedInBox.classList.add("hidden");
      signedOutBox.classList.remove("hidden");
    }

    if (snap.lastError) {
      showModalAlert(`Lỗi đồng bộ: ${snap.lastError}`, "error");
    }
  }

  // Khởi tạo sự kiện toàn cục
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });

  document.getElementById("btn-home").addEventListener("click", () => switchView("roadmap"));
  document.getElementById("btn-open-sync").addEventListener("click", openSyncModal);
  document.getElementById("btn-open-sync-hero").addEventListener("click", openSyncModal);
  document.getElementById("btn-close-sync").addEventListener("click", closeSyncModal);

  document.getElementById("sync-modal").addEventListener("click", (e) => {
    if (e.target.id === "sync-modal") closeSyncModal();
  });

  document.getElementById("btn-quick-sync").addEventListener("click", async () => {
    const res = await sync.syncNow();
    if (res.ok && currentView === "lesson") {
      renderLessonSidebar();
      renderLessonViewer();
    }
  });

  document.getElementById("btn-toggle-sidebar").addEventListener("click", () => {
    const sb = document.getElementById("lesson-sidebar");
    sb.classList.toggle("collapsed");
    document.getElementById("btn-toggle-sidebar").textContent = sb.classList.contains("collapsed")
      ? "Mở mục lục"
      : "Thu gọn";
  });

  // Auth & Supabase modal actions
  document.getElementById("btn-save-sb-config").addEventListener("click", () => {
    const url = document.getElementById("input-sb-url").value;
    const key = document.getElementById("input-sb-key").value;
    sync.setSupabaseOverride(url, key);
    showModalAlert("Đã lưu cấu hình Supabase trên trình duyệt này.", "ok");
    refreshSyncModal();
  });

  document.getElementById("btn-google-login").addEventListener("click", async () => {
    showModalAlert("Đang chuyển hướng sang Google...");
    const { error } = await sync.signInWithGoogle();
    if (error) showModalAlert(error.message, "error");
  });

  document.getElementById("btn-email-login").addEventListener("click", async () => {
    const email = document.getElementById("input-auth-email").value.trim();
    const password = document.getElementById("input-auth-password").value;
    if (!email || !password) return showModalAlert("Vui lòng nhập đủ Email và Mật khẩu.", "error");
    const { error } = await sync.signInWithEmail(email, password);
    if (error) return showModalAlert(error.message, "error");
    showModalAlert("Đăng nhập thành công! Đang đồng bộ tiến độ...", "ok");
  });

  document.getElementById("btn-email-signup").addEventListener("click", async () => {
    const email = document.getElementById("input-auth-email").value.trim();
    const password = document.getElementById("input-auth-password").value;
    if (!email || password.length < 6) {
      return showModalAlert("Nhập Email hợp lệ và mật khẩu tối thiểu 6 ký tự.", "error");
    }
    const { error } = await sync.signUpWithEmail(email, password);
    if (error) return showModalAlert(error.message, "error");
    showModalAlert("Đăng ký thành công! Kiểm tra email xác nhận (nếu bật Confirm Email) hoặc bấm Đăng nhập.", "ok");
  });

  document.getElementById("btn-sign-out").addEventListener("click", async () => {
    await sync.signOut();
    showModalAlert("Đã đăng xuất.", "ok");
    refreshSyncModal();
  });

  document.getElementById("btn-modal-sync-now").addEventListener("click", async () => {
    const res = await sync.syncNow();
    if (res.ok) {
      showModalAlert(`Đồng bộ xong (Đẩy: ${res.pushed}, Kéo: ${res.pulled}).`, "ok");
      if (currentView === "lesson") {
        renderLessonSidebar();
        renderLessonViewer();
      }
    } else {
      showModalAlert(res.reason || "Đồng bộ thất bại", "error");
    }
    refreshSyncModal();
  });

  document.getElementById("btn-save-profile").addEventListener("click", () => {
    const name = document.getElementById("input-display-name").value.trim();
    if (name) {
      sync.updateProfile({ display_name: name });
      showModalAlert("Đã lưu hồ sơ và hẹn giờ đồng bộ.", "ok");
    }
  });

  // Backup Export / Import
  document.getElementById("btn-export-json").addEventListener("click", () => {
    const blob = new Blob([sync.exportJson()], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ai-agent-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("input-import-json").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      sync.importJson(text);
      renderArchitectureView();
      alert("Khôi phục tiến độ từ file JSON thành công!");
    } catch (err) {
      alert(`Không thể nhập file: ${err.message}`);
    }
  });

  // Lắng nghe thay đổi từ Sync Engine để tự cập nhật UI khi kéo xong từ Cloud
  sync.subscribe((snapshot) => {
    renderSyncStatus(snapshot);
    if (currentView === "roadmap") renderRoadmap();
    else if (currentView === "architecture") renderArchitectureView();
    if (!document.getElementById("sync-modal").classList.contains("hidden")) {
      refreshSyncModal();
    }
  });

  // Render lần đầu
  renderSyncStatus(sync.getSnapshot());
  renderRoadmap();
})();
