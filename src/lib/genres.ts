/**
 * Genre picking from a Suno style prompt (songs.style, from metadata.tags on the song's Suno page).
 * pickGenres maps style words to the site's own genre list (GENRE_PRESETS), so the Add song form can
 * pre-select genres. The artist can change them before saving and later from the song page.
 */

/** Words and phrases (lower case, spaces only) that mean a genre. Keys are known genres, lower case. */
const SYNONYMS: Record<string, string[]> = {
  "pop": ["pop", "synthpop", "synth pop", "electropop", "electro pop", "dance pop", "dream pop", "hyperpop", "bubblegum pop", "power pop", "indie pop", "art pop", "chamber pop", "city pop", "j pop", "jpop"],
  "hip hop": ["hip hop", "hiphop", "rap", "trap", "drill", "boom bap", "boombap", "grime", "crunk", "phonk", "cloud rap", "emo rap", "gangsta rap", "conscious rap", "southern rap", "mumble rap"],
  "r&b": ["r&b", "r and b", "rnb", "r n b", "rhythm and blues", "neo soul", "contemporary r&b", "alt r&b", "new jack swing"],
  "rock": ["rock", "hard rock", "alt rock", "alternative rock", "classic rock", "soft rock", "garage rock", "psychedelic rock", "psych rock", "prog rock", "progressive rock", "grunge", "post rock", "rock and roll", "rock n roll", "rockabilly", "stoner rock", "surf rock", "blues rock", "southern rock"],
  "indie": ["indie", "indie rock", "indie pop", "indie folk", "alternative", "alt", "shoegaze", "bedroom pop", "dream pop", "post punk revival"],
  "country": ["country", "americana", "bluegrass", "honky tonk", "country rock", "outlaw country", "country pop", "western", "alt country"],
  "electronic": ["electronic", "electronica", "edm", "electro", "techno", "trance", "dubstep", "breakbeat", "synthwave", "retrowave", "idm", "glitch", "future bass", "garage", "uk garage", "2 step", "electroclash", "chiptune", "industrial", "darkwave", "vaporwave", "big room", "dance"],
  "house": ["house", "deep house", "tech house", "progressive house", "future house", "acid house", "afro house", "chicago house", "tropical house", "electro house", "disco house", "amapiano"],
  // Fast dance music has genres of its own (ONUS Rush plays them), so these words don't also mean Electronic.
  "drum and bass": ["drum and bass", "drum n bass", "drum & bass", "drum'n'bass", "drumnbass", "dnb", "d&b", "d n b", "neurofunk", "liquid funk", "drumstep", "techstep", "darkstep"],
  "hardstyle": ["hardstyle", "hard style", "rawstyle", "hard dance", "gabber", "frenchcore", "happy hardcore", "jumpstyle"],
  "jungle": ["jungle", "ragga jungle"],
  "lo-fi": ["lo-fi", "lofi", "lo fi", "low fi", "chillhop", "lofi hip hop", "lo fi hip hop", "bedroom"],
  "experimental": ["experimental", "avant garde", "noise", "noise music", "glitch", "musique concrete", "musique concr\u00e8te", "sound collage", "plunderphonics", "plunderphonic", "aleatoric", "atonal", "free improvisation", "deconstructed club", "microtonal"],
  "jazz": ["jazz", "smooth jazz", "bebop", "swing", "big band", "jazz fusion", "acid jazz", "nu jazz", "bossa nova", "cool jazz", "free jazz", "jazz hop"],
  "soul": ["soul", "neo soul", "motown", "northern soul", "funk", "funky", "disco", "southern soul", "blue eyed soul"],
  "gospel": ["gospel", "christian", "worship", "praise", "hymn", "spiritual", "ccm", "choir"],
  "folk": ["folk", "folk rock", "acoustic folk", "indie folk", "singer songwriter", "singer-songwriter", "celtic", "sea shanty", "shanty", "bluegrass"],
  "metal": ["metal", "heavy metal", "death metal", "black metal", "thrash", "thrash metal", "metalcore", "deathcore", "nu metal", "doom metal", "power metal", "djent", "sludge", "speed metal", "symphonic metal", "industrial metal"],
  "punk": ["punk", "pop punk", "punk rock", "hardcore", "hardcore punk", "post punk", "emo", "ska punk", "skate punk", "crust punk", "riot grrrl"],
  "latin": ["latin", "reggaeton", "salsa", "bachata", "cumbia", "merengue", "latin pop", "latin trap", "corrido", "corridos", "banda", "mariachi", "tango", "flamenco", "bossa nova", "samba", "dembow", "regional mexican"],
  "afrobeats": ["afrobeats", "afrobeat", "afro beats", "afro pop", "afropop", "afro fusion", "afroswing", "afro swing", "highlife", "amapiano", "afro house"],
  "k-pop": ["k-pop", "kpop", "k pop", "korean pop"],
  "reggae": ["reggae", "dancehall", "dub", "ska", "roots reggae", "rocksteady", "lovers rock"],
  "ambient": ["ambient", "drone", "new age", "chillout", "chill out", "downtempo", "meditation", "dark ambient", "soundscape", "atmospheric"],
  "cinematic": ["cinematic", "orchestral", "film score", "score", "soundtrack", "epic", "trailer", "symphonic", "classical", "neoclassical", "orchestra", "video game music", "game music"],
  "musical theatre": ["musical theatre", "musical theater", "broadway", "show tune", "show tunes", "musical"],
  "children's": ["children's", "childrens", "children", "kids", "kid", "nursery rhyme", "nursery", "lullaby"],
  "comedy": ["comedy", "parody", "funny", "novelty", "comedic", "satire", "joke"],
};

