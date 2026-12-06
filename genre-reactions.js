(function () {
  'use strict';
  if (window.genre_react_ready) return;
  window.genre_react_ready = true;

  var W = { fire: 5, nice: 4, think: 3, bore: 2, shit: 1 };
  var MIN_VOTES = 20;   // минимум реакций
  var PAGES = 3;        // страниц TMDB (по 20 фильмов)
  var CACHE_TTL = 6 * 3600 * 1000;

  var GENRES = [
    { id: 28, t: 'Боевик' }, { id: 12, t: 'Приключения' },
    { id: 16, t: 'Мультфильм' }, { id: 35, t: 'Комедия' },
    { id: 80, t: 'Криминал' }, { id: 99, t: 'Документальный' },
    { id: 18, t: 'Драма' }, { id: 10751, t: 'Семейный' },
    { id: 14, t: 'Фэнтези' }, { id: 36, t: 'История' },
    { id: 27, t: 'Ужасы' }, { id: 10402, t: 'Музыка' },
    { id: 9648, t: 'Детектив' }, { id: 10749, t: 'Мелодрама' },
    { id: 878, t: 'Фантастика' }, { id: 53, t: 'Триллер' },
    { id: 10752, t: 'Военный' }, { id: 37, t: 'Вестерн' }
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

  function getMovies(genreId, cb) {
    var all = [], left = PAGES;
    for (var p = 1; p <= PAGES; p++) (function (page) {
      var net = new Lampa.Reguest();
var url = Lampa.TMDB.api(
  'discover/movie?api_key=' + encodeURIComponent(Lampa.TMDB.key()) +
  '&with_genres=' + genreId +
  '&sort_by=vote_count.desc&language=ru-RU&page=' + page);
      var fin = function (res) {
        all = all.concat(res || []);
        if (--left === 0) cb(all);
      };
      net.silent(url, function (j) { fin(j && j.results); }, function () { fin([]); });
    })(p);
  }

  function rateGenre(genreId, done) {
    var key = 'genre_react_v2_' + genreId;
    var cache = Lampa.Storage.get(key, '');
    if (cache && cache.time && Date.now() - cache.time < CACHE_TTL)
      return done(cache.data);

    getMovies(genreId, function (movies) {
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
        Lampa.Storage.set(key, { time: Date.now(), data: res });
        done(res);
      }
      next();
    });
  }

  function showResults(genre, list) {
    if (!list.length) return Lampa.Noty.show('Нет фильмов с достаточным числом реакций');
    var items = list.map(function (x, i) {
      return {
        title: (i + 1) + '. ' + x.title + (x.year ? ' (' + x.year + ')' : ''),
        subtitle: '★ ' + (x.rating * 2).toFixed(1) + ' / 10 · реакций: ' + x.votes,
        item: x
      };
    });
    Lampa.Select.show({
      title: genre.t + ' — рейтинг по реакциям',
      items: items,
      onBack: function () { pickGenre(); },
      onSelect: function (a) {
        Lampa.Activity.push({
          url: '', component: 'full', id: a.item.id, method: 'movie',
          card: a.item.card, source: 'tmdb'
        });
      }
    });
  }

  function pickGenre() {
    Lampa.Select.show({
      title: 'Рейтинг по реакциям: жанр',
      items: GENRES.map(function (g) { return { title: g.t, genre: g }; }),
      onBack: function () { Lampa.Controller.toggle('menu'); },
      onSelect: function (a) {
        Lampa.Noty.show('Считаю рейтинг: ' + a.genre.t + '…');
        rateGenre(a.genre.id, function (list) { showResults(a.genre, list); });
      }
    });
  }

  function init() {
    var btn = $('<li class="menu__item selector"><div class="menu__text">Рейтинг по реакциям</div></li>');
    btn.on('hover:enter', pickGenre);
    $('.menu .menu__list').eq(0).append(btn);
  }

  if (window.appready) init();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
})();
