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
    var v = 0, s = 0, counts = {fire:0, nice:0, think:0, bore:0, shit:0};
    (list || []).forEach(function (r) {
      var c = +r.counter || 0;
      if (Object.prototype.hasOwnProperty.call(counts, r.type)) counts[r.type] += c;
      v += c; s += c * (W[r.type] || 0);
    });
    return { counts: counts, votes: v, avg: v ? s / v : 0 };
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
    var key = 'genre_react_v4_' + period.end + '_' + genreId;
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
            rating: rating, votes: x.r.votes, counts: x.r.counts, card: x.m
          };
        }).sort(function (a, b) { return b.rating - a.rating; });
        if (res.length) Lampa.Storage.set(key, { time: Date.now(), data: res });
        done(res);
      }
      next();
    });
  }

  function showFilm(period, genre, list, x) {
    var data = x.card || {};
    function field(label, value) {
      var row = $('<div class="selectbox-item selector"></div>');
      $('<div></div>').css({fontWeight:'bold'}).text(label).appendTo(row);
      var body = $('<div></div>').css({marginTop:'.25em', whiteSpace:'normal', lineHeight:'1.4'}).text(value).appendTo(row);
      return {title:label, html:row, body:body, noenter:true};
    }
    var country = field('Страны производства', 'Загрузка…');
    var names = {10770:'Телефильм'};
    GENRES.forEach(function(g) { names[g.id] = g.t; });
    var genres = field('Жанры', (data.genre_ids || []).map(function(id){return names[id];}).filter(Boolean).join(', ') || 'Загрузка…');
    var reactions = field('Реакции зрителей', '');
    reactions.body.css({display:'flex', flexWrap:'wrap'});
    [['fire','🔥'],['nice','🙂'],['think','🤔'],['bore','🥱'],['shit','💩']].forEach(function(r){
      var group = $('<span></span>').css({display:'inline-flex',alignItems:'center',marginRight:'.8em'}).appendTo(reactions.body);
      var icon = $('<img>').css({width:'1.6em',height:'1.6em',marginRight:'.2em'}).attr('alt',r[1]).appendTo(group);
      icon.one('error',function(){ $(this).replaceWith($('<span></span>').text(r[1])); }).attr('src', Lampa.Utils.protocol()+Lampa.Manifest.cub_domain+'/img/reactions/'+r[0]+'.svg');
      $('<span></span>').text(String(x.counts[r[0]] || 0)).appendTo(group);
    });
    var overview = field('Описание', data.overview || 'Загрузка…');
    var header = $('<div class="selectbox-item selector"></div>').css({display:'flex',alignItems:'center',whiteSpace:'normal'});
    var info = $('<div></div>').css({flex:'1',minWidth:0,overflowWrap:'break-word'}).appendTo(header);
    [country, genres].forEach(function(f,i){
      var section = $('<div></div>').css({marginTop:i ? '.9em' : 0}).appendTo(info);
      section.append(f.html.children());
    });
    var posterPath = '';
    function setPoster(path){
      if(!path || posterPath === path) return;
      posterPath = path;
      var image = $('<img alt="">').css({display:'block',width:'12em',maxWidth:'44%',height:'auto',flex:'0 1 auto',borderRadius:'.3em',marginRight:'1em'});
      image.one('error',function(){ $(this).remove(); });
      header.prepend(image);
      image.attr('src', Lampa.TMDB.image('t/p/w500/' + path.replace(/^\/+/, '')));
    }
    setPoster(data.poster_path);
    var closed = false;
    var card = $.extend({}, data, {id:x.id, source:'tmdb', media_type:'movie'});
    $('<div></div>').text('OK — открыть карточку фильма').css({marginTop:'.8em',opacity:'.75'}).appendTo(info);
    var bookmark = {title:'В закладках', checkbox:true, checked:!!Lampa.Favorite.check(card).book};
    Lampa.Select.show({
      title:x.title + (x.year ? ' ('+x.year+')' : ''),
      items:[{title:x.title,html:header,action:'open'}, bookmark, reactions, overview, {title:'← К списку фильмов'}],
      onCheck:function(){
        Lampa.Favorite.toggle('book', card);
        Lampa.Noty.show(bookmark.checked ? 'Фильм добавлен в закладки' : 'Фильм удалён из закладок');
      },
      onSelect:function(a){
        if(a.action !== 'open') return back();
        closed=true;
        Lampa.Activity.push({url:'', component:'full', id:x.id, method:'movie', card:card, source:'tmdb'});
      },
      onBack:back
    });
    function back(){ if(closed) return; closed=true; showResults(period,genre,list,x.id); }
    function fill(d){
      if(closed) return;
      if(!posterPath) setPoster(d.poster_path);
      var countries = (d.production_countries || []).map(function(c){
        try {return new Intl.DisplayNames(['ru'],{type:'region'}).of(c.iso_3166_1) || c.name;} catch(e){return c.name;}
      }).filter(Boolean);
      country.body.text(countries.join(', ') || (d.id ? 'Не указаны' : 'Не удалось загрузить'));
      var labels = (d.genres || []).map(function(g){return g.name;}).filter(Boolean);
      if(labels.length) genres.body.text(labels.join(', '));
      else if(genres.body.text()==='Загрузка…') genres.body.text('Нет данных');
      overview.body.text(d.overview || data.overview || 'Описание недоступно');
    }
    if(x.details) return fill(x.details);
    var net = new Lampa.Reguest();
    net.timeout(10000);
    net.silent(Lampa.TMDB.api('movie/'+x.id+'?api_key='+encodeURIComponent(Lampa.TMDB.key())+'&language=ru-RU'), function(d){if(d && d.id) x.details=d; fill(d || {});}, function(){fill({});});
  }

  function showResults(period, genre, list, focusId) {
    if (!list.length) return Lampa.Noty.show('Нет фильмов с достаточным числом реакций');
    var items = list.map(function (x, i) {
      var title = (i + 1) + '. ' + x.title + (x.year ? ' (' + x.year + ')' : '');
      var subtitle = '★ ' + (x.rating * 2).toFixed(1) + ' / 10 · реакций: ' + x.votes;
      var row = $('<div class="selectbox-item selector"></div>').css({display:'flex', alignItems:'center'});
      var slot = $('<div aria-hidden="true"></div>').css({width:'4em', height:'6em', flex:'0 0 4em', marginRight:'0.7em', overflow:'hidden', borderRadius:'0.16em', background:'rgba(128,128,128,0.18)'}).appendTo(row);
      var path = x.card && x.card.poster_path;
      if (path) {
        var url = Lampa.TMDB.image('t/p/w92/' + path.replace(/^\/+/, ''));
        $('<img alt="">').css({display:'block', width:'100%', height:'100%', objectFit:'cover'})
          .one('error', function () { $(this).remove(); }).attr('src', url).appendTo(slot);
      }
      var text = $('<div></div>').css({minWidth:0, flex:'1'}).appendTo(row);
      $('<div class="selectbox-item__title"></div>').text(title).appendTo(text);
      $('<div class="selectbox-item__subtitle"></div>').text(subtitle).appendTo(text);
      return {title:title, subtitle:subtitle, html:row, selected:x.id === focusId, item:x};
    });
    Lampa.Select.show({
      title: period.title + ' · ' + genre.t + ' — рейтинг по реакциям',
      items: items,
      onBack: function () { pickGenre(period); },
      onSelect: function (a) {
        showFilm(period, genre, list, a.item);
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
