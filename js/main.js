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

/* ---------- 미디어 보도 자동 업데이트 ----------
 * 기사 목록(assets/data/media.json)은 GitHub Actions가 하루 한 번 갱신합니다.
 * (scripts/update_media.py) */
(function loadMediaFeed() {
  const listEl = document.getElementById('media-feed');
  const statusEl = document.getElementById('media-status');
  if (!listEl) return;

  const searchLink =
    'https://news.google.com/search?q=' + encodeURIComponent('"정헌주" "연세대"') + '&hl=ko&gl=KR';

  fetch('assets/data/media.json', { cache: 'no-cache' })
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then((data) => {
      const cutoff = new Date();
      cutoff.setFullYear(cutoff.getFullYear() - 1);
      const items = data.items.filter((item) => new Date(item.date) >= cutoff);
      if (items.length === 0) throw new Error('No media items');

      items.forEach((item) => {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.className = 'm-title';
        link.href = item.link;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = item.title;

        const meta = document.createElement('div');
        meta.className = 'm-meta';
        meta.textContent = item.date.replaceAll('-', '.');
        li.append(link, meta);
        listEl.appendChild(li);
      });
      if (statusEl) statusEl.remove();
    })
    .catch(() => {
      if (statusEl) {
        statusEl.innerHTML =
          '지금은 최신 기사를 불러오지 못했습니다. <a href="' + searchLink +
          '" target="_blank" rel="noopener">구글 뉴스에서 직접 검색하기 →</a>';
      }
    });
})();
