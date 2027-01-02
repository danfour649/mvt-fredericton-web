/* MVT Fredericton radio — one engine for the whole site.
 *
 * The music presets stream from the assets host. MVTF's fictional
 * local reports live under /audio/mvtf/. The shared player lasts
 * as long as the page does, so the radio keeps playing while
 * you drive the 2D game or browse Models / Maps / the 3D tab. Two
 * UIs drive it: the full head unit in the FM tab (index.html) and the
 * mini player in the site header (mountMini below, also used by the
 * standalone /3d/ page).
 *
 * Plain script, no bundling: index.html and /3d/ both load it
 * with <script src="/radio.js">, then call MVTRadio.init().
 *
 * While a track is playing, <body> carries .fm-on — the 2D game
 * watches it and silences its own synthesized car radio.
 *
 * First load of the 2D game (Daniel, 2026-11-29): the page opts in
 * with init({ autoplay: true }) and the radio starts ITSELF on
 * CFOR instead of leaving the game's sounds in front.
 * Browsers block sound before the first tap, so init tries to play
 * at once and, when that is refused, starts on the visitor's first
 * tap or keypress anywhere. Any deliberate radio control (pause,
 * tune, skip) cancels the autostart for good — the radio never
 * fights the listener. Other pages (e.g. /3d/) don't opt in.
 * Exception (2026-11-30): the fresh autostart never fires for the
 * Maps / Models / 3D views — see _autoplayBlocked. A song already
 * playing still resumes there; a silent visit stays silent.
 */
