(function () {
  'use strict';

  const DOMAIN_META = {
    politics: { code: 'SEC.01 // POLITICS', watermark: '政' },
    law: { code: 'SEC.02 // LAW', watermark: '法' },
    economics: { code: 'SEC.03 // ECONOMY', watermark: '經' },
    society: { code: 'SEC.04 // SOCIETY', watermark: '社' }
  };

  const state = {
    curriculum: null,
    articlesPayload: null,
    activeView: 'feed',
    activeTrack: 'required',
    activeDomain: 'all',
    activeChapter: 'all',
    activeSource: 'all',
    activeWeek: 'all',
    searchQuery: '',
    activeIndexTab: 'politics'
  };

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2400);
  }

  /* Theme Handling (Default: Urban Night Dark Mode) */
  function applyTheme(theme) {
    const mode = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', mode);
    try {
      localStorage.setItem('dozecivics-theme-v2', mode);
    } catch (_) {}
    const icon = $('themeIcon');
    const label = $('themeLabel');
    if (icon && label) {
      icon.textContent = mode === 'dark' ? '☀️' : '🌙';
      label.textContent = mode === 'dark' ? '淺色模式' : '深色模式';
    }
  }

  function initTheme() {
    let saved = 'dark';
    try {
      saved = localStorage.getItem('dozecivics-theme-v2') || 'dark';
    } catch (_) {}
    applyTheme(saved);
  }

  function getDomainMap() {
    const map = {};
    (state.curriculum?.domains || []).forEach((d) => {
      map[d.id] = d;
    });
    return map;
  }

  function getChapterMap() {
    const map = {};
    (state.curriculum?.chapters || []).forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }

  function getTrackObj(trackId) {
    return (state.curriculum?.tracks || []).find((t) => t.id === trackId) || null;
  }

  async function loadData() {
    if (window.__CIVICS_DATA__) {
      state.curriculum = window.__CIVICS_DATA__.curriculum;
      state.articlesPayload = window.__CIVICS_DATA__.articlesPayload;
    }

    if (window.location.protocol.startsWith('http')) {
      try {
        const bust = `?t=${Date.now()}`;
        const [cRes, aRes] = await Promise.all([
          fetch(`data/curriculum.json${bust}`, { cache: 'no-store' }),
          fetch(`data/articles.json${bust}`, { cache: 'no-store' })
        ]);
        if (cRes.ok && aRes.ok) {
          state.curriculum = await cRes.json();
          state.articlesPayload = await aRes.json();
        }
      } catch (err) {
        console.info('Using bundled site-data.js fallback:', err);
      }
    }
  }

  function getArticlesForTrack(trackId) {
    const target = trackId || state.activeTrack;
    const all = state.articlesPayload?.articles || [];
    return all.filter((a) => (a.track || 'required') === target);
  }

  function getChaptersForTrack(trackId) {
    const target = trackId || state.activeTrack;
    return (state.curriculum?.chapters || []).filter((c) => (c.track || 'required') === target);
  }

  function renderTrackPortal() {
    document.documentElement.setAttribute('data-track', state.activeTrack);
    const tracks = state.curriculum?.tracks || [];

    $('trackTabs').innerHTML = tracks
      .map((t) => {
        const isActive = state.activeTrack === t.id;
        return `
          <button
            class="portal-card ${isActive ? 'active' : 'is-inactive'}"
            data-track="${t.id}"
            aria-pressed="${isActive}"
          >
            <div class="portal-card-left">
              <span class="portal-code">${escapeHtml(t.code)}</span>
              <h2 class="portal-title">${escapeHtml(t.name)}</h2>
              <p class="portal-desc">${escapeHtml(t.tagline)}</p>
            </div>
            <div class="portal-card-right">
              <span class="portal-status-pill">${isActive ? '● 目前所在專區' : '點擊切換進入 →'}</span>
            </div>
          </button>
        `;
      })
      .join('');

    $('trackTabs').querySelectorAll('.portal-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTrack = btn.dataset.track;
        if (nextTrack === state.activeTrack) return;
        state.activeTrack = nextTrack;
        state.activeDomain = 'all';
        state.activeChapter = 'all';
        state.activeSource = 'all';
        state.activeWeek = 'all';
        state.searchQuery = '';
        $('searchInput').value = '';
        renderAll();
        showToast(nextTrack === 'elective' ? '已進入「選修進階專區」' : '已切換回「必修基礎專區」');
      });
    });
  }

  function renderHeroAndStats() {
    const track = getTrackObj(state.activeTrack);
    const trackArticles = getArticlesForTrack();

    if (track) {
      $('heroKicker').textContent = track.heroKicker;
      $('heroHeadlineTop').textContent = track.heroHeadlineTop;
      $('heroHeadlineAccent').textContent = track.heroHeadlineAccent;
    }

    const isElective = state.activeTrack === 'elective';
    const manifestoEl = $('mastheadManifesto');
    if (manifestoEl) {
      manifestoEl.innerHTML = isElective
        ? `
          <p class="manifesto-lead">走進深水區，才看得見社會真正的樣貌。</p>
          <p class="masthead-lead">
            會點進這裡的你，多半是正在備戰的分科戰士。選修的內容確實比必修更難，也更抽象。從央行利率、總經波動、憲法訴訟，到階級流動與大國博弈，每一個概念都不再只有單純的標準答案，而是交織著利益、權力與代價的真實拉鋸。
          </p>
          <p class="masthead-lead">
            但正因為它夠深，也才最貼近這個社會真實運作的樣子。每週把最硬核的選修概念，放回正在發生的社會現場拆解，讓你不只為了拿分而背誦，而是真正看懂這套世界運作的底層邏輯。
          </p>
          <p class="manifesto-closer">
            <span class="closer-sub">這不只是一場分科的硬仗。</span>
            <span class="closer-mark">讀懂選修，也讀懂真實世界。</span>
          </p>
        `
        : `
          <p class="manifesto-lead">讀懂這個世界，從關注時事開始。</p>
          <p class="masthead-lead">
            課本裡的概念不是為了考試而存在，新聞裡的爭吵也不是別人的熱鬧。<br />
            每週從獨立與國際媒體挑出最值得追的社會時事，剝開標題表象，直指背後運作的規則。有朝一日你會發現，那些吵翻天的社會議題早已與我們息息相關。更重要的是，背後的劇本，或許你其實早就學過。
          </p>
          <p class="manifesto-closer">
            <span class="closer-sub">別只當滑過新聞的局外人。</span>
            <span class="closer-mark">學好公民，也成為公民。</span>
          </p>
        `;
    }

    $('trackHint').textContent = isElective
      ? '目前位於「選修進階專區」：聚焦總經貨幣、釋憲法理、國際局勢與社會階層，適合高三與分科深度思辨。'
      : '目前位於「必修基礎專區」：從日常新聞拆解公民核心概念，適合高一高二與學測打底。';

    $('sectorHeading').textContent = isElective ? '選修四大構面，深度拆解' : '先選現場，再看門道';
    $('archiveHeading').textContent = isElective ? '選修事件存檔庫' : '歷週與經典事件存檔庫';
    $('indexHeading').textContent = isElective
      ? '選修進階核心議題索引（跨版本通用）'
      : '必修基礎核心議題索引（跨版本通用）';

    const latest = trackArticles.find((a) => a.isCurrentWeek);
    if (latest?.weekLabel) {
      const cleanWeek = String(latest.weekLabel).replace(/^選修精選｜/, '');
      $('tickerMeta').textContent = `${cleanWeek} // ${isElective ? 'ELECTIVE DESK' : 'WEEKLY BRIEFING'}`;
    }
    $('lastUpdatedTag').textContent = `UPDATED ${state.articlesPayload?.lastUpdated || '2026-12-28'}`;
  }

  function renderDomainBlocks() {
    const domains = state.curriculum?.domains || [];
    const trackArticles = getArticlesForTrack();
    const isElective = state.activeTrack === 'elective';
    const counts = {};
    trackArticles.forEach((a) => {
      counts[a.domain] = (counts[a.domain] || 0) + 1;
    });

    $('resetDomainBtn').classList.toggle('hidden', state.activeDomain === 'all');

    $('domainGrid').innerHTML = domains
      .map((d) => {
        const isSelected = state.activeDomain === d.id;
        const isDimmed = state.activeDomain !== 'all' && !isSelected;
        const count = counts[d.id] || 0;
        const meta = DOMAIN_META[d.id] || { code: 'SECTOR', watermark: d.name.slice(0, 1) };
        const tagline = isElective ? (d.electiveTagline || d.tagline) : d.tagline;
        return `
          <button
            class="domain-block ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}"
            data-domain="${d.id}"
            data-watermark="${meta.watermark}"
            aria-pressed="${isSelected}"
          >
            <div class="domain-block-top">
              <span class="domain-code">${meta.code}</span>
              <span class="domain-count-pill">${isSelected ? '篩選中 ✕' : '進入現場 →'}</span>
            </div>
            <div>
              <h3 class="domain-name">${escapeHtml(d.name)}</h3>
              <p class="domain-tagline">${escapeHtml(tagline)}</p>
            </div>
          </button>
        `;
      })
      .join('');

    $('domainGrid').querySelectorAll('.domain-block').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clicked = btn.dataset.domain;
        state.activeDomain = state.activeDomain === clicked ? 'all' : clicked;
        state.activeChapter = 'all';
        if (state.activeView !== 'feed') {
          setView('feed');
        }
        renderAll();
      });
    });
  }

  function populateFilterSelects() {
    const domainMap = getDomainMap();
    const chapters = getChaptersForTrack();
    const domainFilteredChapters =
      state.activeDomain === 'all' ? chapters : chapters.filter((c) => c.domain === state.activeDomain);

    $('chapterFilter').innerHTML =
      '<option value="all">全部核心主題</option>' +
      domainFilteredChapters
        .map((c) => {
          const domName = domainMap[c.domain]?.name || '';
          const label = state.activeDomain === 'all' ? `${domName}｜${c.title}` : c.title;
          return `<option value="${c.id}" ${state.activeChapter === c.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
        })
        .join('');

    const trackArticles = getArticlesForTrack();
    const sources = Array.from(new Set(trackArticles.map((a) => a.sourceName)));
    $('sourceFilter').innerHTML =
      '<option value="all">全部媒體來源</option>' +
      sources
        .map(
          (s) =>
            `<option value="${escapeHtml(s)}" ${state.activeSource === s ? 'selected' : ''}>${escapeHtml(s)}</option>`
        )
        .join('');

    const weeks = Array.from(new Set(trackArticles.map((a) => a.weekLabel)));
    $('weekFilter').innerHTML =
      '<option value="all">全部存檔期數</option>' +
      weeks
        .map(
          (w) =>
            `<option value="${escapeHtml(w)}" ${state.activeWeek === w ? 'selected' : ''}>${escapeHtml(w)}</option>`
        )
        .join('');

    const chipsBar = $('chapterChipsBar');
    if (state.activeDomain !== 'all' && domainFilteredChapters.length > 0) {
      chipsBar.classList.remove('hidden');
      chipsBar.innerHTML =
        `<button class="chapter-chip ${state.activeChapter === 'all' ? 'active' : ''}" data-ch="all">全部主題</button>` +
        domainFilteredChapters
          .map(
            (c) => `
            <button class="chapter-chip ${state.activeChapter === c.id ? 'active' : ''}" data-ch="${c.id}">
              ${escapeHtml(c.title)}
            </button>
          `
          )
          .join('');

      chipsBar.querySelectorAll('.chapter-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          state.activeChapter = chip.dataset.ch;
          renderFeed();
          populateFilterSelects();
        });
      });
    } else {
      chipsBar.classList.add('hidden');
      chipsBar.innerHTML = '';
    }
  }

  function buildArticleCardHtml(article, isFeatured) {
    const domainMap = getDomainMap();
    const chapterMap = getChapterMap();
    const domain = domainMap[article.domain] || { name: article.domain };
    const chapter = chapterMap[article.chapterId];
    const topicLabel = chapter ? chapter.title : article.chapterId;
    const concepts = article.textbookConnection?.concepts || [];
    const firstQuestion = (article.discussionQuestions || [])[0] || '';

    return `
      <article
        class="article-card ${isFeatured ? 'featured-card' : ''}"
        data-domain="${article.domain}"
        data-article-id="${article.id}"
        tabindex="0"
        role="button"
        aria-label="展開事件卷宗：${escapeHtml(article.title)}"
      >
        <div class="card-header-band">
          <span class="band-domain">${escapeHtml(domain.name)}現場</span>
          <span class="band-source">${escapeHtml(article.sourceName)}</span>
        </div>

        <div class="card-inner">
          <div class="card-top-meta">
            <span class="chapter-pill ${article.domain}">${escapeHtml(topicLabel)}</span>
            <span class="date-stamp">${escapeHtml(article.publishedDate)}</span>
          </div>

          <h3 class="card-title">${escapeHtml(article.title)}</h3>
          <p class="card-summary">${escapeHtml(article.summary)}</p>

          <div class="concept-tags">
            ${concepts
              .slice(0, 4)
              .map((c) => `<span class="concept-tag"># ${escapeHtml(c)}</span>`)
              .join('')}
          </div>

          ${
            firstQuestion
              ? `<div class="question-preview">
                  <strong>延伸思考問題</strong>
                  ${escapeHtml(firstQuestion)}
                </div>`
              : ''
          }

          <div class="card-footer-bar">
            <span class="week-tag-mini">${
              article.isCurrentWeek ? 'THIS WEEK // NEW' : escapeHtml(article.weekLabel)
            }</span>
            <span class="read-more-cta">展開卷宗 →</span>
          </div>
        </div>
      </article>
    `;
  }

  function bindCardClicks(container) {
    container.querySelectorAll('.article-card').forEach((card) => {
      const open = () => openArticleModal(card.dataset.articleId);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  function renderFeed() {
    const trackArticles = getArticlesForTrack();

    const domainOrder = { politics: 0, law: 1, economics: 2, society: 3 };
    const featuredCandidates = trackArticles
      .filter((a) => {
        if (!a.isCurrentWeek) return false;
        if (state.activeDomain !== 'all' && a.domain !== state.activeDomain) return false;
        return true;
      })
      .sort((a, b) => (domainOrder[a.domain] ?? 9) - (domainOrder[b.domain] ?? 9));

    const isDefaultSearch =
      !state.searchQuery.trim() &&
      state.activeChapter === 'all' &&
      state.activeSource === 'all' &&
      state.activeWeek === 'all';

    if (featuredCandidates.length > 0 && isDefaultSearch) {
      $('featuredSection').classList.remove('hidden');
      const domainMap = getDomainMap();
      const stamp = $('featuredStamp');
      if (state.activeDomain === 'all') {
        const prefix = state.activeTrack === 'elective' ? '選修本週必看四案' : '本週必看四案';
        $('currentWeekHeading').textContent = `${prefix}｜${featuredCandidates[0].weekLabel}`;
        if (stamp) stamp.textContent = `NEW × ${featuredCandidates.length} · 四大領域各 1 案`;
      } else {
        const domName = domainMap[state.activeDomain]?.name || '';
        $('currentWeekHeading').textContent = `${domName}現場本週焦點｜${featuredCandidates[0].weekLabel}`;
        if (stamp) stamp.textContent = `NEW × ${featuredCandidates.length}`;
      }
      $('featuredGrid').innerHTML = featuredCandidates.map((a) => buildArticleCardHtml(a, true)).join('');
      bindCardClicks($('featuredGrid'));
    } else {
      $('featuredSection').classList.add('hidden');
    }

    const q = state.searchQuery.trim().toLowerCase();
    const chapterMap = getChapterMap();

    const filtered = trackArticles.filter((a) => {
      if (state.activeDomain !== 'all' && a.domain !== state.activeDomain) return false;
      if (state.activeChapter !== 'all' && a.chapterId !== state.activeChapter) return false;
      if (state.activeSource !== 'all' && a.sourceName !== state.activeSource) return false;
      if (state.activeWeek !== 'all' && a.weekLabel !== state.activeWeek) return false;

      if (q) {
        const ch = chapterMap[a.chapterId];
        const blob = [
          a.title,
          a.summary,
          a.sourceName,
          a.weekLabel,
          a.chapterSection,
          ch?.title || '',
          ...(a.textbookConnection?.concepts || []),
          a.textbookConnection?.explanation || '',
          ...(a.discussionQuestions || [])
        ]
          .join(' ')
          .toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });

    const archiveList =
      isDefaultSearch && featuredCandidates.length > 0
        ? filtered.filter((a) => !a.isCurrentWeek)
        : filtered;

    const hasActiveFilter =
      !isDefaultSearch || state.activeDomain !== 'all';
    if (hasActiveFilter) {
      $('resultCount').textContent = `符合 ${archiveList.length} 案`;
      $('resultCount').classList.remove('hidden');
    } else {
      $('resultCount').classList.add('hidden');
    }

    if (archiveList.length === 0) {
      $('archiveGrid').innerHTML = '';
      $('emptyState').classList.remove('hidden');
    } else {
      $('emptyState').classList.add('hidden');
      $('archiveGrid').innerHTML = archiveList.map((a) => buildArticleCardHtml(a, false)).join('');
      bindCardClicks($('archiveGrid'));
    }
  }

  function renderCurriculumMap() {
    const tabs = [
      { id: 'politics', label: '政治現場' },
      { id: 'law', label: '法律規則' },
      { id: 'economics', label: '經濟金流' },
      { id: 'society', label: '社會現場' }
    ];

    $('volumeTabs').innerHTML = tabs
      .map(
        (t) => `
        <button class="volume-tab ${state.activeIndexTab === t.id ? 'active' : ''}" data-tab="${t.id}">
          ${t.label}
        </button>
      `
      )
      .join('');

    $('volumeTabs').querySelectorAll('.volume-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeIndexTab = btn.dataset.tab;
        renderCurriculumMap();
      });
    });

    const domainMap = getDomainMap();
    const trackArticles = getArticlesForTrack();
    const chapters = getChaptersForTrack().filter((c) => c.domain === state.activeIndexTab);

    $('curriculumGrid').innerHTML = chapters
      .map((ch) => {
        const d = domainMap[ch.domain] || { name: ch.domain };
        const matchedCount = trackArticles.filter((a) => a.chapterId === ch.id).length;
        return `
          <div class="chapter-map-card">
            <div class="chapter-map-top">
              <span class="domain-tag ${ch.domain}">${escapeHtml(d.name)}</span>
            </div>
            <h3 class="chapter-map-title">${escapeHtml(ch.title)}</h3>
            <ul class="section-list">
              ${(ch.sections || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
            </ul>
            <div class="concept-tags">
              ${(ch.keywords || [])
                .slice(0, 5)
                .map((kw) => `<span class="concept-tag">${escapeHtml(kw)}</span>`)
                .join('')}
            </div>
            <div class="chapter-map-footer">
              <span class="week-tag-mini">${state.activeTrack === 'elective' ? '選修進階主題' : '必修核心主題'}</span>
              <button
                class="jump-chapter-btn ${matchedCount > 0 ? 'has-articles' : ''}"
                data-jump-ch="${ch.id}"
                data-jump-domain="${ch.domain}"
              >
                ${matchedCount > 0 ? '調閱相關案件 →' : '看此領域案件 →'}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    $('curriculumGrid').querySelectorAll('.jump-chapter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chId = btn.dataset.jumpCh;
        const domId = btn.dataset.jumpDomain;
        const hasAny = getArticlesForTrack().some((a) => a.chapterId === chId);
        state.activeDomain = domId;
        state.activeChapter = hasAny ? chId : 'all';
        setView('feed');
        renderAll();
        window.scrollTo({ top: 380, behavior: 'smooth' });
      });
    });
  }

  function openArticleModal(articleId) {
    const article = (state.articlesPayload?.articles || []).find((a) => a.id === articleId);
    if (!article) return;

    const domainMap = getDomainMap();
    const chapterMap = getChapterMap();
    const domain = domainMap[article.domain] || { name: article.domain };
    const chapter = chapterMap[article.chapterId];
    const topicFull = chapter ? chapter.title : article.chapterId;

    $('modalTopBar').className = `modal-top-bar ${article.domain}`;
    $('modalBadges').innerHTML = `
      <span class="badge-pill badge-white">${escapeHtml(domain.name)}現場</span>
      <span class="badge-pill">${article.track === 'elective' ? '選修進階' : '必修基礎'}</span>
      <span class="badge-pill mono-text">${escapeHtml(article.weekLabel)}</span>
    `;

    const questions = article.discussionQuestions || [];
    const concepts = article.textbookConnection?.concepts || [];

    $('modalBody').innerHTML = `
      <h2 class="modal-article-title" id="modalTitle">${escapeHtml(article.title)}</h2>

      <!-- (1) 文章來源 -->
      <div class="reader-block reader-block-source">
        <div>
          <div class="reader-label"><span class="reader-num">01</span> 文章來源</div>
          <div style="margin-top:6px;font-size:0.94rem;color:var(--ink-muted);">
            <strong style="color:var(--ink);">${escapeHtml(article.sourceName)}</strong>（${escapeHtml(article.sourceTag || '精選媒體')}） · <span class="mono-text">${escapeHtml(article.publishedDate)}</span>
          </div>
        </div>
        <a href="${escapeHtml(article.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="source-link-btn">
          直擊原文報導 ↗
        </a>
      </div>

      <!-- (2) 摘要 -->
      <div class="reader-block">
        <div class="reader-block-heading">
          <div class="reader-label"><span class="reader-num">02</span> 事件摘要</div>
        </div>
        <p style="margin:0;font-size:0.98rem;color:var(--ink);">${escapeHtml(article.summary)}</p>
      </div>

      <!-- (3) 核心概念拆解 -->
      <div class="reader-block reader-block-concept">
        <div class="reader-block-heading">
          <div class="reader-label"><span class="reader-num">03</span> 核心概念拆解</div>
        </div>
        <div class="chapter-pill ${article.domain}" style="margin-bottom:10px;">
          ${escapeHtml(topicFull)}${article.chapterSection ? ` · ${escapeHtml(article.chapterSection)}` : ''}
        </div>
        <div class="concept-tags" style="margin-bottom:12px;">
          ${concepts.map((c) => `<span class="concept-tag"># ${escapeHtml(c)}</span>`).join('')}
        </div>
        <p style="margin:0;font-size:0.95rem;color:var(--ink-muted);">${escapeHtml(article.textbookConnection?.explanation || '')}</p>
      </div>

      <!-- (4) 延伸思考問題 -->
      <div class="reader-block reader-block-questions">
        <div class="reader-block-heading">
          <div class="reader-label"><span class="reader-num">04</span> 延伸思考問題</div>
          <button class="copy-questions-btn" id="copyQuestionsBtn">複製題目</button>
        </div>
        <ol class="question-list">
          ${questions.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}
        </ol>
      </div>
    `;

    $('copyQuestionsBtn').addEventListener('click', () => {
      const text = [
        `【社會人、社會事｜${article.track === 'elective' ? '選修進階' : '必修基礎'}】${article.title}`,
        `核心概念：${topicFull}${article.chapterSection ? ` · ${article.chapterSection}` : ''}`,
        `文章來源：${article.sourceName}（${article.sourceUrl}）`,
        '',
        '延伸思考問題：',
        ...questions.map((q, idx) => `${idx + 1}. ${q}`)
      ].join('\n');

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('已複製議題與思考題，可直接貼進簡報或討論區！'));
      } else {
        showToast('請在瀏覽器環境使用剪貼簿複製');
      }
    });

    $('articleModal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeAllModals() {
    $('articleModal').classList.add('hidden');
    document.body.style.overflow = '';
  }

  function setView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll('.nav-pill[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    $('feedView').classList.toggle('hidden', viewName !== 'feed');
    $('curriculumView').classList.toggle('hidden', viewName !== 'curriculum');
    if (viewName === 'curriculum') {
      renderCurriculumMap();
    }
  }

  function resetAllFilters() {
    state.activeDomain = 'all';
    state.activeChapter = 'all';
    state.activeSource = 'all';
    state.activeWeek = 'all';
    state.searchQuery = '';
    $('searchInput').value = '';
    renderAll();
  }

  function renderAll() {
    renderTrackPortal();
    renderHeroAndStats();
    renderDomainBlocks();
    populateFilterSelects();
    renderFeed();
    if (state.activeView === 'curriculum') {
      renderCurriculumMap();
    }
  }

  function bindEvents() {
    $('themeToggleBtn').addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      showToast(next === 'dark' ? '已切換為深色模式 🌙' : '已切換為淺色模式 ☀️');
    });

    document.querySelectorAll('.nav-pill[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => setView(btn.dataset.view));
    });

    $('brandHomeBtn').addEventListener('click', (e) => {
      e.preventDefault();
      state.activeTrack = 'required';
      setView('feed');
      resetAllFilters();
    });

    $('resetDomainBtn').addEventListener('click', () => {
      state.activeDomain = 'all';
      state.activeChapter = 'all';
      renderAll();
    });

    $('searchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderFeed();
    });

    $('chapterFilter').addEventListener('change', (e) => {
      state.activeChapter = e.target.value;
      renderFeed();
      populateFilterSelects();
    });

    $('sourceFilter').addEventListener('change', (e) => {
      state.activeSource = e.target.value;
      renderFeed();
    });

    $('weekFilter').addEventListener('change', (e) => {
      state.activeWeek = e.target.value;
      renderFeed();
    });

    $('clearFiltersBtn').addEventListener('click', resetAllFilters);
    $('emptyResetBtn').addEventListener('click', resetAllFilters);

    $('closeModalBtn').addEventListener('click', closeAllModals);

    $('articleModal').addEventListener('click', (e) => {
      if (e.target === $('articleModal')) closeAllModals();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllModals();
    });
  }

  async function init() {
    initTheme();
    await loadData();
    bindEvents();
    renderAll();
  }

  init();
})();
