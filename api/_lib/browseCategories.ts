/** Satu sumber kebenaran untuk katalog Browse All (36 kategori). */

export interface DurationRange {
  min: number
  max: number
}

export interface BrowseCategoryDefinition {
  id: string
  title: string
  color: string
  /** Kueri artis pertama untuk foto sampul. Unik per kategori. */
  coverQuery: string
  /** Kueri cadangan bila kueri pertama gagal. Unik per kategori. */
  coverFallbackQuery: string
  /** 2–3 kueri musik yang mengunci genre kategori. */
  seedQueries: string[]
  durationRange: DurationRange
}

const STANDARD: DurationRange = { min: 90, max: 450 }
const AMBIENT: DurationRange = { min: 90, max: 600 }

export const BROWSE_CATEGORIES: BrowseCategoryDefinition[] = [
  {
    id: 'charts', title: 'Tangga Lagu (Charts)', color: '#8D67AB',
    coverQuery: 'Taylor Swift', coverFallbackQuery: 'Taylor Swift Blank Space official audio',
    seedQueries: ['Taylor Swift Billboard Hot 100 official audio', 'Lagu teratas tangga musik official audio', 'Top charts hits global official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'new-releases', title: 'Rilis Baru', color: '#608108',
    coverQuery: 'Olivia Rodrigo', coverFallbackQuery: 'Olivia Rodrigo drivers license official audio',
    seedQueries: ['Olivia Rodrigo Sour official audio', 'Rilis lagu terbaru 2025 official audio', 'New music Friday official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'made-for-you', title: 'Dibuat Untukmu', color: '#1E3264',
    coverQuery: 'The Weeknd', coverFallbackQuery: 'The Weeknd Blinding Lights official audio',
    seedQueries: ['The Weeknd After Hours official audio', 'Lagu favorit berdasarkan selera official audio', 'Rekomendasi musik harian official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'pop-indonesia', title: 'Pop Indonesia', color: '#E1118C',
    coverQuery: 'Tulus', coverFallbackQuery: 'Hindia everything u are official audio',
    seedQueries: ['Hindia Tulus Mahalini official audio', 'Pop Indonesia hits terbaru official audio', 'Raim Laode Tiara Andini Lyodra official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'pop-global', title: 'Pop Global', color: '#477D95',
    coverQuery: 'Dua Lipa', coverFallbackQuery: 'Dua Lipa Levitating official audio',
    seedQueries: ['Dua Lipa Billie Eilish global pop official audio', 'English pop hits radio official audio', 'Taylor Swift Ariana Grande Sia official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'indie-folk', title: 'Indie & Folk', color: '#8C1932',
    coverQuery: 'Fourtwnty', coverFallbackQuery: 'Nadin Amizah Sapu Tangan official audio',
    seedQueries: ['Fourtwnty Nadin Amizah folk Indonesia official audio', 'Indie folk acoustic guitar official audio', 'Bilal Indrajaya Kunto Aji folk official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'galau-sedih', title: 'Galau & Sedih', color: '#283EA3',
    coverQuery: 'Fiersa Besari', coverFallbackQuery: 'Payung Teduh Akad official audio',
    seedQueries: ['Fiersa Besari Payung Teduh balada sedih official audio', 'Lagu galau sedih Indonesia official audio', 'Nadin Amizah sedih akustik official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'kpop', title: 'K-Pop', color: '#E8115B',
    coverQuery: 'NewJeans', coverFallbackQuery: 'BLACKPINK Kill This Love official audio',
    seedQueries: ['NewJeans aespa LE SSERAFIM official audio', 'BTS BLACKPINK SEVENTEEN official audio', 'K-pop boy group girl group title track official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'jpop-anime', title: 'J-Pop & Anime', color: '#8400E7',
    coverQuery: 'YOASOBI', coverFallbackQuery: 'Kenshi Yonezu Lemon official audio',
    seedQueries: ['YOASOBI Kenshi Yonezu anime opening official audio', 'Anime opening ending J-Pop official audio', 'Eve Ado Yoasobi anime song official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'hiphop-rap', title: 'Hip-Hop & Rap', color: '#BC5900',
    coverQuery: 'Kendrick Lamar', coverFallbackQuery: 'Rich Brian Dat Stick official audio',
    seedQueries: ['Kendrick Lamar J Cole Drake rap official audio', 'Hip hop rap Indonesia official audio', 'Rich Brian Affan RDN rap official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'rnb-soul', title: 'R&B & Soul', color: '#DC148C',
    coverQuery: 'SZA', coverFallbackQuery: 'Frank Ocean Nights official audio',
    seedQueries: ['SZA Frank Ocean The Weeknd R&B official audio', 'Neo soul R&B ballad official audio', 'Jhen Aiko Daniel Caesar soul official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'rock', title: 'Rock', color: '#006450',
    coverQuery: 'Linkin Park', coverFallbackQuery: 'Foo Fighters Everlong official audio',
    seedQueries: ['Linkin Park Foo Fighters rock official audio', 'Rock alternatif guitar band official audio', 'Red Hot Chili Peppers Arctic Monkeys rock official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'metal', title: 'Metal', color: '#E91429',
    coverQuery: 'Metallica', coverFallbackQuery: 'Slayer Raining Blood official audio',
    seedQueries: ['Metallica Slayer Megadeth thrash metal official audio', 'Heavy metal riff gitar keras official audio', 'Iron Maiden Black Sabbath metal official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'edm-dance', title: 'EDM & Dance', color: '#0D73EC',
    coverQuery: 'David Guetta', coverFallbackQuery: 'Avicii Wake Me Up official audio',
    seedQueries: ['David Guetta Avicii Martin Garrix EDM official audio', 'Electronic dance house festival official audio', 'Calvin Harris deadmau5 dance official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'dangdut-koplo', title: 'Dangdut & Koplo', color: '#BA5D07',
    coverQuery: 'Happy Asmara', coverFallbackQuery: 'Via Vallen Sayang official audio',
    seedQueries: ['Denny Caknan Happy Asmara official audio', 'Dangdut Koplo Jawa terbaru official audio', 'Guyon Waton NDX AKA official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'lofi-belajar', title: 'Lo-Fi & Belajar', color: '#537AA1',
    coverQuery: 'Lofi Girl', coverFallbackQuery: 'Nujabes Feather official audio',
    seedQueries: ['Lofi hip hop beats to study official audio', 'Nujabes J Dilla lofi instrumental official audio', 'Chill lofi beats belajar rapi official audio'],
    durationRange: AMBIENT,
  },
  {
    id: 'fokus-kerja', title: 'Fokus & Kerja', color: '#503750',
    coverQuery: 'Tycho', coverFallbackQuery: 'Bonobo Kiara official audio',
    seedQueries: ['Tycho Bonobo ambient electronic focus official audio', 'Instrumental bgm kerja fokus official audio', 'Ólafur Arnalds piano fokus official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'santai-chill', title: 'Santai / Chill', color: '#27856B',
    coverQuery: 'Norah Jones', coverFallbackQuery: 'Jack Johnson Banana Pancakes official audio',
    seedQueries: ['Norah Jones Jack Johnson chill acoustic official audio', 'Chill afternoon acoustic songs official audio', 'Khruangbin Men I Trust chill official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'tidur-sleep', title: 'Tidur / Sleep', color: '#1E3264',
    coverQuery: 'Max Richter', coverFallbackQuery: 'Ólafur Arnalds Living Room Piano official audio',
    seedQueries: ['Max Richter sleep ambient piano official audio', 'Relaxing sleep music piano ambient official audio', 'Brian Eno ambient sleep official audio'],
    durationRange: AMBIENT,
  },
  {
    id: 'olahraga-workout', title: 'Olahraga / Workout', color: '#777777',
    coverQuery: 'Eminem', coverFallbackQuery: 'Kanye West Stronger official audio',
    seedQueries: ['Eminem Kanye West workout rap official audio', 'Gym workout motivation songs official audio', 'David Guetta Sia fitness dance official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'pesta-party', title: 'Pesta / Party', color: '#AF2896',
    coverQuery: 'Pitbull', coverFallbackQuery: 'LMFAO Party Rock Anthem official audio',
    seedQueries: ['Pitbull LMFAO party dance official audio', 'Party hits dance pop official audio', 'Mark Ronson Bruno Mars Uptown Funk official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'di-perjalanan', title: 'Di Perjalanan', color: '#2D46B9',
    coverQuery: 'Coldplay', coverFallbackQuery: 'Passenger Let Her Go official audio',
    seedQueries: ['Coldplay Passenger roadtrip official audio', 'Lagu perjalanan jauh singalong official audio', 'Ed Sheeran Bruno Mars travel pop official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'phonk-gaming', title: 'Phonk & Gaming', color: '#503750',
    coverQuery: 'Kordhell', coverFallbackQuery: 'DVRST Close Eyes official audio',
    seedQueries: ['Brazilian Phonk Drift Phonk official audio', 'Kordhell DVRST PlayaPhonk official audio', 'Phonk gaming edit instrumental official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'akustik', title: 'Akustik', color: '#608108',
    coverQuery: 'Kunto Aji', coverFallbackQuery: 'Bilal Indrajaya Rumah official audio',
    seedQueries: ['Kunto Aji Bilal Indrajaya akustik official audio', 'Acoustic guitar live session official audio', 'Ed Sheeran acoustic official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'romantis', title: 'Romantis', color: '#E1118C',
    coverQuery: 'Raisa', coverFallbackQuery: 'Tulus Monokrom official audio',
    seedQueries: ['Raisa Tulus lagu cinta romantis official audio', 'Romantic pop ballad duet official audio', 'Adele Ed Sheeran love song official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'mood-booster', title: 'Mood Booster', color: '#D84000',
    coverQuery: 'Jason Mraz', coverFallbackQuery: 'Pharrell Williams Happy official audio',
    seedQueries: ['Jason Mraz Pharrell Williams feel good official audio', 'Happy upbeat pop songs official audio', 'Katrina and the Waves Walking on Sunshine official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'era-2000an', title: 'Era 2000-an', color: '#B02897',
    coverQuery: 'Avril Lavigne', coverFallbackQuery: 'Linkin Park In the End official audio',
    seedQueries: ['Avril Lavigne Linkin Park 2000s pop rock official audio', 'Lagu hits tahun 2000an official audio', 'Britney Spears Eminem 2000s official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'era-90an', title: 'Era 90-an', color: '#8D67AB',
    coverQuery: 'Nirvana', coverFallbackQuery: 'Britney Spears Baby One More Time official audio',
    seedQueries: ['Nirvana Pearl Jam grunge 90s official audio', 'Lagu hits dekade 90an official audio', 'Backstreet Boys Spice Girls 90s pop official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'era-80an', title: 'Era 80-an', color: '#E8115B',
    coverQuery: 'Queen', coverFallbackQuery: 'Michael Jackson Billie Jean official audio',
    seedQueries: ['Queen Michael Jackson 80s classic official audio', 'Synth pop new wave 80s official audio', 'Madonna Cyndi Lauper 80s hits official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'jazz', title: 'Jazz', color: '#477D95',
    coverQuery: 'Miles Davis', coverFallbackQuery: 'John Coltrane Giant Steps official audio',
    seedQueries: ['Miles Davis John Coltrane jazz official audio', 'Jazz piano saxophone standard official audio', 'Ella Fitzgerald Louis Armstrong jazz official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'klasik', title: 'Klasik', color: '#7D4B32',
    coverQuery: 'Frédéric Chopin', coverFallbackQuery: 'Ludovico Einaudi Nuvole Bianche official audio',
    seedQueries: ['Frédéric Chopin piano klasik official audio', 'Classical orchestra symphony official audio', 'Johann Sebastian Bach Antonio Vivaldi classical official audio'],
    durationRange: AMBIENT,
  },
  {
    id: 'reggae-ska', title: 'Reggae & Ska', color: '#148A08',
    coverQuery: 'Bob Marley', coverFallbackQuery: 'Toots and the Maytals 54 46 official audio',
    seedQueries: ['Bob Marley Peter Tosh reggae official audio', 'Reggae ska island groove official audio', 'Jimmy Cliff Desmond Dekker ska official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'soundtrack-film', title: 'Soundtrack Film', color: '#1E3264',
    coverQuery: 'Hans Zimmer', coverFallbackQuery: 'John Williams Star Wars Main Theme official audio',
    seedQueries: ['Hans Zimmer John Williams film score official audio', 'Movie soundtrack original score official audio', 'Ludovico Einaudi film music official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'religi-tenang', title: 'Religi & Tenang', color: '#006450',
    coverQuery: 'Maher Zain', coverFallbackQuery: "Humain Navy Assalamu'alaikum official audio",
    seedQueries: ['Maher Zain nasyid religi tenang official audio', 'Islamic nasheed calming recitation official audio', 'Humain Navy Sami Yusuf nasyid official audio'],
    durationRange: STANDARD,
  },
  {
    id: 'instrumental', title: 'Instrumental', color: '#537AA1',
    coverQuery: 'Yiruma', coverFallbackQuery: 'Joe Hisaishi Summer official audio',
    seedQueries: ['Yiruma Joe Hisaishi instrumental piano official audio', 'Instrumental piano strings no vocal official audio', 'Ludovico Einaudi instrumental official audio'],
    durationRange: AMBIENT,
  },
  {
    id: 'fresh-finds', title: 'Temuan Segar (Fresh Finds)', color: '#FF0090',
    coverQuery: 'Billie Eilish', coverFallbackQuery: 'Billie Eilish Bad Guy official audio',
    seedQueries: ['Billie Eilish new artist alternative official audio', 'Fresh finds indie discovery official audio', 'Clairo Beabadoobee bedroom pop official audio'],
    durationRange: STANDARD,
  },
]

/**
 * Artis jangkar untuk pengunci genre. Dipakai server bersama `seedQueries`
 * agar lagu lintas genre gugur saat filter kategori dijalankan.
 */
export const GENRE_ARTISTS: Record<string, string[]> = {
  charts: ['Taylor Swift', 'Billie Eilish', 'Olivia Rodrigo', 'Drake', 'Bad Bunny', 'The Weeknd', 'BTS'],
  'new-releases': ['Olivia Rodrigo', 'Billie Eilish', 'Taylor Swift', 'Dua Lipa', 'The Weeknd', 'Tulus'],
  'made-for-you': ['The Weeknd', 'Dua Lipa', 'Coldplay', 'Tulus', 'Hindia'],
  'pop-indonesia': ['Tulus', 'Hindia', 'Mahalini', 'Lyodra', 'Tiara Andini', 'Raim Laode', 'Bernadya', 'Yovie Widianto', 'Nadin Amizah', 'Sal Priadi', 'Bilal Indrajaya', 'Raisa', 'Isyana Sarasvati', 'Andmesh', 'Ghea Indrawari', 'Idgitaf', 'Dygta', 'SAMSONS'],
  'pop-global': ['Dua Lipa', 'Billie Eilish', 'Taylor Swift', 'Ariana Grande', 'Sia', 'Ed Sheeran', 'Bruno Mars', 'Adele', 'The Weeknd'],
  'indie-folk': ['Fourtwnty', 'Nadin Amizah', 'Bilal Indrajaya', 'Kunto Aji', 'Sal Priadi', 'Fiersa Besari', 'Payung Teduh'],
  'galau-sedih': ['Fiersa Besari', 'Payung Teduh', 'Nadin Amizah', 'Bernadya', 'Kunto Aji', 'Raisa', 'Hindia', 'Tulus'],
  kpop: ['NewJeans', 'aespa', 'LE SSERAFIM', 'BLACKPINK', 'BTS', 'SEVENTEEN', 'TWICE', 'Red Velvet', 'EXO', 'NCT', 'Stray Kids', 'ITZY', 'IVE', 'TXT', 'ENHYPEN', 'ATEEZ', 'HUH YUNJIN', 'IU', 'PSY', 'BIGBANG', 'Super Junior'],
  'jpop-anime': ['YOASOBI', 'Kenshi Yonezu', 'Eve', 'Ado', 'LiSA', 'Utada Hikaru', 'Aimer', 'RADWIMPS', 'King Gnu', 'Fuji Kaze'],
  'hiphop-rap': ['Kendrick Lamar', 'J Cole', 'Drake', 'Rich Brian', 'Affan', 'RDN', 'Eminem', 'Kanye West', 'Travis Scott'],
  'rnb-soul': ['SZA', 'Frank Ocean', 'The Weeknd', 'Jhené Aiko', 'Daniel Caesar', 'H.E.R.', 'D’Angelo', 'Erykah Badu'],
  rock: ['Linkin Park', 'Foo Fighters', 'Red Hot Chili Peppers', 'Arctic Monkeys', 'Coldplay', 'Nirvana', 'Pearl Jam', 'Radiohead', 'Muse'],
  metal: ['Metallica', 'Slayer', 'Megadeth', 'Iron Maiden', 'Black Sabbath', 'Pantera', 'Anthrax', 'Korn', 'System of a Down'],
  'edm-dance': ['David Guetta', 'Avicii', 'Martin Garrix', 'Calvin Harris', 'deadmau5', 'Sia', 'The Chainsmokers', 'Daft Punk', 'Hardwell'],
  'dangdut-koplo': ['Happy Asmara', 'Denny Caknan', 'Via Vallen', 'Guyon Waton', 'NDX AKA', 'Yeni Inka', 'Royal Music', 'Fitri Carlina', 'Siti Badriah', 'Ayu Ting Ting', 'Trio Macan', 'Ndarboy Genk'],
  'lofi-belajar': ['Lofi Girl', 'Nujabes', 'J Dilla', 'Kupla', 'Idealism', 'Chill Beats'],
  'fokus-kerja': ['Tycho', 'Bonobo', 'Ólafur Arnalds', 'Nils Frahm', 'Max Richter', 'Emancipator'],
  'santai-chill': ['Norah Jones', 'Jack Johnson', 'Khruangbin', 'Men I Trust', 'Tulus', 'Bilal Indrajaya', 'Jason Mraz'],
  'tidur-sleep': ['Max Richter', 'Ólafur Arnalds', 'Brian Eno', 'Nils Frahm', 'Ludovico Einaudi', 'Frédéric Chopin'],
  'olahraga-workout': ['Eminem', 'Kanye West', 'David Guetta', 'Sia', 'Pitbull', 'LMFAO', 'The Weeknd', 'Drake'],
  'pesta-party': ['Pitbull', 'LMFAO', 'Mark Ronson', 'Bruno Mars', 'David Guetta', 'Sia', 'Dua Lipa', 'Flo Rida'],
  'di-perjalanan': ['Coldplay', 'Passenger', 'Ed Sheeran', 'Bruno Mars', 'OneRepublic', 'Imagine Dragons', 'Tulus'],
  'phonk-gaming': ['Kordhell', 'DVRST', 'PlayaPhonk', 'Kairo Kingdom', 'Fossil', 'Yan 394', 'BXBYSPESH', 'TAIYAKU', 'DJ CHANSEY'],
  akustik: ['Kunto Aji', 'Bilal Indrajaya', 'Ed Sheeran', 'Jason Mraz', 'Jack Johnson', 'Fourtwnty', 'Nadin Amizah'],
  romantis: ['Raisa', 'Tulus', 'Adele', 'Ed Sheeran', 'Mahalini', 'Lyodra', 'Bernadya', 'Yovie Widianto'],
  'mood-booster': ['Jason Mraz', 'Pharrell Williams', 'Katrina and the Waves', 'Dua Lipa', 'Bruno Mars', 'Mark Ronson'],
  'era-2000an': ['Avril Lavigne', 'Linkin Park', 'Britney Spears', 'Eminem', 'Beyoncé', 'Usher', 'Green Day', 'Coldplay', 'Daft Punk'],
  'era-90an': ['Nirvana', 'Pearl Jam', 'Britney Spears', 'Backstreet Boys', 'Spice Girls', 'Michael Jackson', 'Madonna', 'Oasis', 'Red Hot Chili Peppers'],
  'era-80an': ['Queen', 'Michael Jackson', 'Madonna', 'Cyndi Lauper', 'Prince', 'Bon Jovi', 'Dire Straits', 'Wham!'],
  jazz: ['Miles Davis', 'John Coltrane', 'Ella Fitzgerald', 'Louis Armstrong', 'Duke Ellington', 'Chet Baker', 'Billie Holiday'],
  klasik: ['Frédéric Chopin', 'Ludovico Einaudi', 'Johann Sebastian Bach', 'Antonio Vivaldi', 'Wolfgang Amadeus Mozart', 'Ludwig van Beethoven', 'Claude Debussy'],
  'reggae-ska': ['Bob Marley', 'Peter Tosh', 'Toots and the Maytals', 'Jimmy Cliff', 'Desmond Dekker', 'Damian Marley', 'Sean Paul'],
  'soundtrack-film': ['Hans Zimmer', 'John Williams', 'Ludovico Einaudi', 'Ennio Morricone', 'Joe Hisaishi', 'Bear McCreary'],
  'religi-tenang': ['Maher Zain', 'Humain Navy', 'Sami Yusuf', 'Inteam', 'Sabyan'],
  instrumental: ['Yiruma', 'Joe Hisaishi', 'Ludovico Einaudi', 'Ólafur Arnalds', 'Nils Frahm', 'Tycho', 'Max Richter'],
  'fresh-finds': ['Billie Eilish', 'Clairo', 'Beabadoobee', 'Olivia Rodrigo', 'SZA', 'Doja Cat', 'Remi Wolf'],
}

export type CategorySourceKind = 'chart' | 'official' | 'curated' | 'mood' | 'artist'

/** Satu kueri sumber dengan bobot agar hasil resmi/kurasi naik lebih dulu. */
export interface CategorySource {
  query: string
  kind: CategorySourceKind
  weight: number
}

const SOURCE_WEIGHT: Record<CategorySourceKind, number> = {
  chart: 5,
  official: 4,
  curated: 4,
  mood: 3,
  artist: 2,
}

/**
 * Pool tambahan per kategori: chart resmi, playlist kurasi, dan suasana.
 * Tiga `seedQueries` bawaan ditambah dua pool ini memberi lima kueri inti
 * sebelum artis jangkar genre ikut menambah kedalaman snapshot.
 */
const CATEGORY_SOURCE_POOLS: Record<string, Array<{ query: string; kind: CategorySourceKind }>> = {
  charts: [
    { query: 'Top 50 Global chart official audio', kind: 'chart' },
    { query: 'Billboard Hot 100 this week official audio', kind: 'curated' },
  ],
  'new-releases': [
    { query: 'New Music Friday playlist official audio', kind: 'curated' },
    { query: 'latest songs this week official audio', kind: 'official' },
  ],
  'made-for-you': [
    { query: 'daily mix recommended songs official audio', kind: 'curated' },
    { query: 'my supermix favorite songs official audio', kind: 'mood' },
  ],
  'pop-indonesia': [
    { query: 'Top 50 Indonesia pop official audio', kind: 'chart' },
    { query: 'playlist pop Indonesia terbaru official audio', kind: 'curated' },
  ],
  'pop-global': [
    { query: 'Top 50 global pop official audio', kind: 'chart' },
    { query: 'pop hits playlist official audio', kind: 'curated' },
  ],
  'indie-folk': [
    { query: 'indie folk essentials playlist official audio', kind: 'curated' },
    { query: 'folk acoustic playlist official audio', kind: 'mood' },
  ],
  'galau-sedih': [
    { query: 'sad songs Indonesia playlist official audio', kind: 'curated' },
    { query: 'lagu galau terpopuler official audio', kind: 'mood' },
  ],
  kpop: [
    { query: 'Top 50 K-pop official audio', kind: 'chart' },
    { query: 'K-pop hits playlist official audio', kind: 'curated' },
  ],
  'jpop-anime': [
    { query: 'anime songs playlist official audio', kind: 'curated' },
    { query: 'J-pop hits playlist official audio', kind: 'chart' },
  ],
  'hiphop-rap': [
    { query: 'RapCaviar playlist official audio', kind: 'curated' },
    { query: 'hip hop hits playlist official audio', kind: 'chart' },
  ],
  'rnb-soul': [
    { query: 'R&B soul playlist official audio', kind: 'curated' },
    { query: 'neo soul essentials official audio', kind: 'mood' },
  ],
  rock: [
    { query: 'rock classics playlist official audio', kind: 'curated' },
    { query: 'alternative rock hits official audio', kind: 'official' },
  ],
  metal: [
    { query: 'metal essentials playlist official audio', kind: 'curated' },
    { query: 'heavy metal hits official audio', kind: 'official' },
  ],
  'edm-dance': [
    { query: 'dance party playlist official audio', kind: 'curated' },
    { query: 'EDM festival hits official audio', kind: 'chart' },
  ],
  'dangdut-koplo': [
    { query: 'dangdut koplo playlist official audio', kind: 'curated' },
    { query: 'Top dangdut Indonesia official audio', kind: 'chart' },
  ],
  'lofi-belajar': [
    { query: 'lofi study playlist official audio', kind: 'curated' },
    { query: 'chill beats playlist official audio', kind: 'mood' },
  ],
  'fokus-kerja': [
    { query: 'focus music playlist official audio', kind: 'curated' },
    { query: 'deep work instrumental official audio', kind: 'mood' },
  ],
  'santai-chill': [
    { query: 'chill playlist official audio', kind: 'curated' },
    { query: 'acoustic chill essentials official audio', kind: 'mood' },
  ],
  'tidur-sleep': [
    { query: 'sleep playlist official audio', kind: 'curated' },
    { query: 'calm piano sleep official audio', kind: 'mood' },
  ],
  'olahraga-workout': [
    { query: 'workout playlist official audio', kind: 'curated' },
    { query: 'gym motivation hits official audio', kind: 'chart' },
  ],
  'pesta-party': [
    { query: 'party playlist official audio', kind: 'curated' },
    { query: 'dance hits playlist official audio', kind: 'chart' },
  ],
  'di-perjalanan': [
    { query: 'road trip playlist official audio', kind: 'curated' },
    { query: 'travel songs playlist official audio', kind: 'mood' },
  ],
  'phonk-gaming': [
    { query: 'phonk playlist official audio', kind: 'curated' },
    { query: 'gaming music playlist official audio', kind: 'mood' },
  ],
  akustik: [
    { query: 'acoustic playlist official audio', kind: 'curated' },
    { query: 'acoustic session official audio', kind: 'official' },
  ],
  romantis: [
    { query: 'romantic playlist official audio', kind: 'curated' },
    { query: 'love songs playlist official audio', kind: 'mood' },
  ],
  'mood-booster': [
    { query: 'feel good playlist official audio', kind: 'curated' },
    { query: 'happy hits playlist official audio', kind: 'mood' },
  ],
  'era-2000an': [
    { query: '2000s hits playlist official audio', kind: 'curated' },
    { query: '2000s pop playlist official audio', kind: 'chart' },
  ],
  'era-90an': [
    { query: '90s hits playlist official audio', kind: 'curated' },
    { query: '90s pop playlist official audio', kind: 'chart' },
  ],
  'era-80an': [
    { query: '80s hits playlist official audio', kind: 'curated' },
    { query: '80s pop playlist official audio', kind: 'chart' },
  ],
  jazz: [
    { query: 'jazz classics playlist official audio', kind: 'curated' },
    { query: 'jazz essentials official audio', kind: 'mood' },
  ],
  klasik: [
    { query: 'classical essentials playlist official audio', kind: 'curated' },
    { query: 'classical piano playlist official audio', kind: 'mood' },
  ],
  'reggae-ska': [
    { query: 'reggae classics playlist official audio', kind: 'curated' },
    { query: 'ska hits playlist official audio', kind: 'official' },
  ],
  'soundtrack-film': [
    { query: 'film score playlist official audio', kind: 'curated' },
    { query: 'movie soundtrack essentials official audio', kind: 'official' },
  ],
  'religi-tenang': [
    { query: 'nasheed playlist official audio', kind: 'curated' },
    { query: 'religious calming music official audio', kind: 'mood' },
  ],
  instrumental: [
    { query: 'instrumental playlist official audio', kind: 'curated' },
    { query: 'piano instrumental essentials official audio', kind: 'mood' },
  ],
  'fresh-finds': [
    { query: 'fresh finds playlist official audio', kind: 'curated' },
    { query: 'new indie discoveries official audio', kind: 'mood' },
  ],
}

export function genreArtistsFor(id: string): string[] {
  return GENRE_ARTISTS[id] ?? []
}

/**
 * Urutan sumber untuk satu kategori: artis jangkar, tiga seed, dua pool
 * resmi/kurasi, lalu sisa artis jangkar. Duplikat kueri dibuang agar tidak
 * membuang kuota upstream.
 */
export function categorySourcesFor(def: BrowseCategoryDefinition): CategorySource[] {
  const seen = new Set<string>()
  const sources: CategorySource[] = []
  const push = (query: string, kind: CategorySourceKind) => {
    const clean = query.trim()
    const key = clean.toLowerCase()
    if (!clean || seen.has(key)) return
    seen.add(key)
    sources.push({ query: clean, kind, weight: SOURCE_WEIGHT[kind] })
  }

  push(def.coverQuery, 'artist')
  for (const query of def.seedQueries) push(query, 'official')
  for (const pool of CATEGORY_SOURCE_POOLS[def.id] ?? []) push(pool.query, pool.kind)
  for (const artist of genreArtistsFor(def.id).slice(0, 4)) push(`${artist} official audio`, 'artist')
  return sources
}

export const BROWSE_CATEGORY_IDS: string[] = BROWSE_CATEGORIES.map((category) => category.id)

export function findBrowseCategory(id: string): BrowseCategoryDefinition | undefined {
  return BROWSE_CATEGORIES.find((category) => category.id === id)
}
