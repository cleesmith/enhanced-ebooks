(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const tracks = window.BOB_CHAPTERS;
  const audio = $('#audio'), seek = $('#seek'), play = $('#play');
  const list = $('#tracks'), find = $('#find'), art = $('#art'), zoom = $('#zoom');
  const storageKey = 'audio-12bobs-';
  function read(key) { try { return localStorage.getItem(storageKey + key); } catch { return null; } }
  function save(key, value) { try { localStorage.setItem(storageKey + key, value); } catch {} }
  function message(text) { $('#notice').textContent = text; $('#notice').hidden = !text; }
  function theme(mode) {
    const dark = mode === 'dark', toggle = $('#themeToggle');
    document.documentElement.dataset.theme = mode;
    toggle.textContent = dark ? '☀️' : '🌙';
    toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    toggle.setAttribute('aria-label', toggle.title);
    $('meta[name=theme-color]').content = dark ? '#10261f' : '#fffaf0';
  }
  theme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  $('#themeToggle').onclick = () => {
    const mode = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    theme(mode);
    try { localStorage.setItem('ee-theme', mode); } catch {}
  };
  window.addEventListener('storage', event => {
    if (event.key === 'ee-theme') theme(event.newValue === 'light' ? 'light' : 'dark');
  });
  // A listener launched by the shelf already has a bookshelf tab behind it.
  const books = $('.brand');
  books.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !document.referrer) return;
    const source = new URL(document.referrer), shelf = new URL(books.href);
    if (source.origin !== shelf.origin || source.pathname.replace(/index\.html$/, '') !== shelf.pathname || history.length !== 1) return;
    event.preventDefault();
    window.close();
    setTimeout(() => location.replace(shelf.href), 150);
  };

  if (!tracks?.length) { message('The chapter list could not be loaded. Please reload this page.'); return; }
  const last = tracks.length - 1;
  const cover = 'The-Twelve-Bobs-of-Christmas-cover.jpg';
  const numbered = i => i >= 1 && i <= 12;
  const name = i => numbered(i) ? 'Chapter ' + i : tracks[i].title;
  const fmt = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const normalize = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’‘]/g,"'");
  const saved = read('chapter');
  let index = 0, restored = false, serial = 0, rate = 1;
  $('#auto').checked = read('next') !== 'off';
  $('#auto').onchange = () => save('next', $('#auto').checked ? 'on' : 'off');
  const rows = tracks.map(({ id, title, image, sec }) => {
    const row = document.createElement('button');
    row.className = 'track';
    row.innerHTML = '<img loading="lazy" alt=""><span class="number"></span><span class="text"></span><span class="flag"></span><span class="dur"></span>';
    row.firstChild.src = 'listener/thumbs/' + (image === cover ? 'cover.jpg' : image.split('/').pop());
    row.children[1].textContent = numbered(id) ? id : '';
    row.children[2].textContent = title;
    const flag = $('#status svg').cloneNode(true);
    flag.classList.add('mark');
    row.children[3].append(flag);
    row.lastChild.textContent = fmt(Math.round(sec));
    row.dataset.key = normalize(title);
    row.onclick = () => {
      find.value = '';
      filter();
      choose(id, true);
      if ($('#scene').getBoundingClientRect().top < 55 || innerWidth < 650) $('#listen').scrollIntoView({block:'start'});
    };
    list.append(row);
    return row;
  });
  function reveal() {
    const row = rows[index];
    if (!row.hidden) list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - row.offsetHeight) / 2;
  }
  function filter() {
    const query = normalize(find.value.trim()).replace(/^chapter\s+(?=\d)/,'');
    rows.forEach((row, i) => {
      row.hidden = !!query && (/^\d+$/.test(query) ? i !== Number(query) : !row.dataset.key.includes(query));
    });
    $('#empty').hidden = rows.some(row => !row.hidden);
    list.scrollTop = 0;
  }
  find.oninput = filter;
  find.onkeydown = e => {
    if (e.key === 'Enter') { rows.find(row => !row.hidden)?.click(); find.blur(); }
  };
  $('#locate').onclick = () => { find.value = ''; filter(); reveal(); };

  function update() {
    const running = !audio.paused && !audio.ended;
    const bookmark = restored && !running;
    play.classList.toggle('running', running);
    $('#status').classList.toggle('saved', bookmark);
    $('#state').textContent = bookmark ? 'Saved chapter' : running ? 'Now playing' : audio.ended ? 'Finished' : audio.currentTime > 0 ? 'Paused' : 'Illustrated audiobook';
    const label = running ? 'Pause' : audio.ended ? 'Replay' : bookmark ? 'Resume' : audio.currentTime > 0 ? 'Continue' : 'Play';
    const extra = numbered(index) && (label === 'Play' || label === 'Resume') ? ' Chapter ' + index : '';
    $('#action').textContent = label + extra;
    play.title = label + ' · ' + tracks[index].title;
  }
  function clock() {
    const length = Number.isFinite(audio.duration) ? audio.duration : tracks[index].sec;
    const time = audio.currentTime || 0;
    seek.max = length;
    seek.value = time;
    seek.style.setProperty('--p', Math.min(100,100 * time / length) + '%');
    seek.setAttribute('aria-valuetext', fmt(time) + ' of ' + fmt(Math.round(length)));
    $('#elapsed').textContent = fmt(time);
    $('#length').textContent = fmt(Math.round(length));
  }
  function failure() {
    message('Could not play ' + name(index) + '. Press Play to try again.');
    update();
  }
  async function start() {
    const token = serial;
    message('');
    if (audio.error) audio.load();
    audio.playbackRate = rate;
    try { await audio.play(); }
    catch (error) {
      if (token !== serial || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') message('Press Play to continue.');
      else failure();
      update();
    }
  }
  function choose(i, shouldPlay, resume = false) {
    if (i < 0 || i > last) return;
    serial++;
    audio.pause();
    index = i;
    restored = resume;
    message('');
    const track = tracks[i];
    audio.defaultPlaybackRate = rate;
    audio.src = track.src;
    audio.playbackRate = rate;
    art.src = track.image;
    art.className = i === 0 ? 'intro' : i === last ? 'author' : '';
    art.alt = track.alt;
    $('#heading').textContent = (numbered(i) ? name(i) + ' · ' : '') + track.title;
    $('#prev').disabled = i === 0;
    $('#next').disabled = i === last;
    rows.forEach((row, j) => row.setAttribute('aria-current', String(i === j)));
    update();
    clock();
    reveal();
    if (shouldPlay) start();
  }
  function seekTo(time) {
    if (!Number.isFinite(time)) return;
    const length = Number.isFinite(audio.duration) ? audio.duration : tracks[index].sec;
    audio.currentTime = Math.max(0, Math.min(length, time));
    restored = false;
    clock();
    update();
  }
  function skip(delta) { seekTo(audio.currentTime + delta); }
  $('#prev').onclick = () => choose(index - 1, !audio.paused);
  $('#next').onclick = () => choose(index + 1, !audio.paused);
  $('#back').onclick = () => skip(-15);
  $('#next15').onclick = () => skip(15);
  play.onclick = () => audio.paused || audio.ended ? start() : audio.pause();
  $('#speed').onchange = event => {
    rate = Number(event.target.value);
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
  };
  seek.oninput = () => seekTo(Number(seek.value));
  audio.onloadedmetadata = () => {
    audio.playbackRate = rate;
    if (Number.isFinite(audio.duration)) rows[index].lastChild.textContent = fmt(Math.round(audio.duration));
    clock();
  };
  audio.ontimeupdate = clock;
  audio.onpause = update;
  audio.onplay = update;
  audio.onerror = failure;
  audio.onplaying = () => {
    restored = false;
    save('chapter', String(index));
    update();
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: $('#heading').textContent, artist:'Scott Bradfield', album:'The Twelve Bobs of Christmas',
        artwork:[{src:new URL(tracks[index].image, document.baseURI).href, type:'image/jpeg'}]
      });
    }
  };
  audio.onended = () => {
    if (index < last && $('#auto').checked) choose(index + 1, true);
    else update();
  };
  if ('mediaSession' in navigator) {
    for (const [key,fn] of Object.entries({
      previoustrack: () => choose(index - 1, true), nexttrack: () => choose(index + 1, true),
      seekforward: () => skip(15), seekbackward: () => skip(-15), seekto: data => seekTo(data.seekTime)
    })) { try { navigator.mediaSession.setActionHandler(key, fn); } catch {} }
  }
  function enlarge(src, alt) {
    const image = $('#zoom img');
    image.src = src;
    image.alt = alt;
    zoom.showModal();
  }
  $('#scene').onclick = () => enlarge(art.src, art.alt);
  $('.cover').onclick = () => enlarge(cover, 'The Twelve Bobs of Christmas book cover');
  zoom.onclick = () => zoom.close();
  const hasSaved = saved !== null && Number.isInteger(+saved) && !!tracks[+saved];
  choose(hasSaved ? +saved : 0, false, hasSaved);
  requestAnimationFrame(reveal);
})();
