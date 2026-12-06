(function () {
  'use strict';
  if (window.genre_react_ready) return;
  window.genre_react_ready = true;

  var W = { fire: 5, nice: 4, think: 3, bore: 2, shit: 1 };
  var MIN_VOTES = 20;   // минимум реакций
  var PAGES = 3;        // страниц TMDB (по 20 фильмов)
  var CACHE_TTL = 6 * 3600 * 1000;

  var PERIODS = [
    {"title": "2028", "start": 2028, "end": 2028},
    {"title": "2027", "start": 2027, "end": 2027},
    {"title": "2026", "start": 2026, "end": 2026},
    {"title": "2021–2025", "start": 2021, "end": 2025},
    {"title": "2016–2020", "start": 2016, "end": 2020},
    {"title": "2011–2015", "start": 2011, "end": 2015},
    {"title": "2006–2010", "start": 2006, "end": 2010},
    {"title": "2001–2005", "start": 2001, "end": 2005},
    {"title": "1991–2000", "start": 1991, "end": 2000},
    {"title": "До 1990 года включительно", "start": 0, "end": 1990}
  ];

  var GENRES = [
    { id: 53, t: 'Триллеры' },
    { id: 878, t: 'Фантастика' },
    { id: 12, t: 'Приключение' },
    { id: 28, t: 'Боевик' },
    { id: 16, t: 'Мультфильм' },
    { id: 35, t: 'Комедия' },
    { id: 80, t: 'Криминал' },
    { id: 99, t: 'Документальный' },
    { id: 18, t: 'Драма' },
    { id: 10751, t: 'Семейный' },
    { id: 14, t: 'Фэнтези' },
    { id: 36, t: 'История' },
    { id: 27, t: 'Ужасы' },
    { id: 10402, t: 'Музыка' },
    { id: 9648, t: 'Детектив' },
    { id: 10749, t: 'Мелодрама' },
    { id: 10752, t: 'Военный' },
    { id: 37, t: 'Вестерн' }
  ];

  function calc(list) {
    var v = 0, s = 0;
    (list || []).forEach(function (r) {
      var c = +r.counter || 0;
      v += c; s += c * (W[r.type] || 0);
    });
    return { votes: v, avg: v ? s / v : 0 };
  }

  function getReactions(id, cb) {
    var net = new Lampa.Reguest();
    var url = Lampa.Utils.protocol() + Lampa.Manifest.cub_domain +
              '/api/reactions/get/movie_' + id;
    net.silent(url, function (j) { cb(calc(j && j.result)); },
                    function () { cb(null); });
  }

  function getMovies(period, genreId, cb) {
    var all = [], left = PAGES;
    for (var p = 1; p <= PAGES; p++) (function (page) {
      var net = new Lampa.Reguest();
var url = Lampa.TMDB.api(
  'discover/movie?api_key=' + encodeURIComponent(Lampa.TMDB.key()) +
  '&with_genres=' + genreId +
  (period.start ? '&primary_release_date.gte=' + period.start + '-01-01' : '') +
  '&primary_release_date.lte=' + period.end + '-12-31' +
  '&sort_by=vote_count.desc&language=ru-RU&page=' + page);
      var fin = function (res) {
        all = all.concat(res || []);
        if (--left === 0) cb(all);
      };
      net.silent(url, function (j) { fin(j && j.results); }, function () { fin([]); });
    })(p);
  }

  function rateGenre(period, genreId, done) {
    var key = 'genre_react_v3_' + period.end + '_' + genreId;
    var cache = Lampa.Storage.get(key, '');
    if (cache && cache.time && Date.now() - cache.time < CACHE_TTL)
      return done(cache.data);

    getMovies(period, genreId, function (movies) {
      var out = [], queue = movies.slice(), active = 0, LIMIT = 5, finished = 0;
      var total = queue.length;
      if (!total) {
  return Lampa.Noty.show('TMDB не вернул фильмы. До проверки реакций CUB не дошло.');
}

      function next() {
        while (active < LIMIT && queue.length) {
          (function (m) {
            active++;
            getReactions(m.id, function (r) {
              active--; finished++;
              if (r && r.votes >= MIN_VOTES) out.push({ m: m, r: r });
              if (finished === total) return finish();
              next();
            });
          })(queue.shift());
        }
      }

      function finish() {
        var C = out.length
          ? out.reduce(function (a, x) { return a + x.r.avg; }, 0) / out.length : 0;
        var res = out.map(function (x) {
          var rating = (x.r.votes * x.r.avg + MIN_VOTES * C) / (x.r.votes + MIN_VOTES);
          return {
            id: x.m.id, title: x.m.title, year: (x.m.release_date || '').slice(0, 4),
            rating: rating, votes: x.r.votes, card: x.m
          };
        }).sort(function (a, b) { return b.rating - a.rating; });
        if (res.length) Lampa.Storage.set(key, { time: Date.now(), data: res });
        done(res);
      }
      next();
    });
  }

  function showResults(period, genre, list) {
    if (!list.length) return Lampa.Noty.show('Нет фильмов с достаточным числом реакций');
    var items = list.map(function (x, i) {
      var title = (i + 1) + '. ' + x.title + (x.year ? ' (' + x.year + ')' : '');
      var subtitle = '★ ' + (x.rating * 2).toFixed(1) + ' / 10 · реакций: ' + x.votes;
      var row = $('<div class="selectbox-item selector"></div>').css({display:'flex', alignItems:'center'});
      var slot = $('<div aria-hidden="true"></div>').css({width:'2em', height:'3em', flex:'0 0 2em', marginRight:'0.7em', overflow:'hidden', borderRadius:'0.16em', background:'rgba(128,128,128,0.18)'}).appendTo(row);
      var path = x.card && x.card.poster_path;
      if (path) {
        var url = Lampa.TMDB.image('t/p/w92/' + path.replace(/^\/+/, ''));
        $('<img alt="">').css({display:'block', width:'100%', height:'100%', objectFit:'cover'})
          .one('error', function () { $(this).remove(); }).attr('src', url).appendTo(slot);
      }
      var text = $('<div></div>').css({minWidth:0, flex:'1'}).appendTo(row);
      $('<div class="selectbox-item__title"></div>').text(title).appendTo(text);
      $('<div class="selectbox-item__subtitle"></div>').text(subtitle).appendTo(text);
      return {title:title, subtitle:subtitle, html:row, item:x};
    });
    Lampa.Select.show({
      title: period.title + ' · ' + genre.t + ' — рейтинг по реакциям',
      items: items,
      onBack: function () { pickGenre(period); },
      onSelect: function (a) {
        Lampa.Activity.push({
          url: '', component: 'full', id: a.item.id, method: 'movie',
          card: a.item.card, source: 'tmdb'
        });
      }
    });
  }

  function pickGenre(period) {
    Lampa.Select.show({
      title: period.title + ' — выберите жанр',
      items: GENRES.map(function (g) { return { title: g.t, genre: g }; }),
      onBack: pickPeriod,
      onSelect: function (a) {
        Lampa.Noty.show('Считаю рейтинг: ' + a.genre.t + '…');
        rateGenre(period, a.genre.id, function (list) { showResults(period, a.genre, list); });
      }
    });
  }

  function pickPeriod() {
    Lampa.Select.show({
      title: 'Рейтинг по реакциям: год выхода',
      items: PERIODS,
      onSelect: function (period) { pickGenre(period); },
      onBack: function () { Lampa.Controller.toggle('menu'); }
    });
  }

  function init() {
    var btn = $('<li class="menu__item selector"><div class="menu__text">Рейтинг по реакциям</div></li>');
    btn.on('hover:enter', pickPeriod);
    $('.menu .menu__list').eq(0).append(btn);
  }

  if (window.appready) init();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
})();