(function () {
  'use strict';
  if (window.MVTRadio) return;

  var BASE = 'https://mvtf-assets.vercel.app/songs/';
  // Track entries are [title, file] — the NB-derivative songs carry a
  // third element, an 'Inspired by <act>' credit the FM tab's playlist
  // renders beside the title (Daniel, 2026-12-01: the bands that
  // inspired the derivative batches are acknowledged on the dial).
  // Presets mirror the MVTF6 game dial where it has a match (CROC,
  // CHSR, CFHA, CFLO, CFSE) plus CKCH for the church pack, CXMS,
  // the seasonal Christmas channel (added 2026-12-02), CHOP,
  // the hip hop channel (added 2026-12-04), CTRP, the hard
  // rap channel (added 2026-12-05), CFOR, the Wolastoq
  // Classical channel (added 2026-12-24, FIRST on the dial and
  // the default station, at Daniel's order), and CBAS, the
  // bass & club bangers dance channel (added 2026-12-25,
  // after CTRP; Bump It Freddy and Who Said Stop? moved there
  // from CTRP at Daniel's order — CTRP stays hard rap).
  var STATIONS = [
    { call: 'CFOR', freq: '99.5', name: 'Wolastoq Classical', tracks: [
      ['Wolastoq Star Sanctuary', 'wolastoq-star-sanctuary.ogg'],
      ['Stalingrad Overture - Fredericton 2026', 'stalingrad-overture.ogg'],
      ['Nocturne for Queen Street in Snow', 'nocturne-for-queen-street.ogg'],
      ['The Green at Dawn', 'the-green-at-dawn.ogg'],
      ['Odell Park in Autumn', 'odell-park-in-autumn.ogg'],
      ['Killarney Lake - Ice and Pine', 'killarney-lake-ice-and-pine.ogg'],
      ['Wolastoq in Spring Flood', 'wolastoq-in-spring-flood.ogg'],
      ['Officers Square Winter Waltz', 'officers-square-winter-waltz.ogg'],
      ['Cathedral Spire Over the River', 'cathedral-spire-over-the-river.ogg'],
      ['Wolastoq Counterpoint', 'wolastoq-counterpoint.ogg', 'Inspired by Johann Sebastian Bach'],
      ['Coronation Anthem for a River City', 'coronation-anthem-for-a-river-city.ogg', 'Inspired by George Frideric Handel'],
      ['Spring Flood on the Wolastoq', 'spring-flood-on-the-wolastoq.ogg', 'Inspired by Antonio Vivaldi'],
      ['Divertimento for Officers Square', 'divertimento-for-officers-square.ogg', 'Inspired by Wolfgang Amadeus Mozart'],
      ['Heroic Symphony for Fredericton', 'heroic-symphony-for-fredericton.ogg', 'Inspired by Ludwig van Beethoven'],
      ['Piano Concerto for a Winter City', 'piano-concerto-for-a-winter-city.ogg', 'Inspired by Frédéric Chopin'],
      ['Waltz of the Snowflakes', 'waltz-of-the-snowflakes.ogg', 'Inspired by Pyotr Ilyich Tchaikovsky'],
      ['Moonlight on the Wolastoq', 'moonlight-on-the-wolastoq.ogg', 'Inspired by Claude Debussy']
    ]},
    { call: 'CROC', freq: '98.5', name: 'Classic Rock', tracks: [
      ['Callie (506-555-0169)', 'callie-506-cr2.ogg'],
      ['High Water', 'high-water.ogg'],
      ['Harmony Corruption', 'harmony-corruption.ogg'],
      ['Fredericton (Bam Bam)', 'fredericton-bambam-a.ogg'],
      ['He Took My Name at Marysville', 'he-took-my-name-at-marysville.ogg'],
      ['Perth-Andover Blues', 'perth-anderover-blues.ogg', 'Inspired by Matt Andersen'],
      ['Steam Off the Radiator', 'steam-off-the-radiator.ogg', 'Inspired by Radiator Nate and the Busy Boys'],
      ["Monoxide Heart (Moncton '97)", 'monoxide-heart.ogg', 'Inspired by The Monoxides'],
      ['Dorchester Blues', 'dorchester-blues.ogg', 'Inspired by Matt Minglewood'],
      ['Jangle on the Green', 'jangle-on-the-green.ogg', 'Inspired by Sloan'],
      ['Leather Jacket Weather', 'leather-jacket-weather.ogg', 'Inspired by The Ramones'],
      ['Too Cold to Care', 'too-cold-to-care.ogg', 'Inspired by The Ramones'],
      ['Three Chords on King Street', 'three-chords-on-king-street.ogg', 'Inspired by The Ramones'],
      ['Seven Fifty at the Aitken', 'seven-fifty-at-the-aitken.ogg', 'Inspired by Rush'],
      ['Banned from the Aitken', 'banned-from-the-aitken.ogg', 'Inspired by Green Day'],
      ['Cornelia Webster', 'cornelia-webster.ogg', 'Inspired by The Tragically Hip']
    ]},
    { call: 'CHSR', freq: '97.9', name: 'Campus / Grunge', tracks: [
      ['Beach Goth Party', 'beach-goth-party.ogg'],
      ['Harmony Corruption', 'harmony-corruption.ogg'],
      ['Fiesta on the Wolastoq', 'fiesta-on-the-wolastoq.ogg'],
      ['Woke Up in the Snowbank', 'woke-up-in-the-snowbank.ogg'],
      ['The Bridge Is Breathing', 'the-bridge-is-breathing.ogg'],
      ['Thick Enough', 'thick-enough.ogg'],
      ['Get Me Out of My Mind', 'get-me-out-of-my-mind.ogg'],
      ['Drawn Back Down', 'drawn-back-down.ogg'],
      ['Art School Arson (Sellout Season)', 'art-school-arson.ogg', 'Inspired by Motherhood'],
      ['Chill at the Tannery', 'chill-at-the-tannery.ogg', 'Inspired by Chillteens'],
      ['Hard Charge up Smythe', 'hard-charge-up-smythe.ogg', 'Inspired by Hard Charger'],
      ['Snowed In on Mountain Road', 'snowed-in-on-mountain-road.ogg', 'Inspired by Julie Doiron'],
      ['Viral Geometry', 'viral-geometry.ogg', 'Inspired by Omnivide'],
      ['Ça Sent le Moulin', 'ca-sent-le-moulin.ogg', 'Inspired by Nirvana'],
      ['All My Girls', 'all-my-girls.ogg', 'Inspired by The Kid LAROI'],
      ["Say I Don't", 'say-i-dont.ogg', 'Inspired by Ashe']
    ]},
    { call: 'CFHA', freq: '91.7', name: 'Folk & Roots', tracks: [
      ['Eight Metres Rising (The 2018 Freshet)', 'eight-metres-rising.ogg'],
      ["Marysville (Boss Gibson's Town)", 'marysville.ogg'],
      ['Two Days on the Nashwaak (1696)', 'two-days-on-the-nashwaak.ogg'],
      ['Twenty Shillings (Benedict Arnold)', 'twenty-shillings.ogg'],
      ['Pointe-Sainte-Anne (1759)', 'pointe-sainte-anne.ogg'],
      ['Fiesta on the Wolastoq', 'fiesta-on-the-wolastoq.ogg'],
      ['Wax Cylinder', 'wax-cylinder.ogg', 'Inspired by Jeremy Dutcher'],
      ['The Grand Manan Bandits', 'the-grand-manan-bandits.ogg', 'Inspired by Sam Salmon and the Grand Manan Bandits'],
      ['Aberdeen Loops', 'aberdeen-loops.ogg', 'Inspired by Leandra Gold'],
      ["Stompin' on the Wolastoq", 'stompin-on-the-wolastoq.ogg', "Inspired by Stompin' Tom Connors"],
      ['Playhouse to Parliament', 'playhouse-to-parliament.ogg', 'Inspired by David Myles'],
      ['One More Cast', '/audio/one-more-cast.mp3']
    ]},
    { call: 'CFLO', freq: '94.3', name: 'Soul & World', tracks: [
      ["One Good Eye (Willie O'Ree)", 'one-good-eye.ogg'],
      ['Light the River (Diwali in Fredericton)', 'light-the-river.ogg'],
      ['Saturday Morning (Boyce Market)', 'saturday-morning-boyce-market.ogg'],
      ['Velvet Painting (Yard Sale Glamour)', 'velvet-painting.ogg', 'Inspired by Kitsch'],
      ['Funky Bus to Keswick Ridge', 'funky-bus-to-keswick-ridge.ogg', 'Inspired by Grand Theft Bus'],
      ['Castle Walls', 'castle-walls.ogg', 'Inspired by Wolf Castle'],
      ['Naija to New Brunswick', 'naija-to-new-brunswick.ogg'],
      ['Dabke at the Delta', 'dabke-at-the-delta.ogg'],
      ['Salsa on George Street', 'salsa-on-george-street.ogg'],
      ['Karaoke Kings', 'karaoke-kings.ogg'],
      ['Perogies and Fiddles', 'perogies-and-fiddles.ogg'],
      ['Decal on the Civic', 'decal-on-the-civic.ogg']
    ]},
    { call: 'CFSE', freq: '89.5', name: 'Francophone', tracks: [
      ['Ej Drive à Fredericton', 'ej-drive-a-fredericton.ogg'],
      ['Quinze-Août (Fais du Bruit)', 'quinze-aout.ogg'],
      ['Le Reel de Paquetville', 'le-reel-de-paquetville.ogg'],
      ['Mon Truck, Mon Ski-Doo, Ma Blonde', 'mon-truck.ogg'],
      ['Bleu Nuit', 'bleu-nuit.ogg', 'Inspired by Roch Voisine'],
      ["Ça Roule à l'Envers", 'ca-roule-a-lenvers.ogg'],
      ['Banjo dans le Pickup', 'banjo-dans-le-pickup.ogg', 'Inspired by Lisa LeBlanc'],
      ['Les Trois Soeurs de la Baie', 'les-trois-soeurs-de-la-baie.ogg', 'Inspired by Les Hay Babies'],
      ['Moontune sur la Main', 'moontune-sur-la-main.ogg', 'Inspired by Les Moontunes'],
      ['Coeur de Madawaska', 'coeur-de-madawaska.ogg', 'Inspired by Roch Voisine'],
      ['Patente-moi un Char', 'patente-moi-un-char.ogg', 'Inspired by La Patente'],
      ['Homard Drive-Thru', 'homard-drive-thru.ogg', 'Inspired by Radio Radio']
    ]},
    { call: 'CKCH', freq: '102.9', name: 'Sunday / Church', tracks: [
      ['Seventy-One Years to the Water', 'seventy-one-years-to-the-water.ogg'],
      ['O King of Mercy', 'o-king-of-mercy-a.ogg'],
      ['Put Not Your Trust in Princes', 'put-not-your-trust-in-princes.ogg'],
      ['When Evening Falls', 'when-evening-falls.ogg'],
      ['God of the Living Waters', 'god-of-the-living-waters.ogg'],
      ['Cod Be With You', 'cod-be-with-you.ogg'],
      ['Bless Me Father', 'bless-me-father.ogg'],
      ['Sunday-sized Pour', 'sunday-sized-pour.ogg'],
      ['Just a Drop', 'just-a-drop.ogg'],
      ['Come and Adore Him, Fredericton', 'come-and-adore-him-fredericton.ogg']
    ]},
    { call: 'CXMS', freq: '106.9', name: 'MVT Christmas', tracks: [
      ["Santa's Stuck on the Westmorland Bridge", 'santas-stuck-on-the-westmorland-bridge.ogg'],
      ['Library Lights', 'library-lights.ogg'],
      ["Réveillon su' la Main", 'reveillon-su-la-main.ogg'],
      ["Stompin' on the Wolastoq x The Twelve Days of Christmas (Mashup)", 'stompin-x-twelve-days-mashup.ogg'],
      ['Just a Drop x Silent Night (Mashup)', 'just-a-drop-x-silent-night-mashup.ogg'],
      ["Stompin' on the Wolastoq x God Rest Ye Merry Gentlemen (Mashup)", 'stompin-x-god-rest-ye-mashup.ogg'],
      ['Last Bus Home on Christmas Eve', 'last-bus-home-on-christmas-eve.ogg'],
      ['Zamboni Christmas', 'zamboni-christmas.ogg'],
      ['Minuit à Fredericton', 'minuit-a-fredericton.ogg'],
      ["Snowplow Driver's Christmas Morning", 'snowplow-drivers-christmas-morning.ogg'],
      ['Lights on the Walking Bridge', 'lights-on-the-walking-bridge.ogg'],
      ["Officers' Square Skate", 'officers-square-skate.ogg'],
      ['Christmas at Killarney Lake', 'christmas-at-killarney-lake.ogg'],
      ['Rudy the Red-Nosed Moose', 'rudy-the-red-nosed-moose.ogg']
    ]},
    { call: 'CHOP', freq: '107.9', name: 'Hip Hop', tracks: [
      ['Westmorland Sabotage', 'westmorland-sabotage.ogg', 'Inspired by the Beastie Boys'],
      ['Old Woodstock Road', 'old-woodstock-road.ogg', 'Inspired by Lil Nas X'],
      ['Voice of the Wolastoq', 'voice-of-the-wolastoq.ogg', 'Inspired by Public Enemy'],
      ['North Side Dream', 'north-side-dream.ogg', 'Inspired by The Notorious B.I.G. & Ceeb Dread'],
      ['Ice, Ice Freddy', 'ice-ice-freddy.ogg', 'Inspired by Vanilla Ice'],
      ["Can't Plow This", 'cant-plow-this.ogg', 'Inspired by MC Hammer'],
      ['Snow Digger', 'snow-digger.ogg', 'Inspired by Kanye West'],
      ['Wolastoq State of Mind', 'wolastoq-state-of-mind.ogg', 'Inspired by Jay-Z & Ceeb Dread'],
      ['506 Nights', '506-nights.ogg', 'Inspired by Drake']
    ]},
    { call: 'CTRP', freq: '107.5', name: 'Hard Rap', tracks: [
      ['Fred City Drill', 'fred-city-drill.ogg', 'Inspired by Chief Keef'],
      ['Tannery Nights', 'tannery-nights.ogg', 'Inspired by Tyga'],
      ['Purple Rain on Prospect', 'purple-rain-on-prospect.ogg', 'Inspired by Future'],
      ['Top in the 506', 'top-in-the-506.ogg', 'Inspired by YoungBoy Never Broke Again'],
      ['Savage on the South Side', 'savage-on-the-south-side.ogg', 'Inspired by 21 Savage'],
      ['North Side G-Funk', 'north-side-g-funk.ogg', 'Inspired by Dr. Dre'],
      ['Brookside Dogg', 'brookside-dogg.ogg', 'Inspired by Snoop Dogg'],
      ['Killarney Lake Haze', 'killarney-lake-haze.ogg', 'Inspired by Cypress Hill'],
      ['Bass on Northumberland', 'bass-on-northumberland.ogg', 'Inspired by 2 Live Crew'],
      ['Hanwell Road Story', 'hanwell-road-story.ogg', 'Inspired by Slick Rick']
    ]},
    { call: 'CBAS', freq: '98.3', name: 'Bass', tracks: [
      ['Bump It Freddy', 'bump-it-freddy.ogg', 'Inspired by Lil Jon & The East Side Boyz'],
      ['Who Said Stop?', 'who-said-stop.ogg', 'Inspired by DJ Snake & Lil Jon'],
      ["Snap 'Em, Freddy", 'snap-em-freddy.ogg', 'Inspired by Lil Jon'],
      ['Rock Them Hips', 'rock-them-hips.ogg', 'Inspired by Crime Mob'],
      ['Back It Up on Brunswick', 'back-it-up-on-brunswick.ogg', 'Inspired by Juvenile'],
      ['All Night on York', 'all-night-on-york.ogg', 'Inspired by Khia'],
      ['Down to the Floor, Freddy', 'down-to-the-floor-freddy.ogg', 'Inspired by Flo Rida'],
      ['Pon de Wolastoq', 'pon-de-wolastoq.ogg', 'Inspired by Elephant Man'],
      ['No Broke Boys in Freddy', 'no-broke-boys-in-freddy.ogg', 'Inspired by Disco Lines & Tinashe'],
      ['No Broke Boys in Freddy (Take 2)', 'no-broke-boys-in-freddy-take-2.ogg', 'Inspired by Disco Lines & Tinashe'],
      ['Rent Paid, Freddy', 'rent-paid-freddy.ogg', 'Inspired by Disco Lines & Tinashe'],
      ['Wolastoq Percolator', 'wolastoq-percolator.ogg', 'Inspired by Cajmere'],
      ['Grind Slow, Freddy', 'grind-slow-freddy.ogg', 'Inspired by Juvenile'],
      ['After Dark on Smythe', 'after-dark-on-smythe.ogg', 'Inspired by Trillville'],
      ['Grind With Me, Freddy', 'grind-with-me-freddy.ogg', 'Inspired by Pretty Ricky'],
      ['Fell in Love at the Club', 'fell-in-love-at-the-club.ogg', 'Inspired by T-Pain'],
      ['Bounce It Big on the South Side', 'bounce-it-big-on-the-south-side.ogg', 'Inspired by Magnolia Shorty']
    ]},
    // Append only: saved sessions use station indices. Each spoken clip
    // has a second of trailing silence for the early handoff below.
    { call: 'MVTF', freq: '99.9', name: 'Local Satire', tracks: mvtfRotation() }
  ];

  // Plan the whole show up front. The playlist, preloader, media keys and
  // 'ended' fallback all see the same next clip, even across a long pause.
  function mvtfRotation(previousKind) {
    var stories = [
      ['The Jam Line', '/audio/mvtf/market.mp3', 'Boyce Farmers Market'],
      ['Fredericton Calls In', '/audio/mvtf/calls.mp3', 'Vivienne & a neighbour'],
      ['Still Going Around', '/audio/mvtf/roundabout.mp3', 'Smythe Street'],
      ['I Know Your Cousin', '/audio/mvtf/odell.mp3', 'Odell Park'],
      ['The Riverfront Office', '/audio/mvtf/river.mp3', 'City Hall'],
      ['Just One More Chapter', '/audio/mvtf/library.mp3', 'Public library'],
      ['Five Minutes Away', '/audio/mvtf/uptown.mp3', 'Vivienne calls back'],
      ['A Quiet Game', '/audio/mvtf/rink.mp3', 'At the rink'],
      ['Three Patios, Four People', '/audio/mvtf/queen.mp3', 'Queen Street'],
      ['River View, Furnished', '/audio/mvtf/realtor.mp3', 'Rental report'],
      ['The Long Way Home', '/audio/mvtf/pedway.mp3', 'Walking bridge'],
      ['The Courtesy Jam', '/audio/mvtf/traffic.mp3', 'Bridge traffic'],
      ['Standing Guard', '/audio/mvtf/garrison.mp3', 'Officers’ Square'],
      ['The Garden Line: Aphids', '/audio/mvtf/garden-aphids.mp3', 'The Garden Line'],
      ['The Garden Line: Squirrels', '/audio/mvtf/garden-squirrels.mp3', 'The Garden Line'],
      ['The Garden Line: Drunk Waxwings', '/audio/mvtf/garden-waxwings.mp3', 'The Garden Line'],
      ['The Garden Line: The Odell Caller', '/audio/mvtf/garden-sasquatch.mp3', 'The Garden Line'],
      ['Lost and Found', '/audio/mvtf/lost.mp3', 'The Green']
    ];
    var groups = [
      shuffle([
        ['The Regent Street Cone', '/audio/mvtf/news-cone.mp3', 'Breaking news'],
        ['Negotiations at the Boat Launch', '/audio/mvtf/news-goose.mp3', 'Breaking news'],
        ['Change Downtown', '/audio/mvtf/news-meter.mp3', 'Breaking news']
      ]),
      shuffle([
        ['Halfway up College Hill', '/audio/mvtf/weather-hill.mp3', 'Weather'],
        ['The Laundry Forecast', '/audio/mvtf/weather-line.mp3', 'Weather'],
        ['Gusts out of Devon', '/audio/mvtf/weather-wind.mp3', 'Weather']
      ]),
      shuffle([
        ['The Stove Clock', '/audio/mvtf/time-oven.mp3', 'Time signal'],
        ['Nine More Minutes', '/audio/mvtf/time-snooze.mp3', 'Time signal'],
        ['The Maritime Goodbye', '/audio/mvtf/time-maritime.mp3', 'Time signal']
      ])
    ];
    function shuffle(items) {
      for (var i = items.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = items[i]; items[i] = items[j]; items[j] = tmp;
      }
      return items;
    }
    // Deal one of each kind per round. Avoid two forecasts (etc.)
    // in a row, even where two rounds or two rotations meet.
    var breaks = [];
    while (groups.length) {
      shuffle(groups);
      if (groups[0][0][2] === previousKind) groups.push(groups.shift());
      groups.forEach(function (group) {
        var clip = group.pop();
        breaks.push(clip);
        previousKind = clip[2];
      });
      groups = groups.filter(function (group) { return group.length; });
    }
    // Opening story, first break, then one or two stories between breaks.
    // Reserve the last story for the sign-off.
    var show = [stories.shift(), breaks.shift()];
    var gaps = breaks.map(function (_, i) { return i < stories.length - breaks.length - 1 ? 2 : 1; });
    shuffle(gaps).forEach(function (count) {
      show = show.concat(stories.splice(0, count), [breaks.shift()]);
    });
    return show.concat(stories);
  }

  // What a fresh page opens on (Daniel, 2026-12-24): CFOR, the
  // Wolastoq Classical station — and the starting song is RANDOM,
  // a fresh pick from the CFOR playlist on every new visit (no
  // fixed START.file). (Was CXMS / Santa's Stuck on the
  // Westmorland Bridge, Daniel 2026-12-03; before that CHSR /
  // Harmony Corruption, 2026-11-23.) Looked up by call sign, so
  // reordering the dial can't silently cue the wrong station. A
  // saved mid-song session still resumes where it left off (see
  // the session restore in init). Selected, not played — browsers
  // block sound before the visitor taps.
  function trackURL(file) { return file[0] === '/' ? file : BASE + file; }
  var START = { call: 'CFOR' };

  // Per-viewer convenience only: the volume.
  function recall(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function remember(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  // Session state: the radio persists across page-to-page
  // navigation (Daniel, 2026-11-29: going to the About page killed
  // a playing song — it should persist on all pages). A full page
  // load destroys the Audio element, so the cue (station, track,
  // position, playing, muted) is kept in sessionStorage and the
  // next page's init restores it and resumes — immediately where
  // the browser allows, on the first tap where it doesn't (the
  // autostart starter doubles as the resume path).
  function recallS(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function rememberS(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  // Song-to-song handoff (Daniel, 2026-12-06: in the background on
  // Android Chrome the radio "cuts out like something timed out" and
  // starts again the moment Chrome is reopened — every time on the
  // new song's opening seconds). One Audio element swapping src at
  // 'ended' leaves a gap with nothing playing while the next file
  // loads; a backgrounded Chrome treats that as the media session
  // ending and holds the page until it is visible again. The
  // engine now keeps a second element with the NEXT song preloaded
  // and starts it in the last HANDOFF_LEAD seconds of the current
  // one, pausing the outgoing song only once the new one is
  // actually playing, so something is always playing. The outgoing
  // song loses at most its final ~0.4 s (most songs end quiet, and
  // two songs on top of each other would be audible on the few
  // that don't). If a browser refuses the second element (iOS can
  // demand a tap per element), the old 'ended' → next path runs.
  var HANDOFF_LEAD = 0.4;

  function fmt(s) {
    if (!isFinite(s)) return '-:--';
    s = Math.max(0, Math.floor(s));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  var R = {
    stations: STATIONS,
    fmt: fmt,
    audio: null,
    _spare: null,      // the other element: next song preloaded (see HANDOFF_LEAD)
    _spareKey: null,   // 'si:ti' the spare holds, null when stale/empty
    _spareBad: null,   // 'si:ti' that failed to load: not retried on every tick
    _handoffTo: null,  // spare asked to play, not yet 'playing'
    _handoffFrom: null,
    _handoffTi: 0,
    _handoffOff: false, // the browser refused the spare: old path only
    _lastSave: 0,
    si: 0,
    ti: 0,
    failed: false,
    volumeControllable: true,
    _subs: [],
    _wasPlaying: false,

    init: function (opts) {
      if (opts && opts.autoplay) R._autoplay = true;
      if (R.audio) { if (R._autoplay) R._autoplayStart(); return R; }
      var a = R.audio = new Audio();
      a.preload = 'none';
      var spare = R._spare = new Audio();
      spare.preload = 'none';
      R._startOnRelease = !!(opts && opts.startOnRelease);
      var start = (opts && opts.start) || START;
      R.si = 0; R.ti = 0;
      STATIONS.forEach(function (st, i) {
        if (st.call !== start.call) return;
        R.si = i;
        if (start.file) {
          st.tracks.forEach(function (t, j) { if (t[1] === start.file) R.ti = j; });
        } else if (st.tracks.length) {
          // No fixed start song: randomize within the start station.
          R.ti = Math.floor(Math.random() * st.tracks.length);
        }
      });
      var vol = parseInt(recall('mvt-radio-volume') || '80', 10);
      if (!(vol >= 0 && vol <= 100)) vol = 80;
      // Restore the session cue if the visitor is mid-song on
      // another page of the site (see the persistence note above).
      var saved = null;
      try { saved = JSON.parse(recallS('mvt-radio-state') || 'null'); } catch (e) { saved = null; }
      if (!(opts && opts.start) && saved && Date.now() - (saved.ts || 0) < 2 * 3600 * 1000
          && STATIONS[saved.si] && STATIONS[saved.si].tracks[saved.ti]) {
        R.si = saved.si;
        R.ti = saved.ti;
        if (R.station().call === 'MVTF') {
          // The original four-track player saved just an index.
          var oldName = ['calls', 'river', 'queen', 'traffic'][saved.ti];
          var file = saved.file || '/audio/mvtf/' + oldName + '.mp3';
          R.ti = R.station().tracks.findIndex(function (t) { return t[1] === file; });
          if (R.ti < 0) { R.ti = 0; saved.t = 0; }
        }
        R._resumeT = saved.t || 0;
        R._resumePlaying = !!saved.playing;
      }
      // The game's Sound setting is the site's one mute (Daniel,
      // 2026-11-29: the onscreen mute button must mute the radio
      // too, now that the radio is what plays on first load). The
      // game owns the 'mvt-audio' key; honour it from the first
      // frame so even an immediate autoplay starts muted for a
      // viewer who muted on a previous visit.
      a.muted = recall('mvt-audio') === 'off' || !!(saved && saved.muted);
      // iOS ignores element volume (hardware buttons only): probe it,
      // so the UIs can hide a slider that would do nothing.
      a.volume = 0.5;
      R.volumeControllable = Math.abs(a.volume - 0.5) < 0.01;
      a.volume = vol / 100;
      spare.muted = a.muted;
      spare.volume = a.volume;
      // Both elements are wired the same; only the current one
      // (R.audio — they swap at every handoff) drives the engine.
      [a, spare].forEach(function (el) {
        el.addEventListener('ended', function () { if (el === R.audio) R._onEnded(); });
        el.addEventListener('error', function () {
          if (el === R.audio) { if (el.getAttribute('src')) { R.failed = true; R._emit(); } }
          else if (el.getAttribute('src')) { R._spareBad = R._spareKey; R._spareKey = null; if (el === R._handoffTo) R._abortHandoff(false); }
        });
        el.addEventListener('playing', function () { if (el === R._handoffTo) R._finishHandoff(); });
        el.addEventListener('timeupdate', function () { if (el === R.audio) R._tick(); });
        ['play', 'pause', 'playing', 'waiting', 'loadedmetadata', 'timeupdate', 'durationchange', 'volumechange'].forEach(function (ev) {
          el.addEventListener(ev, function () { if (el === R.audio) R._emit(); });
        });
      });
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler('play', function () { R.play(); });
          navigator.mediaSession.setActionHandler('pause', function () { R.pause(); });
          navigator.mediaSession.setActionHandler('nexttrack', function () { R.step(1); });
          navigator.mediaSession.setActionHandler('previoustrack', function () { R.step(-1); });
        } catch (e) { /* unsupported action */ }
      }
      R.load(false);
      if (R._resumeT > 1) {
        var seek = function () {
          try { a.currentTime = R._resumeT; } catch (e) { /* not ready */ }
          a.removeEventListener('loadedmetadata', seek);
        };
        a.addEventListener('loadedmetadata', seek);
      }
      // Keep the saved cue fresh: on pagehide, on play/pause
      // transitions (_emit) and every few seconds while playing
      // (_tick, on whichever element is current).
      window.addEventListener('pagehide', function () { R._saveState(); });
      // Resuming a song the visitor already had playing outranks
      // the fresh-load autostart; either way the same starter runs
      // (immediate attempt + first-gesture fallback).
      if (R._resumePlaying || R._autoplay) R._autoplayStart();
      return R;
    },

    _resumeT: 0,
    _resumePlaying: false,
    _saveState: function () {
      if (!R.audio) return;
      rememberS('mvt-radio-state', JSON.stringify({
        si: R.si, ti: R.ti, t: R.audio.currentTime || 0,
        file: R.station().call === 'MVTF' ? R.track()[1] : undefined,
        playing: R.playing(), muted: !!R.audio.muted, ts: Date.now()
      }));
    },

    // ---- song-to-song handoff (see HANDOFF_LEAD) ----
    _nextIndex: function () {
      var n = STATIONS[R.si].tracks.length;
      return n ? (R.ti + 1) % n : -1;
    },
    _advance: function (index) {
      var st = R.station();
      if (st.call === 'MVTF' && R.ti === st.tracks.length - 1 && index === 0) {
        // The first story stays fixed so the preloaded audio still matches.
        st.tracks = mvtfRotation(st.tracks[st.tracks.length - 2][2]);
        R._spareKey = R._spareBad = null;
      }
      R.ti = index;
    },
    /** Every timeupdate of the current element (~4×/s while playing). */
    _tick: function () {
      var a = R.audio, now = Date.now();
      if (now - R._lastSave > 4000) { R._lastSave = now; R._saveState(); }
      if (R._handoffOff || R._handoffTo || !R.playing()) return;
      var ni = R._nextIndex();
      if (ni < 0) return;
      var key = R.si + ':' + ni;
      // Preload once this song is properly under way (not on every
      // skip-through), so the next file is in hand long before the end.
      if (R._spareKey !== key) { if (a.currentTime > 3 && R._spareBad !== key) R._prepareSpare(key, ni); return; }
      if (isFinite(a.duration) && a.duration > 0 && a.duration - a.currentTime <= HANDOFF_LEAD
          && R._spare.readyState >= 3) R._handoff(ni);
    },
    _prepareSpare: function (key, ni) {
      var s = R._spare;
      R._spareKey = key;
      s.preload = 'auto';
      s.src = trackURL(STATIONS[R.si].tracks[ni][1]);
    },
    _handoff: function (ni) {
      var to = R._spare;
      R._handoffTo = to;
      R._handoffFrom = R.audio;
      R._handoffTi = ni;
      try { to.currentTime = 0; } catch (e) { /* not seekable yet */ }
      var p = to.play();
      if (p && p.catch) p.catch(function (err) { if (to === R._handoffTo) R._abortHandoff(err && err.name === 'NotAllowedError'); });
    },
    /** The spare is audibly playing: it becomes the radio. */
    _finishHandoff: function () {
      var to = R._handoffTo, from = R._handoffFrom;
      R._handoffTo = R._handoffFrom = null;
      R._advance(R._handoffTi);
      R.audio = to;
      R._spare = from;
      R._spareKey = null;
      R.failed = false;
      from.pause();
      R._mediaSession();
      R._emit();
    },
    _abortHandoff: function (refused) {
      var from = R._handoffFrom, to = R._handoffTo;
      R._handoffTo = R._handoffFrom = null;
      R._spareKey = null;
      if (refused) R._handoffOff = true;
      if (to) to.pause();
      // Its 'ended' was held back while the spare was starting.
      if (from && from === R.audio && from.ended) R.step(1);
    },
    _cancelHandoff: function () {
      R._handoffTo = R._handoffFrom = null;
      if (R._spare && !R._spare.paused) R._spare.pause();
    },
    _onEnded: function () {
      if (R._handoffTo) return; // the next song is already starting
      var ni = R._nextIndex();
      if (!R._handoffOff && ni >= 0 && R._spareKey === R.si + ':' + ni && R._spare.readyState >= 2) { R._handoff(ni); return; }
      R.step(1);
    },

    // First-load autostart (see the header note): try immediately —
    // a returning visitor's browser may allow it — and if refused,
    // start on the first genuine tap/keypress. _userDrove is set by
    // every manual control below and cancels this permanently.
    //
    // The starter listens for click as well as pointerdown, and
    // stays armed until playback actually begins: on touch devices
    // Chrome grants media activation to the click that follows a
    // tap, NOT to the tap's pointerdown — a pointerdown-only starter
    // fired, called play(), was refused and disarmed, leaving the
    // game sounds in front (Daniel's phone, 2026-11-29; reproduced
    // in an incognito touch-emulation context before this fix).
    _autoplay: false,
    _userDrove: false,
    _inAutoplay: false,
    _disarmAuto: null,
    // Fresh-load autostart must never fire for the Maps / Models /
    // 3D views (Daniel, 2026-11-30: "click from about to maps, the
    // radio starts playing" — reproduced live both ways: landing on
    // /#maps started Harmony Corruption on load, and Maps as the
    // first tap on the game page started it too). The autostart is
    // the GAME's soundtrack: it may start in the game view or the FM
    // view, nowhere else. Blocked gestures don't disarm it — close
    // the panel back to the game and the next game tap still starts
    // it. Resuming a song the visitor actually had playing (the
    // cross-page persistence above) is NOT blocked: that music was
    // already theirs, on every page.
    _autoplayBlocked: function (ev) {
      // A tab tap decides by the tab it OPENS, not the view still
      // on screen: this starter runs in the capture phase, before
      // the tab's own click handler switches panels.
      var t = ev && ev.target && ev.target.closest
        ? ev.target.closest('#site-tabs [data-view]') : null;
      if (t) return t.dataset.view !== 'game' && t.dataset.view !== 'radio';
      if (!document.body || !document.body.classList.contains('showcase-open')) return false;
      var radio = document.getElementById('view-radio');
      return !radio || radio.hidden;
    },
    _autoplayStart: function () {
      if (!R.audio || R.playing() || R._userDrove || R._disarmAuto) return;
      var fresh = !R._resumePlaying;
      if (!(fresh && R._autoplayBlocked(null))) {
        R._inAutoplay = true;
        R.play();
        R._inAutoplay = false;
      }
      var start = function (ev) {
        if (R._userDrove || R.playing()) { R._disarmAutoplay(); return; }
        // A first tap on Play must reach its own toggle while still paused.
        // Starting here in capture would make the click immediately pause it.
        if (ev.target && ev.target.closest &&
            ev.target.closest('#hu-play, #hu-playlist button, #gr-play, .mr-play, #listen')) return;
        // Blocked view (Maps/Models/3D): skip this gesture, stay armed.
        if (fresh && R._autoplayBlocked(ev)) return;
        R._inAutoplay = true;
        R.play();
        R._inAutoplay = false;
        // Stay armed: if this gesture didn't carry media activation
        // (a touch pointerdown), the click behind it still can.
        // _emit disarms the moment playback truly starts.
      };
      R._disarmAuto = function () {
        window.removeEventListener('pointerdown', start, true);
        window.removeEventListener('pointerup', start, true);
        window.removeEventListener('click', start, true);
        window.removeEventListener('keydown', start, true);
      };
      window.addEventListener('pointerdown', start, true);
      // A held cast can suppress click. Touch activation arrives on pointerup.
      if (R._startOnRelease) window.addEventListener('pointerup', start, true);
      window.addEventListener('click', start, true);
      window.addEventListener('keydown', start, true);
    },
    _disarmAutoplay: function () {
      if (R._disarmAuto) { var d = R._disarmAuto; R._disarmAuto = null; d(); }
    },
    _drove: function () {
      if (!R._inAutoplay) { R._userDrove = true; R._disarmAutoplay(); }
    },

    /** Subscribe to every state change (called once immediately). */
    on: function (fn) { R._subs.push(fn); fn(R); },
    _emit: function () {
      var on = R.playing();
      if (on) R._disarmAutoplay(); // autostart achieved; never re-arm
      if (on !== R._wasPlaying) {
        R._wasPlaying = on;
        R._saveState();
        document.documentElement.classList.toggle('fm-on', on);
        if (document.body) document.body.classList.toggle('fm-on', on);
        try { window.dispatchEvent(new CustomEvent('mvt-radio-playing', { detail: on })); } catch (e) { /* old engines */ }
      }
      for (var i = 0; i < R._subs.length; i++) R._subs[i](R);
    },

    station: function () { return STATIONS[R.si]; },
    track: function () { return STATIONS[R.si].tracks[R.ti]; },
    playing: function () { return !!R.audio && !R.audio.paused && !R.audio.ended; },
    loading: function () { return R.playing() && R.audio.readyState < 3; },
    stateLabel: function () {
      if (!R.track()) return 'COMING SOON';
      if (R.failed) return 'NO SIGNAL';
      if (!R.playing()) return 'PAUSED';
      if (R.audio.muted) return 'MUTED';
      return R.loading() ? 'TUNING…' : 'PLAYING';
    },

    load: function (play) {
      R._cancelHandoff();
      R.failed = false;
      if (!R.track()) { R.audio.removeAttribute('src'); R.audio.load(); R._emit(); return; }
      R.audio.src = trackURL(R.track()[1]);
      R._mediaSession();
      if (play) R.play(); else R._emit();
    },
    play: function () {
      R._drove();
      if (!R.track()) return;
      if (R.failed) { R.load(true); return; }
      var p = R.audio.play();
      if (p && p.catch) p.catch(function () { R._emit(); });
    },
    pause: function () { R._drove(); R._cancelHandoff(); if (R.audio) R.audio.pause(); },
    toggle: function () { if (R.playing()) R.pause(); else R.play(); },
    tune: function (i, play) {
      R._drove();
      R.si = (i + STATIONS.length) % STATIONS.length;
      // Changing station lands on a RANDOM song, not track 1
      // (Daniel, 2026-12-24 — matches the randomized CFOR start).
      var n = STATIONS[R.si].tracks.length;
      R.ti = n ? Math.floor(Math.random() * n) : 0;
      R.load(play);
    },
    select: function (ti, play) { R._drove(); R.ti = ti; R.load(play); },
    step: function (d) {
      R._drove();
      var n = STATIONS[R.si].tracks.length;
      if (!n) return;
      R._advance((R.ti + d + n) % n);
      R.load(true);
    },
    /** Like every car stereo: back restarts the song unless you're in
     *  its first few seconds. */
    prev: function () {
      R._drove();
      if (R.audio.currentTime > 4) { R.audio.currentTime = 0; return; }
      R.step(-1);
    },
    seekFrac: function (f) {
      if (!R.audio.duration) return;
      R.audio.currentTime = R.audio.duration * Math.max(0, Math.min(1, f));
    },
    seekBy: function (s) {
      if (!R.audio.duration) return;
      R.audio.currentTime = Math.max(0, Math.min(R.audio.duration, R.audio.currentTime + s));
    },
    setVolume: function (v) {
      R.audio.volume = R._spare.volume = Math.max(0, Math.min(100, v)) / 100;
      remember('mvt-radio-volume', String(Math.round(v)));
    },
    /** The site's one mute (the game's Sound setting / onscreen
     *  mute button) drives this too — see the init note. Muting is
     *  not pausing: the song keeps its place, sound just stops. */
    setMuted: function (m) {
      if (!R.audio) return;
      R.audio.muted = R._spare.muted = !!m;
      R._emit();
    },
    muted: function () { return !!R.audio && !!R.audio.muted; },
    volume: function () { return Math.round(R.audio.volume * 100); },

    _mediaSession: function () {
      if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
      var st = R.station();
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: R.track()[0], artist: 'MVT Fredericton',
          album: st.call + ' ' + st.freq + ' FM · ' + st.name,
          artwork: [{ src: '/3d/poster-720.jpg', sizes: '1280x720', type: 'image/jpeg' }]
        });
      } catch (e) { /* older engines */ }
    }
  };

  // ------------------------------------------------------------------
  // Mini player: a radio pill in the site header + a compact popover.
  //   MVTRadio.mountMini(hostEl, {
  //     openFull: function () {...} | '/#radio',   // "Open the full radio"
  //     swallowOutside: function (target) { return bool }  // eat the
  //       dismissing tap (so it can't also drive the car underneath)
  //   })
  // ------------------------------------------------------------------
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="8" width="19" height="13" rx="2.5"/><path d="M6.5 8 17 3.5"/><circle cx="15.5" cy="14.5" r="3"/><path d="M5.8 12.5h3.6M5.8 15.5h3.6M5.8 18.2h3.6"/></svg>';
  var I_PREV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M19 5 9 12l10 7z"/></svg>';
  var I_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M5 5l10 7-10 7z"/></svg>';
  var I_PLAY = '<svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';

  R.mountMini = function (host, opts) {
    if (!host || host.dataset.mounted) return;
    host.dataset.mounted = '1';
    opts = opts || {};
    R.init();
    var openFull = typeof opts.openFull === 'string'
      ? '<a class="mr-full" href="' + opts.openFull + '">Open the full radio <span aria-hidden="true">›</span></a>'
      : '<button type="button" class="mr-full">Open the full radio <span aria-hidden="true">›</span></button>';
    host.innerHTML =
      '<button type="button" class="mr-pill" aria-expanded="false" aria-haspopup="dialog">' +
        '<span class="mr-ico">' + ICON + '</span>' +
        '<span class="mr-eq" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="mr-label"><b class="mr-call"></b><span class="mr-now"></span></span>' +
      '</button>' +
      '<div class="mr-pop" role="dialog" aria-label="Radio" hidden>' +
        '<div class="mr-top"><span class="mr-led" aria-hidden="true"></span><span class="mr-st"></span>' +
          '<button type="button" class="mr-x" aria-label="Close the radio">✕</button></div>' +
        '<div class="mr-title"></div>' +
        '<div class="mr-bar" role="slider" tabindex="0" aria-label="Track position" aria-valuemin="0" aria-valuemax="100"><i></i></div>' +
        '<div class="mr-times"><span class="mr-state"></span><span class="mr-time"></span></div>' +
        '<div class="mr-ctl">' +
          '<button type="button" class="mr-b mr-prev" aria-label="Previous track">' + I_PREV + '</button>' +
          '<button type="button" class="mr-b mr-play" aria-label="Play">' + I_PLAY + '</button>' +
          '<button type="button" class="mr-b mr-next" aria-label="Next track">' + I_NEXT + '</button>' +
        '</div>' +
        '<div class="mr-presets" role="group" aria-label="Stations"></div>' +
        openFull +
      '</div>';

    var q = function (s) { return host.querySelector(s); };
    var pill = q('.mr-pill'), pop = q('.mr-pop');
    var presets = q('.mr-presets');
    STATIONS.forEach(function (st, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'mr-preset';
      b.innerHTML = '<b>' + st.call + '</b><small>' + st.freq + '</small>';
      b.setAttribute('aria-label', st.call + ' ' + st.freq + ', ' + st.name);
      b.addEventListener('click', function () { if (i === R.si && R.playing()) return; R.tune(i, true); });
      presets.appendChild(b);
    });

    function place() {
      // Fixed under the header, right-aligned to the pill: the same
      // code works for the fixed game header and the sticky 3D one.
      var hdr = host.closest('#site-header') || host;
      var hb = hdr.getBoundingClientRect(), pb = pill.getBoundingClientRect();
      pop.style.top = Math.round(hb.bottom + 8) + 'px';
      pop.style.right = Math.max(8, Math.round(window.innerWidth - pb.right)) + 'px';
    }
    function open() {
      pop.hidden = false; pill.setAttribute('aria-expanded', 'true'); place();
      var f = pop.querySelector('.mr-play'); if (f) f.focus({ preventScroll: true });
    }
    function close(refocus) {
      if (pop.hidden) return;
      pop.hidden = true; pill.setAttribute('aria-expanded', 'false');
      if (refocus) pill.focus({ preventScroll: true });
    }
    R.closeMini = close;
    pill.addEventListener('click', function () { if (pop.hidden) open(); else close(); });
    q('.mr-x').addEventListener('click', function () { close(true); });
    q('.mr-play').addEventListener('click', function () { R.toggle(); });
    q('.mr-prev').addEventListener('click', function () { R.prev(); });
    q('.mr-next').addEventListener('click', function () { R.step(1); });
    var bar = q('.mr-bar');
    bar.addEventListener('click', function (e) {
      var r = bar.getBoundingClientRect(); R.seekFrac((e.clientX - r.left) / r.width);
    });
    bar.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { R.seekBy(10); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { R.seekBy(-10); e.preventDefault(); }
    });
    var full = q('.mr-full');
    if (typeof opts.openFull === 'function') full.addEventListener('click', function () { close(); opts.openFull(); });
    window.addEventListener('resize', function () { if (!pop.hidden) place(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(true); });
    // Light dismiss: a tap anywhere else closes the popover. Where the
    // page says so (the live game underneath), that tap is eaten, so
    // closing the radio can't also steer the car.
    var eatClick = false;
    window.addEventListener('pointerdown', function (e) {
      if (pop.hidden || host.contains(e.target)) return;
      close();
      if (opts.swallowOutside && opts.swallowOutside(e.target)) {
        e.stopPropagation(); e.preventDefault(); eatClick = true;
      }
    }, true);
    window.addEventListener('click', function (e) {
      if (eatClick) { eatClick = false; e.stopPropagation(); e.preventDefault(); }
    }, true);

    var title = q('.mr-title'), call = q('.mr-call'), now = q('.mr-now'), stEl = q('.mr-st');
    var stateEl = q('.mr-state'), timeEl = q('.mr-time'), fill = bar.querySelector('i'), playB = q('.mr-play');
    R.on(function () {
      var st = R.station(), on = R.playing(), a = R.audio;
      host.classList.toggle('is-playing', on);
      host.classList.toggle('is-failed', R.failed);
      call.textContent = st.call + ' ' + st.freq;
      now.textContent = R.track() ? R.track()[0] : '— songs coming soon —';
      stEl.textContent = st.call + ' ' + st.freq + ' · ' + st.name;
      var tn = R.track() ? R.track()[0] : '— songs coming soon —';
      if (title.textContent !== tn) title.textContent = tn;
      stateEl.textContent = R.stateLabel();
      timeEl.textContent = fmt(a.currentTime || 0) + ' / ' + fmt(a.duration);
      var pct = a.duration ? 100 * a.currentTime / a.duration : 0;
      fill.style.width = pct + '%';
      bar.setAttribute('aria-valuenow', String(Math.round(pct)));
      playB.classList.toggle('is-playing', on);
      playB.setAttribute('aria-label', on ? 'Pause' : 'Play');
      pill.setAttribute('aria-label', 'Radio — ' + (on && R.track() ? 'playing ' + R.track()[0] + ' on ' : 'paused, ') + st.call + ' ' + st.freq);
      presets.querySelectorAll('button').forEach(function (b, i) {
        b.classList.toggle('on', i === R.si); b.setAttribute('aria-pressed', i === R.si ? 'true' : 'false');
      });
    });
  };

  window.MVTRadio = R;
})();
