(function () {
  // Сохраняем UTM из URL в sessionStorage при заходе
  var params = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  var search = window.location.search;
  if (search) {
    params.forEach(function (key) {
      var match = search.match(new RegExp('[?&]' + key + '=([^&]*)'));
      if (match) sessionStorage.setItem(key, decodeURIComponent(match[1]));
    });
    sessionStorage.setItem('utm_referrer', document.referrer || '');
    sessionStorage.setItem('utm_page', window.location.pathname);
  }

  // Программа Family: при заходе на /family ставим флаг на сеанс.
  // Тогда даже если посетитель уйдёт на главную и отправит форму там,
  // form_type останется family — атрибуция привилегии не теряется.
  if (window.location.pathname.indexOf('/family') === 0) {
    sessionStorage.setItem('program', 'family');
  }

  // Подставляем UTM в скрытые поля формы перед отправкой
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('form[data-lead]').forEach(function (form) {
      params.forEach(function (key) {
        var input = form.querySelector('input[name="' + key + '"]');
        if (input) input.value = sessionStorage.getItem(key) || '';
      });
      var refInput = form.querySelector('input[name="utm_referrer"]');
      if (refInput) refInput.value = sessionStorage.getItem('utm_referrer') || '';
      var pageInput = form.querySelector('input[name="utm_page"]');
      if (pageInput) pageInput.value = sessionStorage.getItem('utm_page') || window.location.pathname;
      // Если в сеансе стоит флаг программы (Family) — фиксируем form_type,
      // даже когда форма по умолчанию private (например, на главной).
      var program = sessionStorage.getItem('program');
      if (program) {
        var ftInput = form.querySelector('input[name="form_type"]');
        if (ftInput) ftInput.value = program;
      }

      // Строка-подтверждение Family на любой форме сайта (главная, проекты,
      // девелоперы), если посетитель пришёл по программе. Дедуп ищем по всей
      // секции формы (.form-section): на /family фраза уже есть в .form-intro
      // (programNote) — рядом с <form>, но вне неё, поэтому не дублируем.
      if (sessionStorage.getItem('program') === 'family') {
        var scope = form.closest('.form-section') || form;
        if (scope.textContent.indexOf('Family закрепляются автоматически') === -1) {
          var note = document.createElement('p');
          note.className = 'form-note';
          note.textContent = 'Условия программы Family закрепляются автоматически — отдельный код вводить не нужно.';
          var submit = form.querySelector('button[type="submit"]');
          if (submit && submit.parentNode) submit.parentNode.insertBefore(note, submit);
        }
      }
    });
  });

  // Аналитика: клики по элементам с data-goal → reachGoal (Метрика 98224185).
  // Необязательный data-goal-label уходит параметром цели (напр. название кейса).
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-goal]');
    if (!el) return;
    var goal = el.getAttribute('data-goal');
    if (goal && typeof ym !== 'undefined') {
      var label = el.getAttribute('data-goal-label');
      if (label) ym(98224185, 'reachGoal', goal, { label: label });
      else ym(98224185, 'reachGoal', goal);
    }
  });

  // Первый фокус в форме с data-goal-prefix → {prefix}_form_start.
  // Шаг воронки между визитом и заявкой. Один раз за сессию.
  document.addEventListener(
    'focusin',
    function (e) {
      var field = e.target.closest('input, select, textarea');
      if (!field) return;
      var form = field.closest('form[data-goal-prefix]');
      if (!form) return;
      var goal = form.getAttribute('data-goal-prefix') + '_form_start';
      var key = 'goal_' + goal;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
      } catch (err) {
        /* приватный режим — цель просто отправится повторно */
      }
      if (typeof ym !== 'undefined') ym(98224185, 'reachGoal', goal);
    },
    true,
  );
})();

