(() => {
  'use strict';

  const root = document.documentElement;
  const menu = document.getElementById('contents');
  const menuButton = menu.querySelector('summary');
  const menuLinks = [...menu.querySelectorAll('a[href^="#"]')];
  const sections = [...document.querySelectorAll('[data-stop]')];
  const firstChapter = '#' + sections[0]?.id;
  const stops = new Map(menuLinks.map(link => [link.hash, document.getElementById(link.hash.slice(1))]));
  const runningTitle = document.querySelector('.running-title');
  const homeTitle = runningTitle.textContent;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const singleColumn = matchMedia('(max-width: 960px)');
  const style = getComputedStyle(root);
  const ms = name => Number.parseFloat(style.getPropertyValue(name));
  const motion = {
    control: ms('--motion-control'),
    fold: ms('--motion-fold'),
    print: ms('--motion-print'),
    ease: style.getPropertyValue('--motion-ease').trim()
  };

  let currentHash;
  let jumpTarget;
  let jumpTimer;
  let sectionObserver;

  function mark(hash) {
    if (currentHash === hash) return;
    currentHash = hash;
    runningTitle.textContent = stops.get(hash)?.querySelector('h2')?.textContent || homeTitle;
    for (const link of menuLinks) {
      if (link.hash === hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
      stops.get(link.hash).toggleAttribute('data-reading', link.hash === hash);
    }
  }

  function markReadingPosition() {
    if (jumpTarget) return;
    if (window.scrollY < 2) {
      mark(!singleColumn.matches && location.hash === firstChapter ? firstChapter : '#overview');
      return;
    }
    if (window.scrollY + innerHeight >= root.scrollHeight - 2) {
      mark('#contact');
      return;
    }
    const line = innerHeight * .32;
    const chapter = sections.filter(section => section.getBoundingClientRect().top <= line).pop();
    mark(chapter ? '#' + chapter.id : '#overview');
  }

  function releaseJump() {
    clearTimeout(jumpTimer);
    jumpTarget = null;
  }

  function observeChapters() {
    if (!window.IntersectionObserver) return;
    sectionObserver?.disconnect();
    const line = Math.round(innerHeight * .32);
    sectionObserver = new IntersectionObserver(markReadingPosition, {
      rootMargin: '-' + line + 'px 0px -' + Math.max(0, innerHeight - line - 2) + 'px 0px'
    });
    sections.forEach(section => sectionObserver.observe(section));
  }

  function followAddress() {
    releaseJump();
    mark(stops.has(location.hash) ? location.hash : '#overview');
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    const target = link && stops.get(link.hash);
    if (!target || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    releaseJump();
    menu.open = false;
    const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    const top = Math.max(0, Math.min(root.scrollHeight - innerHeight, scrollY + target.getBoundingClientRect().top - margin));
    const distance = Math.abs(top - scrollY);
    const glide = !reduceMotion.matches && distance > 3 && distance <= innerHeight * 1.25;
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    mark(link.hash);
    const folio = target.querySelector('.folio');
    if (!reduceMotion.matches && folio?.animate) {
      folio.animate([{transform: 'scale(.94)'}, {transform: 'scale(1)'}], {duration: motion.control, easing: motion.ease});
    }
    const heading = target.querySelector('h2') || document.getElementById('studio-name');
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
    jumpTarget = link.hash;
    window.scrollTo({top, behavior: glide ? 'smooth' : 'instant'});
    // scrollend is optional on older embedded browsers.
    jumpTimer = setTimeout(releaseJump, glide ? 900 : 80);
  });
  document.addEventListener('scrollend', () => {
    releaseJump();
    markReadingPosition();
  });
  for (const name of ['wheel', 'touchstart', 'pointerdown']) {
    window.addEventListener(name, releaseJump, {passive: true});
  }
  document.addEventListener('click', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (menu.open && event.key === 'Escape') {
      menu.open = false;
      menuButton.focus();
    }
  });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
  window.addEventListener('popstate', followAddress);
  window.addEventListener('hashchange', followAddress);
  window.addEventListener('resize', observeChapters);
  followAddress();
  observeChapters();

  let refreshFrame;
  function refreshLayout() {
    cancelAnimationFrame(refreshFrame);
    refreshFrame = requestAnimationFrame(() => {
      window.ScrollTrigger?.refresh();
      markReadingPosition();
    });
  }

  function showFirstAnswer(disclosure) {
    if (!singleColumn.matches || reduceMotion.matches) return;
    const top = disclosure.getBoundingClientRect().top;
    if (top < menu.getBoundingClientRect().bottom || top >= root.clientHeight) return;
    const firstAnswer = disclosure.querySelector('.details-inner p').getBoundingClientRect();
    const needed = firstAnswer.bottom - root.clientHeight + 16;
    const roomAbove = top - menu.getBoundingClientRect().bottom - 16;
    const shift = Math.min(needed, roomAbove);
    if (shift > 2) {
      window.scrollBy({top: shift, behavior: 'smooth'});
    }
  }

  function enableShare(disclosure) {
    const share = disclosure.querySelector('.share-chapter');
    const button = share.querySelector('button');
    const status = share.querySelector('.copy-status');
    const input = share.querySelector('input');
    const url = new URL(document.querySelector('link[rel="canonical"]').href);
    url.hash = disclosure.closest('section[id]').id;
    let attempt = 0;
    share.hidden = false;
    input.value = url.href;
    button.addEventListener('click', async () => {
      const serial = ++attempt;
      try {
        await navigator.clipboard.writeText(url.href);
        if (serial !== attempt) return;
        input.hidden = true;
        status.textContent = '本章链接已复制';
      } catch {
        if (serial !== attempt) return;
        input.hidden = false;
        status.textContent = '请选择下方网址并复制';
        input.focus();
        input.select();
      }
      refreshLayout();
    });
    disclosure.addEventListener('toggle', () => {
      if (!disclosure.open) {
        attempt++;
        input.hidden = true;
        status.textContent = '';
      }
    });
  }

  function enableFold(disclosure) {
    const summary = disclosure.querySelector('summary');
    const panel = disclosure.querySelector('.details-panel');
    let animation;
    let expanding;
    let startScroll;

    function settle() {
      if (!animation) return;
      const previous = animation;
      animation = null;
      previous.onfinish = null;
      disclosure.open = expanding;
      disclosure.removeAttribute('data-folding');
      previous.cancel();
      if (expanding && Math.abs(scrollY - startScroll) <= 4) showFirstAnswer(disclosure);
      refreshLayout();
    }
    summary.addEventListener('click', event => {
      if (reduceMotion.matches || !panel.animate) return;
      event.preventDefault();
      expanding = animation ? !expanding : !disclosure.open;
      startScroll = scrollY;
      const start = disclosure.open ? panel.getBoundingClientRect().height : 0;
      if (animation) {
        animation.onfinish = null;
        animation.cancel();
      }
      disclosure.open = true;
      disclosure.toggleAttribute('data-folding', !expanding);
      const end = expanding ? panel.scrollHeight : 0;
      animation = panel.animate([{height: start + 'px'}, {height: end + 'px'}], {
        duration: expanding ? motion.fold : motion.control,
        easing: motion.ease,
        fill: 'both'
      });
      animation.onfinish = settle;
    });
    disclosure.addEventListener('toggle', () => {
      if (animation) return;
      if (disclosure.open) showFirstAnswer(disclosure);
      refreshLayout();
    });
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', settle);
  }

  for (const disclosure of document.querySelectorAll('.service-details')) {
    enableShare(disclosure);
    enableFold(disclosure);
  }

  const {gsap, ScrollTrigger} = window;
  if (!gsap || !ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  const preferences = gsap.matchMedia();
  let arrived = false;
  const printed = new WeakSet();
  preferences.add('(prefers-reduced-motion: no-preference)', () => {
    if (!arrived && (!location.hash || location.hash === '#overview') && scrollY < 2) {
      gsap.from('.imprint, .signature', {
        y: index => index === 0 ? -8 : 8, opacity: .78, duration: motion.print / 1000, stagger: .06,
        ease: 'power2.out', clearProps: 'transform,opacity'
      });
      arrived = true;
    }
    gsap.fromTo('.reading-progress', {scaleX: 0}, {
      scaleX: 1, ease: 'none',
      scrollTrigger: {start: 0, end: 'max', scrub: true, invalidateOnRefresh: true}
    });
    for (const frame of document.querySelectorAll('.plate-frame')) {
      if (printed.has(frame)) continue;
      gsap.from(frame.querySelector('img'), {
        scale: 1.06, duration: motion.print / 1000, ease: 'power2.out',
        immediateRender: false, clearProps: 'transform',
        onStart: () => printed.add(frame),
        scrollTrigger: {trigger: frame, start: 'top 92%', once: true}
      });
    }
  });
  preferences.add('(max-width: 960px) and (min-height: 651px) and (prefers-reduced-motion: no-preference)', () => {
    const bounds = {
      trigger: '#overview', start: 'top top',
      end: () => '+=' + Math.round(innerHeight * .78), scrub: true, invalidateOnRefresh: true
    };
    const exit = gsap.timeline({scrollTrigger: bounds, defaults: {ease: 'none'}});
    exit.to('.cover-frame img', {scale: 1.15}, 0)
        .to('.cover-lettering', {y: () => -Math.min(68, innerHeight * .08)}, 0);
  });
  document.fonts?.ready.then(refreshLayout);
})();
