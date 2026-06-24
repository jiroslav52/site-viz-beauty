/* =========================================================
   Anna Sokolova — Nail Studio
   ---------------------------------------------------------
   1. Mobile menu — открытие/закрытие, бургер → крестик
   2. Booking form — отправка через fetch, toast, состояние кнопки
   3. Reveal on scroll — IntersectionObserver навешивает
      классы анимации на ключевые блоки
   ========================================================= */

(function () {
  'use strict';

  /* ---- 1. Mobile menu ---- */
  var burger = document.getElementById('burger');
  var menu   = document.getElementById('mobileMenu');

  if (burger && menu) {
    burger.addEventListener('click', function () {
      var open = menu.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    menu.querySelectorAll('[data-close]').forEach(function (link) {
      link.addEventListener('click', function () {
        menu.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---- 2. Booking form ---- */
  var form    = document.getElementById('bookingForm');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  function showToast(text, type) {
    if (!toastEl) return;
    toastEl.innerHTML = text;
    toastEl.classList.remove('toast--ok', 'toast--err');
    toastEl.classList.add(type === 'err' ? 'toast--err' : 'toast--ok');
    toastEl.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, type === 'err' ? 7000 : 5000);
  }

  if (form) {
    var submitBtn = form.querySelector('button[type="submit"]');
    var submitOriginalText = submitBtn ? submitBtn.textContent : '';

    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      // базовая клиентская валидация (для UX, серверная всё равно есть)
      var name  = form.elements['name'].value.trim();
      var phone = form.elements['phone'].value.trim();
      if (!name || !phone) {
        showToast('Заполните имя и&nbsp;телефон', 'err');
        return;
      }

      var data = {
        name:    name,
        phone:   phone,
        email:   form.elements['email'] ? form.elements['email'].value.trim() : '',
        service: form.elements['service'].value,
        message: form.elements['message'].value.trim(),
        website: form.elements['website'] ? form.elements['website'].value : '' // honeypot
      };

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.classList.add('is-loading');
        submitBtn.textContent = 'Отправляем';
      }

      try {
        var res = await fetch('/api/bookings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'fetch'
          },
          body: JSON.stringify(data)
        });

        if (res.ok) {
          showToast('Спасибо! Перезвоню в&nbsp;течение часа', 'ok');
          form.reset();
        } else if (res.status === 429) {
          showToast('Слишком много заявок подряд. Попробуйте через 10&nbsp;минут или напишите в&nbsp;<a href="#">WhatsApp</a>', 'err');
        } else if (res.status === 400) {
          var body = await res.json().catch(function () { return {}; });
          var firstError = body.fields && Object.values(body.fields)[0];
          showToast(firstError || 'Проверьте, что все поля заполнены корректно', 'err');
        } else {
          throw new Error('HTTP ' + res.status);
        }
      } catch (err) {
        showToast('Не&nbsp;удалось отправить. Напишите в&nbsp;<a href="#">WhatsApp</a> — отвечу быстрее', 'err');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.classList.remove('is-loading');
          submitBtn.textContent = submitOriginalText;
        }
      }
    });
  }

  /* ---- 3. Reveal on scroll ---- */
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) return;

  var revealSelectors = [
    '.section__head',
    '.about__grid',
    '.price__sheet',
    '.contact__grid'
  ];

  var staggerSelectors = [
    '.services__grid',
    '.features__grid',
    '.reviews__grid'
  ];

  revealSelectors.forEach(function (sel) {
    document.querySelectorAll(sel).forEach(function (el) {
      el.classList.add('reveal');
    });
  });

  staggerSelectors.forEach(function (sel) {
    document.querySelectorAll(sel).forEach(function (el) {
      el.classList.add('stagger');
    });
  });

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -40px 0px'
  });

  document.querySelectorAll('.reveal, .stagger').forEach(function (el) {
    io.observe(el);
  });
})();