// Процентная глубина прокрутки: {prefix}_scroll_25/50/75/100.
// Включается атрибутом <body data-scroll-depth="dev"> (проп scrollDepthPrefix
// у Layout). Каждая цель — один раз за сессию. Это отдельный механизм от
// поблочных data-scroll-goal ниже, они не мешают друг другу.
(function () {
  var prefix = document.body && document.body.getAttribute('data-scroll-depth');
  if (!prefix) return;

  var marks = [25, 50, 75, 100];
  var pending = marks.slice();
  var ticking = false;

  function seen(n) {
    var key = 'goal_' + prefix + '_scroll_' + n;
    try {
      if (sessionStorage.getItem(key)) return true;
      sessionStorage.setItem(key, '1');
    } catch (err) {
      /* приватный режим — не блокируем отправку */
    }
    return false;
  }

  function check() {
    ticking = false;
    var doc = document.documentElement;
    var full = Math.max(doc.scrollHeight, document.body.scrollHeight);
    var vh = window.innerHeight || doc.clientHeight;
    if (full <= vh) return; // страница короче экрана — глубину мерить нечем
    var pct = ((window.pageYOffset || doc.scrollTop) + vh) / full * 100;
    for (var i = pending.length - 1; i >= 0; i--) {
      var n = pending[i];
      if (pct >= n - 0.5) {
        pending.splice(i, 1);
        if (!seen(n) && typeof ym !== 'undefined') {
          ym(98224185, 'reachGoal', prefix + '_scroll_' + n);
        }
      }
    }
    if (!pending.length) window.removeEventListener('scroll', onScroll);
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(check);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  check(); // короткая страница / открытие по якорю
})();

// Scroll-depth аналитика: фиксируем долистывание до блоков (один раз за визит).
// Порог 50% (или прокрутка через середину высокого блока) + выдержка DWELL_MS:
// цель засчитывается, только если секция провисела видимой непрерывно ~600 мс.
// Так отсекаются ложные срабатывания, когда страница пролетает через промежуточные
// секции при быстром скролле или плавной прокрутке по якорю.
(function () {
  function initScrollGoals() {
    var els = document.querySelectorAll('[data-scroll-goal]');
    if (!els.length || !('IntersectionObserver' in window)) return;

    var DWELL_MS = 600;        // сколько мс секция должна быть видимой непрерывно
    var VISIBLE_RATIO = 0.5;   // порог видимости (либо прокрутка через середину высокого блока)

    var fired = {};
    var timers = new Map();

    function isVisible(entry) {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var r = entry.boundingClientRect;
      // Случай 1: блок ниже высоты экрана — видно >=50% его площади
      var ratioOk = entry.intersectionRatio >= VISIBLE_RATIO;
      // Случай 2: высокий блок (выше экрана) — середина блока прошла середину экрана
      var midReached = r.height > vh && r.top <= vh / 2 && r.bottom >= vh / 2;
      return entry.isIntersecting && (ratioOk || midReached);
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var el = entry.target;
        var goal = el.getAttribute('data-scroll-goal') || '';
        if (!goal || fired[goal]) { observer.unobserve(el); return; }

        if (isVisible(entry)) {
          // Запускаем выдержку: засчитываем, только если секция провисела
          // видимой непрерывно DWELL_MS (пролёт через секцию её не накопит).
          if (!timers.has(el)) {
            var id = window.setTimeout(function () {
              timers.delete(el);
              if (!fired[goal]) {
                fired[goal] = true;
                if (typeof ym !== 'undefined') ym(98224185, 'reachGoal', goal);
                observer.unobserve(el);
              }
            }, DWELL_MS);
            timers.set(el, id);
          }
        } else {
          var id2 = timers.get(el);   // ушла из кадра раньше — отменяем таймер
          if (id2) { clearTimeout(id2); timers.delete(el); }
        }
      });
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });

    els.forEach(function (el) { observer.observe(el); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initScrollGoals);
  } else {
    initScrollGoals();
  }
})();
