/* ===========================================================
 * 정헌주 교수 개인 홈페이지 스크립트
 * 1) 언어 전환(한국어 기본 / 영어 선택) — localStorage에 저장해 다음 방문에도 유지
 * 2) 미디어 보도 자동 업데이트 — 구글 뉴스 RSS를 rss2json.com 프록시로 가져와
 *    방문할 때마다 최신 기사를 보여줍니다(빌드/서버 없이 순수 클라이언트 JS로 동작).
 * =========================================================== */

(function initLanguage() {
  const root = document.documentElement;
  const toggleBtn = document.getElementById('lang-toggle');
  const saved = localStorage.getItem('site-lang');
  const initial = saved === 'en' ? 'en' : 'ko'; // 항상 한국어가 기본값

  function apply(lang) {
    root.setAttribute('data-lang', lang);
    root.setAttribute('lang', lang);
    if (toggleBtn) {
      toggleBtn.textContent = lang === 'ko' ? 'EN' : '한국어';
    }
  }

  apply(initial);

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const next = root.getAttribute('data-lang') === 'ko' ? 'en' : 'ko';
      apply(next);
      localStorage.setItem('site-lang', next);
    });
  }
})();

/* ---------- 미디어 보도 자동 업데이트 ---------- */
(function loadMediaFeed() {
  const listEl = document.getElementById('media-feed');
  const statusEl = document.getElementById('media-status');
  if (!listEl) return;

  // 정확한 이름과 소속을 함께 검색해 동명이인 기사가 섞이는 것을 줄입니다.
  const SEARCH_QUERY = '"정헌주" "연세대"';
  const googleNewsRss =
    'https://news.google.com/rss/search?q=' +
    encodeURIComponent(SEARCH_QUERY) +
    '&hl=ko&gl=KR&ceid=KR:ko';
  const bingNewsRss =
    'https://www.bing.com/news/search?q=' +
    encodeURIComponent(SEARCH_QUERY) +
    '&format=rss';
  const googleProxyUrl =
    'https://api.rss2json.com/v1/api.json?count=20&rss_url=' +
    encodeURIComponent(googleNewsRss);
  const bingProxyUrl =
    'https://api.rss2json.com/v1/api.json?count=20&rss_url=' +
    encodeURIComponent(bingNewsRss);
  const fallbackSearchLink =
    'https://news.google.com/search?q=' + encodeURIComponent(SEARCH_QUERY) + '&hl=ko&gl=KR';
  const CACHE_KEY = 'heonjoojung-media-feed-v2';
  const CACHE_MAX_AGE = 12 * 60 * 60 * 1000;

  function showFallback(message) {
    if (statusEl) {
      statusEl.innerHTML =
        message +
        ' <a href="' + fallbackSearchLink + '" target="_blank" rel="noopener">구글 뉴스에서 직접 검색하기 →</a>';
    }
  }

  function formatDate(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return dateString.split(' ')[0];
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('.');
  }

  function fetchProxy(url) {
    return fetch(url).then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then((data) => {
      if (data.status !== 'ok' || !data.items || data.items.length === 0) {
        throw new Error('No media items');
      }
      return data.items;
    });
  }

  function readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (!cached || !Array.isArray(cached.items) || !cached.updatedAt) return null;
      return cached;
    } catch (_) {
      return null;
    }
  }

  function renderItems(items, isCached) {
    const uniqueItems = [];
    const seenLinks = new Set();
    const seenTitles = new Set();

    items.slice().sort((a, b) => {
      const dateA = a.pubDate ? new Date(a.pubDate).getTime() : 0;
      const dateB = b.pubDate ? new Date(b.pubDate).getTime() : 0;
      return dateB - dateA;
    }).forEach((item) => {
      if (!item.title || !item.link || seenLinks.has(item.link)) return;
      if (!item.title.includes('정헌주') && !item.title.includes('Heon Joo Jung')) return;
      // 제목 끝의 " - 매체명"을 떼고 비교해 같은 기사의 전재본을 거릅니다.
      const headline = item.title.replace(/\s+-\s+[^-]*$/, '').replace(/[^0-9A-Za-z가-힣]/g, '');
      // 이름만 있는 항목은 기사가 아니라 인물·검색 페이지입니다.
      if (headline === '정헌주' || headline === 'HeonJooJung' || seenTitles.has(headline)) return;
      seenTitles.add(headline);
      seenLinks.add(item.link);
      uniqueItems.push(item);
    });

    if (uniqueItems.length === 0) {
      throw new Error('No matching media items');
    }

    listEl.replaceChildren();
    if (statusEl) statusEl.remove();

    uniqueItems.slice(0, 10).forEach((item) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'm-title';
      link.href = item.link;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = item.title;

      const meta = document.createElement('div');
      meta.className = 'm-meta';
      meta.textContent = formatDate(item.pubDate);
      li.append(link, meta);
      listEl.appendChild(li);
    });

    if (isCached && statusEl) {
      const cached = readCache();
      if (cached) {
        const notice = document.createElement('p');
        notice.className = 'media-status';
        notice.textContent = '현재 뉴스 서버에 연결되지 않아 저장된 목록을 표시합니다.';
        listEl.before(notice);
      }
    }
  }

  fetchProxy(googleProxyUrl)
    .catch(() => fetchProxy(bingProxyUrl))
    .then((items) => {
      renderItems(items, false);
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        items,
        updatedAt: Date.now()
      }));
    })
    .catch(() => {
      const cached = readCache();
      if (cached && Date.now() - cached.updatedAt < CACHE_MAX_AGE) {
        try {
          renderItems(cached.items, true);
          return;
        } catch (_) {}
      }
      showFallback('지금은 최신 기사를 자동으로 불러오지 못했습니다.');
    });
})();