/** Dance music called hardcore: not punk. */
const DANCE_HARDCORE = /\b(?:breakbeat|happy|rave|gabber|uk|digital) hardcore\b(?! punk)|\bhardcore (?:techno|rave|gabber|breaks|breakbeat|jungle)\b/g;

/** Lower case, "-" "_" "/" and runs of spaces as one space, curly apostrophes made straight. */
function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[-_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Up to `max` genres from `known` (the site's list, spelled as the site spells them) that the style
 * text names, ordered by where they first appear in it. Case-insensitive; handles synonyms such as
 * hip hop / hip-hop / rap, r&b / rnb, edm / electronic, lofi / lo-fi, drum and bass / dnb.
 * A genre in `known` that has no synonym list still matches by its own name.
 */
export function pickGenres(style: string, known: readonly string[], max = 3): string[] {
  if (typeof style !== "string" || !style.trim() || !known.length || max <= 0) return [];
  const text = ` ${norm(style)} `;
  // The same length with those words blanked, so a genre's place in the text stays the same.
  const noDanceHardcore = text.replace(DANCE_HARDCORE, (m) => " ".repeat(m.length));
  const found: { genre: string; at: number }[] = [];
  for (const genre of known) {
    const key = norm(genre);
    const words = new Set([key, ...(SYNONYMS[key] ?? SYNONYMS[genre.toLowerCase()] ?? []).map(norm)]);
    let at = -1;
    for (const w of words) {
      if (!w) continue;
      // Whole words only: "rap" must not match "trap" or "grape", "pop" not "popping".
      // (No lookbehind: older iPhones can't read one.)
      const re = new RegExp(`([^a-z0-9&'])${escapeRe(w)}(?![a-z0-9&'])`);
      const m = re.exec(key === "punk" ? noDanceHardcore : text);
      if (m && (at < 0 || m.index + 1 < at)) at = m.index + 1;
    }
    if (at >= 0) found.push({ genre, at });
  }
  found.sort((a, b) => a.at - b.at);
  const out: string[] = [];
  for (const f of found) {
    if (!out.includes(f.genre)) out.push(f.genre);
    if (out.length >= max) break;
  }
  return out;
}
